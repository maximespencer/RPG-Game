import {
    Body,
    Controller,
    Delete,
    Get,
    HttpStatus,
    Param,
    Patch,
    Post,
    Res
} from '@nestjs/common';
import { ApiNoContentResponse, ApiNotFoundResponse, ApiOkResponse } from '@nestjs/swagger';
import { Response } from 'express';

import { CreateMapDto } from '@app/model/dto/map/create-map.dto';
import { MapDto } from '@app/model/dto/map/map.dto';
import { ToggleVisibilityMapDto } from '@app/model/dto/map/toggle-visibility-map.dto';
import { UpdateMapDto } from '@app/model/dto/map/update-map.dto';
import { Map } from '@app/model/schema/map.schema';
import { MapService } from '@app/services/map/map.service';

@Controller('maps')
export class MapController {
    constructor(private readonly mapService: MapService) {}

    @ApiOkResponse({ description: 'Successfully retrieved all maps', type: Map, isArray: true })
    @ApiNoContentResponse({ description: 'No maps available in the database' })
    @Get('/')
    async getAllMaps(@Res() res: Response) {
        const maps = await this.mapService.getAllMaps();
        if (!maps || maps.length === 0) {
            return res.sendStatus(HttpStatus.NO_CONTENT);
        }
        return res.status(HttpStatus.OK).json(maps);
    }

    @ApiOkResponse({ description: 'Successfully retrieved all maps', type: Map, isArray: true })
    @ApiNoContentResponse({ description: 'No maps available in the database' })
    @Get('/visible')
    async getVisibleMaps(@Res() res: Response) {
        const maps = await this.mapService.getVisibleMaps();
        if (!maps || maps.length === 0) {
            return res.sendStatus(HttpStatus.NO_CONTENT);
        }
        return res.status(HttpStatus.OK).json(maps);
    }

    @ApiOkResponse({ description: 'Successfully retrieved the map', type: Map })
    @ApiNotFoundResponse({ description: 'Map with the given ID was not found' })
    @Get('/:id')
    async getMap(@Param('id') id: string, @Res() res: Response) {
        try {
            const map: MapDto = await this.mapService.getMap(id);
            return res.status(HttpStatus.OK).json(map);
        } catch {
            return res.sendStatus(HttpStatus.NOT_FOUND);
        }
    }

    @Get('/:mapName/name-validation')
    async isNameAvailable(@Param('mapName') mapName: string, @Res() res: Response) {
        try {
            const isValid = await this.mapService.isNameAvailable(mapName);
            if (isValid) {
                res.status(HttpStatus.OK).send();
            } else {
                res.status(HttpStatus.CONFLICT).send();
            }
        } catch (error) {
            res.status(HttpStatus.INTERNAL_SERVER_ERROR).send(error);
        }
    }

    @Post('/new')
    async saveNewMap(@Body() dto: CreateMapDto, @Res() res: Response) {
        try {
            await this.mapService.saveNewMap(dto);
            return res.sendStatus(HttpStatus.CREATED);
        } catch (error: unknown) {
            return res.status(HttpStatus.INTERNAL_SERVER_ERROR).send(error);
        }
    }

    @ApiOkResponse({ description: 'Successfully updated map visibility', type: Map })
    @ApiNotFoundResponse({ description: 'Map with the given ID was not found' })
    @Patch('/:id/visibility')
    async toggleMapVisibility(@Param('id') id: string, @Body() dto: ToggleVisibilityMapDto, @Res() res: Response) {
        if (id !== dto._id) {
            return res.sendStatus(HttpStatus.BAD_REQUEST);
        }
        try {
            const updatedMap = await this.mapService.toggleMapVisibility(dto);
            return res.status(HttpStatus.OK).json(updatedMap);
        } catch {
            return res.sendStatus(HttpStatus.NOT_FOUND);
        }
    }

    @Patch('/:id/edit')
    async editMap(@Param('id') id: string, @Body() dto: UpdateMapDto, @Res() res: Response) {
        try {
            await this.mapService.editMap(id, dto);
            return res.sendStatus(HttpStatus.OK);
        } catch (error) {
            return res.status(HttpStatus.NOT_MODIFIED).send(error);
        }
    }

    @ApiNoContentResponse({ description: 'Map successfully deleted' })
    @ApiNotFoundResponse({ description: 'Map with the given ID was not found' })
    @Delete('/:id')
    async deleteMap(@Param('id') id: string, @Res() res: Response) {
        try {
            await this.mapService.deleteMap(id);
            return res.sendStatus(HttpStatus.NO_CONTENT);
        } catch {
            return res.sendStatus(HttpStatus.NOT_FOUND);
        }
    }
}
