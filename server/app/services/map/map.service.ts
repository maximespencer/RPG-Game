import { AuthEvents } from '@app/constants/auth-events';
import { CreateMapDto } from '@app/model/dto/map/create-map.dto';
import { MapDto } from '@app/model/dto/map/map.dto';
import { UpdateMapDto } from '@app/model/dto/map/update-map.dto';
import { Map, MapDocument } from '@app/model/schema/map.schema';
import { AuthService } from '@app/services/auth/auth.service';
import { canChangeState, canDuplicate, canManage, canRead, manageableFilter, playableFilter } from '@app/services/map/map-access';
import { MapState } from '@common/enums/map-state.enum';
import { MapEvents } from '@common/enums/socket-events/map-events.enum';
import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, isValidObjectId, Model } from 'mongoose';

const COPY_SUFFIX = '_copie';
const DUPLICATE_KEY_ERROR = 11000;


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
            image: newMap.image,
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
                    image: dto.image,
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

    // 3.6.1.15–19. The SRS fixes the copy's name, so a taken one is refused rather than renamed (3.6.1.20).
    async duplicateMap(mapId: string, userId: string): Promise<MapDto> {
        const original = await this.findAuthorized(mapId, userId, canDuplicate);
        const name = `${original.name}${COPY_SUFFIX}`;
        if (!(await this.isNameAvailable(name))) throw this.copyNameTaken(name);

        let copy: MapDocument;
        try {
            copy = await this.mapModel.create({
                name,
                description: original.description,
                size: original.size,
                mode: original.mode,
                image: original.image,
                board: original.board,
                state: MapState.Private,
                ownerId: userId,
                lastModified: this.generateDate(),
            });
        } catch (error) {
            // Two duplications racing past the name check: the unique index rejects the second one.
            if ((error as { code?: number }).code === DUPLICATE_KEY_ERROR) throw this.copyNameTaken(name);
            throw error;
        }
        this.eventEmitter.emit(MapEvents.Created);
        return this.toDto(copy);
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
        return { ...map.toJSON<Map>(), _id: map._id.toString() } as MapDto;
    }

    private copyNameTaken(name: string): ConflictException {
        return new ConflictException(`Map name "${name}" is already taken`);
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
