import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { MapService } from '@app/services/map/map.service';
import { MapState } from '@common/enums/map-state.enum';
import { mockMaps } from '@common/mocks/map-mocks';
import { ConflictException, ForbiddenException, HttpStatus } from '@nestjs/common';
import { GUARDS_METADATA, HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Test, TestingModule } from '@nestjs/testing';
import { Response } from 'express';
import { createStubInstance, SinonStubbedInstance } from 'sinon';
import { MapController } from './map.controller';

const USER = 'user-1';

describe('MapController', () => {
  let controller: MapController;
  let mapService: SinonStubbedInstance<MapService>;

  beforeEach(async () => {
    mapService = createStubInstance(MapService);
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MapController],
      providers: [{ provide: MapService, useValue: mapService }],
    })
      .overrideGuard(SupabaseAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();
    controller = module.get(MapController);
  });

  it('is protected by the Supabase guard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, MapController)).toContain(SupabaseAuthGuard);
  });

  it('returns the caller\'s manageable maps', async () => {
    mapService.getManageableMaps.resolves(mockMaps as never);
    await expect(controller.getManageableMaps(USER)).resolves.toEqual(mockMaps);
    expect(mapService.getManageableMaps.calledWith(USER)).toBe(true);
  });

  it('returns the caller\'s playable maps', async () => {
    mapService.getPlayableMaps.resolves([] as never);
    await expect(controller.getPlayableMaps(USER)).resolves.toEqual([]);
    expect(mapService.getPlayableMaps.calledWith(USER)).toBe(true);
  });

  it('reads one map for the caller', async () => {
    mapService.getReadableMap.resolves(mockMaps[0] as never);
    await expect(controller.getMap('id-1', USER)).resolves.toEqual(mockMaps[0]);
    expect(mapService.getReadableMap.calledWith('id-1', USER)).toBe(true);
  });

  it('creates a map owned by the caller with 201', async () => {
    const dto = { name: 'n' } as never;
    await controller.saveNewMap(dto, USER);
    expect(mapService.saveNewMap.calledWith(dto, USER)).toBe(true);
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, controller.saveNewMap)).toBe(HttpStatus.CREATED);
  });

  it('edits for the caller and propagates 403', async () => {
    mapService.editMap.rejects(new ForbiddenException());
    await expect(controller.editMap('id-1', {} as never, USER)).rejects.toBeInstanceOf(ForbiddenException);
    expect(mapService.editMap.calledWith('id-1', {} as never, USER)).toBe(true);
  });

  it('sets state for the caller and returns the updated map', async () => {
    mapService.setMapState.resolves(mockMaps[1] as never);
    await expect(controller.setMapState('id-1', { state: MapState.Shared }, USER)).resolves.toEqual(mockMaps[1]);
    expect(mapService.setMapState.calledWith('id-1', MapState.Shared, USER)).toBe(true);
  });

  it('duplicates for the caller and returns the copy with 201', async () => {
    mapService.duplicateMap.resolves(mockMaps[0] as never);
    await expect(controller.duplicateMap('id-1', USER)).resolves.toEqual(mockMaps[0]);
    expect(mapService.duplicateMap.calledWith('id-1', USER)).toBe(true);
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, controller.duplicateMap)).toBe(HttpStatus.CREATED);
  });

  it('propagates the 409 of a taken copy name', async () => {
    mapService.duplicateMap.rejects(new ConflictException());
    await expect(controller.duplicateMap('id-1', USER)).rejects.toBeInstanceOf(ConflictException);
  });

  it('deletes for the caller with 204', async () => {
    await controller.deleteMap('id-1', USER);
    expect(mapService.deleteMap.calledWith('id-1', USER)).toBe(true);
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, controller.deleteMap)).toBe(HttpStatus.NO_CONTENT);
  });

  describe('isNameAvailable', () => {
    let res: Response;

    beforeEach(() => {
      res = { status: jest.fn().mockReturnThis(), send: jest.fn() } as unknown as Response;
    });

    it('answers 200 when the name is free', async () => {
      mapService.isNameAvailable.resolves(true);
      await controller.isNameAvailable('Luna', res);
      expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
    });

    it('answers 409 when the name is taken', async () => {
      mapService.isNameAvailable.resolves(false);
      await controller.isNameAvailable('Luna', res);
      expect(res.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    });

    it('answers 500 when the check fails', async () => {
      mapService.isNameAvailable.rejects(new Error('db'));
      await controller.isNameAvailable('Luna', res);
      expect(res.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    });
  });
});
