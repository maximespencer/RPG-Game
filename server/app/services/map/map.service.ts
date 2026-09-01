import { CreateMapDto } from '@app/model/dto/map/create-map.dto';
import { MapDto } from '@app/model/dto/map/map.dto';
import { ToggleVisibilityMapDto } from '@app/model/dto/map/toggle-visibility-map.dto';
import { UpdateMapDto } from '@app/model/dto/map/update-map.dto';
import { Map, MapDocument } from '@app/model/schema/map.schema';
import { MapEvents } from '@common/enums/socket-events/map-events.enum';
import { Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';


@Injectable()
export class MapService {
    constructor(
        @InjectModel(Map.name) private readonly mapModel: Model<MapDocument>,
        private readonly eventEmitter: EventEmitter2,
    ) {}

    async getAllMaps(): Promise<MapDto[]> {
        const maps = await this.mapModel.find().exec();
        return maps.map(map => ({
            ...map.toJSON(),
            _id: map._id.toString(),
        } as MapDto));
    }

    async getVisibleMaps(): Promise<MapDto[]> {
        const maps = await this.mapModel.find({ isVisible: true }).exec();
        return maps.map(map => ({
            ...map.toJSON(),
            _id: map._id.toString(),
        } as MapDto));
    }

    async getMap(mapId: string): Promise<MapDto> {
        const map = await this.mapModel.findOne({ _id: mapId }).exec();
        if (!map) {
            throw new NotFoundException(`Map with id "${mapId}" not found`);
        }
        return { ...map.toJSON(), _id: map._id.toString() } as MapDto;
    }

    async deleteMap(mapId: string): Promise<void> {
        const result = await this.mapModel.deleteOne({ _id: mapId }).exec();
        if (result.deletedCount === 0) {
            throw new NotFoundException(`Map with id "${mapId}" not found`);
        }
        this.eventEmitter.emit(MapEvents.Deleted, mapId);
    }

    async toggleMapVisibility(dto: ToggleVisibilityMapDto): Promise<Map> {
        const updatedMap = await this.mapModel.findOneAndUpdate(
            { _id: dto._id },
            { isVisible: dto.isVisible },
            { new: true }
        ).exec();
        if (!updatedMap) {
            throw new NotFoundException(`Map with id "${dto._id}" not found`);
        }
        this.eventEmitter.emit(MapEvents.ToggledVisibility, updatedMap);
        return updatedMap;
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

    async saveNewMap(newMap: CreateMapDto): Promise<void> {

        await this.mapModel.create({
            ...newMap,
            isVisible: false,
            lastModified: this.generateDate(),
            image: newMap.image,
        });
    }

    async editMap(mapId: string, dto: UpdateMapDto) {

        await this.mapModel.findOneAndUpdate(
            { _id: mapId },
            {
                name: dto.name,
                description: dto.description,
                size: dto.size,
                mode: dto.mode,
                isVisible: false,
                image: dto.image,
                board: dto.board,
                lastModified: this.generateDate(),
            },
            { new: true, upsert: true }
        );

        this.eventEmitter.emit(MapEvents.Edited, mapId);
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
