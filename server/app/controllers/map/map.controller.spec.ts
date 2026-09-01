import { CreateMapDto } from '@app/model/dto/map/create-map.dto';
import { ToggleVisibilityMapDto } from '@app/model/dto/map/toggle-visibility-map.dto';
import { UpdateMapDto } from '@app/model/dto/map/update-map.dto';
import { MapService } from '@app/services/map/map.service';
import { mockMaps } from '@common/mocks/map-mocks';
import { HttpStatus } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Response } from 'express';
import { createStubInstance, SinonStubbedInstance } from 'sinon';
import { MapController } from './map.controller';

describe('MapController', () => {
  let controller: MapController;
  let mapService: SinonStubbedInstance<MapService>;
  let res: Partial<Response>;

  beforeEach(async () => {
    mapService = createStubInstance(MapService);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [MapController],
      providers: [
        { provide: MapService, useValue: mapService },
      ],
    }).compile();

    controller = module.get<MapController>(MapController);

    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      sendStatus: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
    };
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getAllMaps', () => {
    it('should return 200 with maps', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      mapService.getAllMaps.resolves(mockMaps as any); //used any : mockMaps is type Map[] and does not directly match MapDto

      await controller.getAllMaps(res as Response);

      expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
      expect(res.json).toHaveBeenCalledWith(mockMaps);
    });

    it('should return 204 if no maps', async () => {
      mapService.getAllMaps.resolves([]);

      await controller.getAllMaps(res as Response);

      expect(res.sendStatus).toHaveBeenCalledWith(HttpStatus.NO_CONTENT);
    });
  });

  describe('getVisibleMaps', () => {
    it('should return 200 with visible maps', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      mapService.getVisibleMaps.resolves(mockMaps.filter(map => map.isVisible) as any); //used any : mockMaps is type Map[] and does not directly match MapDto

      await controller.getVisibleMaps(res as Response);

      expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
      expect(res.json).toHaveBeenCalledWith(mockMaps.filter(map => map.isVisible));
    });

    it('should return 204 if no visible maps', async () => {
      mapService.getVisibleMaps.resolves([]);

      await controller.getVisibleMaps(res as Response);

      expect(res.sendStatus).toHaveBeenCalledWith(HttpStatus.NO_CONTENT);
    });
  });

  describe('getMap', () => {
    it('should return 200 with a map', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      mapService.getMap.resolves(mockMaps[0] as any); //used any : mockMaps is type Map[] and does not directly match MapDto

      await controller.getMap('1', res as Response);

      expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
      expect(res.json).toHaveBeenCalledWith(mockMaps[0]);
    });

    it('should return 404 if map not found', async () => {
      mapService.getMap.rejects(new Error());

      await controller.getMap('999', res as Response);

      expect(res.sendStatus).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    });
  });

  describe('isNameAvailable', () => {
    it('should return 200 if name is available', async () => {
      mapService.isNameAvailable.resolves(true);

      await controller.isNameAvailable('NewMap', res as Response);

      expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
      expect(res.send).toHaveBeenCalled();
    });

    it('should return 409 if name is not available', async () => {
      mapService.isNameAvailable.resolves(false);

      await controller.isNameAvailable('TakenMap', res as Response);

      expect(res.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
      expect(res.send).toHaveBeenCalled();
    });

    it('should return 500 on server error', async () => {
      mapService.isNameAvailable.rejects(new Error('Server error'));

      await controller.isNameAvailable('ErrorMap', res as Response);

      expect(res.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(res.send).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  describe('saveNewMap', () => {
    it('should return 201 on success', async () => {
      mapService.saveNewMap.resolves();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dto: CreateMapDto = { name: 'NewMap' } as any; //used any : mockMaps is type Map[] and does not directly match MapDto
      await controller.saveNewMap(dto, res as Response);

      expect(res.sendStatus).toHaveBeenCalledWith(HttpStatus.CREATED);
    });

    it('should return 500 on error', async () => {
      mapService.saveNewMap.rejects(new Error());

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dto: CreateMapDto = { name: 'FailMap' } as any; //used any : mockMaps is type Map[] and does not directly match MapDto
      await controller.saveNewMap(dto, res as Response);

      expect(res.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(res.send).toHaveBeenCalled();
    });
  });

  describe('toggleMapVisibility', () => {
    it('should return 200 on success', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dto: ToggleVisibilityMapDto = { _id: '1', name: 'Luna Base', isVisible: true } as any; //used any : mockMaps is type Map[] and does not directly match MapDto
      const updatedMap = { ...dto };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      mapService.toggleMapVisibility.resolves(updatedMap as any); //used any : dto does not directly match Map

      await controller.toggleMapVisibility('1', dto, res as Response);

      expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
      expect(res.json).toHaveBeenCalledWith(updatedMap);
    });

    it('should return 400 if ID mismatch', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dto: ToggleVisibilityMapDto = { _id: '2', name: 'Mars Outpost', isVisible: true } as any; // Does not directly match Map

      await controller.toggleMapVisibility('1', dto, res as Response);

      expect(res.sendStatus).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    });

    it('should return 404 if server fails', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dto: ToggleVisibilityMapDto = { _id: '999', name: 'Unknown Map', isVisible: true } as any; // does not directly match Map
      mapService.toggleMapVisibility.rejects(new Error());

      await controller.toggleMapVisibility('999', dto, res as Response);

      expect(res.sendStatus).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    });
  });

  describe('editMap', () => {
    it('should return 200 on success', async () => {
      mapService.editMap.resolves();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dto: UpdateMapDto = { name: 'UpdatedMap' } as any; // does not directly match dto

      await controller.editMap('1', dto, res as Response);

      expect(res.sendStatus).toHaveBeenCalledWith(HttpStatus.OK);
    });


    it('should return 304 on error', async () => {
      mapService.editMap.rejects(new Error());
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dto: UpdateMapDto = { name: 'FailMap' } as any; // used any: does not directly match dto

      await controller.editMap('1', dto, res as Response);

      expect(res.status).toHaveBeenCalledWith(HttpStatus.NOT_MODIFIED);
      expect(res.send).toHaveBeenCalled();
    });
  });

  describe('deleteMap', () => {
    it('should return 204 on success', async () => {
      mapService.deleteMap.resolves();

      await controller.deleteMap('1', res as Response);

      expect(res.sendStatus).toHaveBeenCalledWith(HttpStatus.NO_CONTENT);
    });

    it('should return 404 if map not found', async () => {
      mapService.deleteMap.rejects(new Error());

      await controller.deleteMap('999', res as Response);

      expect(res.sendStatus).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    });
  });
});
