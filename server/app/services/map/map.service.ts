import { AuthEvents } from '@app/constants/auth-events';
import { CreateMapDto } from '@app/model/dto/map/create-map.dto';
import { MapDto } from '@app/model/dto/map/map.dto';
import { UpdateMapDto } from '@app/model/dto/map/update-map.dto';
import { Map, MapDocument } from '@app/model/schema/map.schema';
import { AuthService } from '@app/services/auth/auth.service';
import { MAP_PREVIEW_PLACEHOLDER } from '@app/services/map-preview/map-preview.constants';
import { canChangeState, canDuplicate, canManage, canRead, manageableFilter, playableFilter } from '@app/services/map/map-access';
import { MapState } from '@common/enums/map-state.enum';
import { MapEvents } from '@common/enums/socket-events/map-events.enum';
import { ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, isValidObjectId, Model } from 'mongoose';
import { randomUUID } from 'crypto';

const COPY_SUFFIX = '_copie';
const DUPLICATE_KEY_ERROR = 11000;
const MAX_COPY_ATTEMPTS = 5;


@Injectable()
export class MapService implements OnModuleInit {
    private readonly logger = new Logger(MapService.name);

    constructor(
        @InjectModel(Map.name) private readonly mapModel: Model<MapDocument>,
        private readonly eventEmitter: EventEmitter2,
        private readonly authService: AuthService,
    ) {}

    async onModuleInit(): Promise<void> {
        await this.migrateLegacyMaps();
    }

    // Maps created before ownership existed: public and ownerless, so they stay playable and editable
    // by everyone but nobody can make them private. `strict: false` lets $unset reach a path the schema
    // no longer declares. Idempotent: only documents still missing `state` match.
    async migrateLegacyMaps(): Promise<void> {
        await this.mapModel
            .updateMany(
                { state: { $exists: false } },
                { $set: { state: MapState.Public, ownerId: null }, $unset: { isVisible: '' } },
                { strict: false },
            )
            .exec();
    }

    async getManageableMaps(userId: string): Promise<MapDto[]> {
        return this.findWithOwners(manageableFilter(userId));
    }

    async getPlayableMaps(userId: string): Promise<MapDto[]> {
        return this.findWithOwners(playableFilter(userId));
    }

    // Unrestricted: only for server-side callers that apply their own rule (e.g. game creation).
    async getMap(mapId: string): Promise<MapDto> {
        return this.toDto(await this.findDocument(mapId));
    }

    // A map the caller may not read is reported as missing, so private maps don't leak their existence.
    async getReadableMap(mapId: string, userId: string): Promise<MapDto> {
        const map = await this.getMap(mapId);
        if (!canRead(map, userId)) throw this.notFound(mapId);
        const [withOwner] = await this.attachOwnerUsernames([map]);
        return withOwner;
    }

    async saveNewMap(newMap: CreateMapDto, userId: string): Promise<void> {
        // Fields are picked one by one: the body may carry `state` / `ownerId`, which only the server decides.
        await this.mapModel.create({
            name: newMap.name,
            description: newMap.description,
            size: newMap.size,
            mode: newMap.mode,
            ...this.newPreviewJob(),
            board: newMap.board,
            state: MapState.Private,
            ownerId: userId,
            lastModified: this.generateDate(),
        });
        this.eventEmitter.emit(MapEvents.Created);
    }

    async editMap(mapId: string, dto: UpdateMapDto, userId: string): Promise<void> {
        await this.findAuthorized(mapId, userId, canManage);
        // The rule is repeated in the write filter: a state change landing between the check and the
        // write must not let a non-owner through (3.6.2.8 / 12).
        const updated = await this.mapModel
            .findOneAndUpdate(
                { _id: mapId, ...manageableFilter(userId) },
                {
                    name: dto.name,
                    description: dto.description,
                    size: dto.size,
                    mode: dto.mode,
                    ...this.newPreviewJob(),
                    board: dto.board,
                    lastModified: this.generateDate(),
                },
                { new: true },
            )
            .exec();
        if (!updated) await this.rejectLostRace(mapId, userId, canManage);
        this.eventEmitter.emit(MapEvents.Edited, mapId);
    }

    async setMapState(mapId: string, state: MapState, userId: string): Promise<MapDto> {
        await this.findAuthorized(mapId, userId, canChangeState);
        const updated = await this.mapModel.findOneAndUpdate({ _id: mapId }, { state }, { new: true }).exec();
        if (!updated) throw this.notFound(mapId);
        this.eventEmitter.emit(MapEvents.StateChanged, mapId);
        return this.toDto(updated);
    }

    // 3.6.1.12–17. The copy is « <name>_copie », or « _copie2 », « _copie3 »… when that one is taken (3.6.1.14).
    async duplicateMap(mapId: string, userId: string): Promise<MapDto> {
        const original = await this.findAuthorized(mapId, userId, canDuplicate);

        for (let attempt = 1; ; attempt++) {
            const name = await this.nextCopyName(original.name);
            try {
                const copy = await this.mapModel.create({
                    name,
                    description: original.description,
                    size: original.size,
                    mode: original.mode,
                    ...this.newPreviewJob(),
                    board: original.board,
                    state: MapState.Private,
                    ownerId: userId,
                    lastModified: this.generateDate(),
                });
                this.eventEmitter.emit(MapEvents.Created);
                return this.toDto(copy);
            } catch (error) {
                // Two duplications racing for the same free name: the unique index rejects the second one,
                // which then picks the next free number.
                const isNameRace = (error as { code?: number }).code === DUPLICATE_KEY_ERROR;
                if (!isNameRace || attempt >= MAX_COPY_ATTEMPTS) throw error;
            }
        }
    }

