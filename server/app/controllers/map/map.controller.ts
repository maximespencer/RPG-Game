import { UserId } from '@app/decorators/user-id.decorator';
import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { CreateMapDto } from '@app/model/dto/map/create-map.dto';
import { MapDto } from '@app/model/dto/map/map.dto';
import { UpdateMapDto } from '@app/model/dto/map/update-map.dto';
import { UpdateMapStateDto } from '@app/model/dto/map/update-map-state.dto';
import { Map } from '@app/model/schema/map.schema';
import { MapService } from '@app/services/map/map.service';
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Res, UseGuards } from '@nestjs/common';
import {
    ApiConflictResponse,
    ApiCreatedResponse,
    ApiForbiddenResponse,
    ApiNotFoundResponse,
    ApiOkResponse,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Response } from 'express';

// Every route needs the caller: SRS 3.6.2 filters and permissions depend on ownership.
@ApiUnauthorizedResponse({ description: 'Jeton de session Supabase manquant ou invalide' })
@UseGuards(SupabaseAuthGuard)
@Controller('maps')
export class MapController {
    constructor(private readonly mapService: MapService) {}

    @ApiOkResponse({ description: 'Public maps and maps owned by the caller (3.6.2.15–16)', type: Map, isArray: true })
    @Get('/manageable')
    async getManageableMaps(@UserId() userId: string): Promise<MapDto[]> {
        return this.mapService.getManageableMaps(userId);
    }

    @ApiOkResponse({ description: 'Public, privé-partagé and owned maps (3.6.2.17–19)', type: Map, isArray: true })
    @Get('/playable')
    async getPlayableMaps(@UserId() userId: string): Promise<MapDto[]> {
        return this.mapService.getPlayableMaps(userId);
    }

    @Get('/:mapName/name-validation')
    async isNameAvailable(@Param('mapName') mapName: string, @Res() res: Response) {
        try {
            const isValid = await this.mapService.isNameAvailable(mapName);
            res.status(isValid ? HttpStatus.OK : HttpStatus.CONFLICT).send();
        } catch (error) {
            res.status(HttpStatus.INTERNAL_SERVER_ERROR).send(error);
        }
    }

    @ApiOkResponse({ type: Map })
    @ApiNotFoundResponse({ description: 'Missing, or not readable by the caller' })
    @Get('/:id')
    async getMap(@Param('id') id: string, @UserId() userId: string): Promise<MapDto> {
        return this.mapService.getReadableMap(id, userId);
    }

    @Post('/new')
    @HttpCode(HttpStatus.CREATED)
    async saveNewMap(@Body() dto: CreateMapDto, @UserId() userId: string): Promise<void> {
        await this.mapService.saveNewMap(dto, userId);
    }

    @ApiForbiddenResponse({ description: 'Privé / privé-partagé map of another user' })
    @Patch('/:id/edit')
    @HttpCode(HttpStatus.OK)
    async editMap(@Param('id') id: string, @Body() dto: UpdateMapDto, @UserId() userId: string): Promise<void> {
        await this.mapService.editMap(id, dto, userId);
    }

    @ApiOkResponse({ type: Map })
    @ApiForbiddenResponse({ description: 'Only the owner may change the state (3.6.2.1–4)' })
    @Patch('/:id/state')
    async setMapState(@Param('id') id: string, @Body() dto: UpdateMapStateDto, @UserId() userId: string): Promise<MapDto> {
        return this.mapService.setMapState(id, dto.state, userId);
    }

    @ApiCreatedResponse({ type: Map, description: 'Private copy « <name>_copie » owned by the caller (3.6.1.15–19)' })
    @ApiForbiddenResponse({ description: 'Only public maps may be duplicated' })
    @ApiConflictResponse({ description: 'A map named « <name>_copie » already exists' })
    @Post('/:id/duplicate')
    @HttpCode(HttpStatus.CREATED)
    async duplicateMap(@Param('id') id: string, @UserId() userId: string): Promise<MapDto> {
        return this.mapService.duplicateMap(id, userId);
    }

    @ApiForbiddenResponse({ description: 'Privé / privé-partagé map of another user' })
    @Delete('/:id')
    @HttpCode(HttpStatus.NO_CONTENT)
    async deleteMap(@Param('id') id: string, @UserId() userId: string): Promise<void> {
        await this.mapService.deleteMap(id, userId);
    }
}