    async deleteMap(mapId: string, userId: string): Promise<void> {
        await this.findAuthorized(mapId, userId, canManage);
        const result = await this.mapModel.deleteOne({ _id: mapId, ...manageableFilter(userId) }).exec();
        if (result.deletedCount === 0) await this.rejectLostRace(mapId, userId, canManage);
        this.eventEmitter.emit(MapEvents.Deleted, mapId);
    }

    // 3.6.2.20. Runs after the Supabase account is gone, so it must never throw: games in progress keep
    // their own in-memory board (3.6.2.21) and only the lists need to forget these maps.
    @OnEvent(AuthEvents.AccountDeleted)
    async deleteMapsOwnedBy(userId: string): Promise<void> {
        try {
            const owned = await this.mapModel.find({ ownerId: userId }).select('_id').exec();
            if (owned.length === 0) return;

            await this.mapModel.deleteMany({ ownerId: userId }).exec();
            this.eventEmitter.emit(
                MapEvents.OwnerMapsDeleted,
                owned.map((map) => map._id.toString()),
            );
        } catch (error) {
            this.logger.warn(`Could not delete maps of deleted account ${userId}: ${error}`);
        }
    }

    async isNameAvailable(mapName: string): Promise<boolean> {
        const normalizedName = this.normalizeName(mapName);
        try {
            const allNames = await this.mapModel
                .find()
                .select('name -_id')
                .exec();

            const foundName = allNames.find(map => {
                return this.normalizeName(map.name) === normalizedName;
            });

            return !foundName;
        } catch (error) {
            return Promise.reject(`Failed to check name: ${error}`);
        }
    }

    // Loads the map and applies `rule`. Not readable → 404 (hide it); readable but rule fails → 403.
    private async findAuthorized(
        mapId: string,
        userId: string,
        rule: (map: MapDto, userId: string) => boolean,
    ): Promise<MapDto> {
        const map = await this.getMap(mapId);
        if (!canRead(map, userId)) throw this.notFound(mapId);
        if (!rule(map, userId)) throw new ForbiddenException(`Not allowed on map "${mapId}"`);
        return map;
    }

    // The guarded write matched nothing: the map changed or vanished since the check. Re-checking gives
    // the caller the accurate 404 / 403; if it somehow still passes, the map is treated as gone.
    private async rejectLostRace(mapId: string, userId: string, rule: (map: MapDto, userId: string) => boolean): Promise<never> {
        await this.findAuthorized(mapId, userId, rule);
        throw this.notFound(mapId);
    }

    private async findDocument(mapId: string): Promise<MapDocument> {
        if (!isValidObjectId(mapId)) throw this.notFound(mapId);
        const map = await this.mapModel.findOne({ _id: mapId }).exec();
        if (!map) throw this.notFound(mapId);
        return map;
    }

    private async findWithOwners(filter: FilterQuery<MapDocument>): Promise<MapDto[]> {
        const maps = await this.mapModel.find(filter).exec();
        return this.attachOwnerUsernames(maps.map((map) => this.toDto(map)));
    }

    // A failed lookup must not take the lists down: owners then show as « — ».
    private async attachOwnerUsernames(maps: MapDto[]): Promise<MapDto[]> {
        const ownerIds = [...new Set(maps.map((map) => map.ownerId).filter((id): id is string => !!id))];
        let usernames: Record<string, string> = {};
        try {
            usernames = await this.authService.getUsernamesByIds(ownerIds);
        } catch (error) {
            this.logger.warn(`Owner username lookup failed: ${error}`);
        }
        return maps.map((map) => ({ ...map, ownerUsername: map.ownerId ? usernames[map.ownerId] ?? null : null }));
    }

    private toDto(map: MapDocument): MapDto {
        const dto = { ...map.toJSON<Map>(), _id: map._id.toString() };
        // Newly created documents include select:false fields until fetched again.
        for (const key of Object.keys(dto)) {
            if (key.startsWith('preview')) delete dto[key];
        }
        return dto as MapDto;
    }

    private newPreviewJob() {
        return {
            image: MAP_PREVIEW_PLACEHOLDER,
            previewRevision: randomUUID(),
            previewPending: true,
            previewAttempts: 0,
            previewRetryAt: new Date(),
            previewLeaseUntil: new Date(0),
            previewLease: '',
        };
    }

    // Same comparison as isNameAvailable, so the copy never collides with a name differing only in case or spacing.
    private async nextCopyName(originalName: string): Promise<string> {
        const maps = await this.mapModel.find().select('name -_id').exec();
        const takenNames = new Set(maps.map((map) => this.normalizeName(map.name)));
        const baseName = `${originalName}${COPY_SUFFIX}`;

        let name = baseName;
        for (let copyNumber = 2; takenNames.has(this.normalizeName(name)); copyNumber++) {
            name = `${baseName}${copyNumber}`;
        }
        return name;
    }

    private notFound(mapId: string): NotFoundException {
        return new NotFoundException(`Map with id "${mapId}" not found`);
    }

    private generateDate(): string {
        return new Date().toLocaleDateString('fr-FR');
    }

    private normalizeName(name: string): string {
        return name
            .replace(/\s+/g, '')
            .toLowerCase();
    }
}
