import { CreateMapDto } from '@app/model/dto/map/create-map.dto';
import { ToggleVisibilityMapDto } from '@app/model/dto/map/toggle-visibility-map.dto';
import { UpdateMapDto } from '@app/model/dto/map/update-map.dto';
import { MapDocument } from '@app/model/schema/map.schema';
import { mockMaps } from '@common/mocks/map-mocks';
import { NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Model } from 'mongoose';
import { MapService } from './map.service';
import { mockMapDocs, mockMapModel } from '@app/utils/mocks';

function mockExecReturn<T>(mockFn: jest.Mock, value: T) {
  mockFn.mockReturnValue({ exec: jest.fn().mockResolvedValue(value) });
}
function mockChainedQueryError(mockFn: jest.Mock, error: Error) {
  mockFn.mockReturnValue({
    select: jest.fn().mockReturnThis(),
    exec: jest.fn().mockRejectedValue(error),
  });
}
const mockMapGateway = {
  sendMapsUpdated: jest.fn(),
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockChainedQuery = (returnValue: any) => ({  //used any because multiple return values possible
  select: jest.fn().mockReturnThis(),
  exec: jest.fn().mockResolvedValue(returnValue),
});

describe('MapService', () => {
  let service: MapService;
  let model: jest.Mocked<Model<MapDocument>>;

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.restoreAllMocks();

    const mockEventEmitter = {
      emit: jest.fn(),
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MapService,
        {
          provide: getModelToken('Map'),
          useFactory: mockMapModel,
        },
        {
          provide: EventEmitter2,
          useValue: mockEventEmitter,
        },
      ],
    }).compile();

    service = module.get<MapService>(MapService);
    model = module.get(getModelToken('Map'));
  });

  describe('getAllMaps', () => {
    it('should return all maps', async () => {
      mockExecReturn(model.find as jest.Mock, mockMapDocs);

      const result = await service.getAllMaps();
      expect(result).toEqual(mockMaps);
    });
  });

  describe('getMap', () => {
    it('should return one map', async () => {
      mockExecReturn(model.findOne as jest.Mock, mockMapDocs[0]);

      const result = await service.getMap(mockMaps[0]._id);
      expect(result).toEqual(mockMaps[0]);
    });

    it('should throw NotFoundException if map not found', async () => {
      mockExecReturn(model.findOne as jest.Mock, null);

      await expect(service.getMap('not-found')).rejects.toThrow(NotFoundException);
    });
  });

  describe('deleteMap', () => {
    it('should delete map successfully', async () => {
      mockExecReturn(model.deleteOne as jest.Mock, { deletedCount: 1 });
      jest.spyOn(service, 'getAllMaps').mockReturnThis();
      jest.spyOn(mockMapGateway, 'sendMapsUpdated').mockReturnThis();

      await expect(service.deleteMap('123')).resolves.not.toThrow();
    });

    it('should throw NotFoundException if no map deleted', async () => {
      mockExecReturn(model.deleteOne as jest.Mock, { deletedCount: 0 });

      await expect(service.deleteMap('123')).rejects.toThrow(NotFoundException);
      expect(mockMapGateway.sendMapsUpdated).not.toHaveBeenCalled();
    });

  });

  describe('toggleMapVisibility', () => {
    it('should update visibility', async () => {
      const dto: ToggleVisibilityMapDto = { _id: mockMaps[0]._id, name: mockMaps[0].name, isVisible: false };
      const updatedMap = { ...mockMaps[0], isVisible: false };

      mockExecReturn(model.findOneAndUpdate as jest.Mock, updatedMap);
      const emitSpy = jest.spyOn(service['eventEmitter'], 'emit');

      const result = await service.toggleMapVisibility(dto);
      expect(result).toEqual(updatedMap);
      expect(emitSpy).toHaveBeenCalledWith('map.toggleVisibility', updatedMap);

    });

    it('should throw NotFoundException if map not found', async () => {
      const dto: ToggleVisibilityMapDto = { _id: '99', name: 'Nonexistent game', isVisible: true };

      mockExecReturn(model.findOneAndUpdate as jest.Mock, null);

      await expect(service.toggleMapVisibility(dto)).rejects.toThrow(NotFoundException);
    });
  });
  describe('getVisibleMaps', () => {
    it('should return map with visibility property equals true only', async () => { //this test depends on the values of mockMaps
      mockExecReturn(model.find as jest.Mock, [
        mockMapDocs[0],
        mockMapDocs[2],
        mockMapDocs[3]
      ]);

      const result = await service.getVisibleMaps();
      expect(result).toEqual([
        mockMaps[0],
        mockMaps[2],
        mockMaps[3]
      ]);
    });
  });

  describe('isNameAvailable', () => { //this test suite depends on the values of mockMaps
    it('should return true if name is available', async () => {
      const allNames = mockMaps.map(map => ({ name: map.name }));
      (model.find as jest.Mock).mockReturnValue(mockChainedQuery(allNames));

      const result = await service.isNameAvailable('Super BlackHole');
      expect(result).toBe(true);
    });
    it('should return false if name is unavailable', async () => {
      const allNames = mockMaps.map(map => ({ name: map.name }));
      (model.find as jest.Mock).mockReturnValue(mockChainedQuery(allNames));

      const result = await service.isNameAvailable(mockMapDocs[1].name);
      expect(result).toBe(false);
    });
    it('should return false if the name exists in another format (capital letters, spaces, etc)', async () => {
      const allNames = mockMaps.map(map => ({ name: map.name }));
      (model.find as jest.Mock).mockReturnValue(mockChainedQuery(allNames));

      const result = await service.isNameAvailable('lUna b asE');
      expect(result).toBe(false);
    });
    it('should throw error if checking failed', async () => {
      mockChainedQueryError(model.find as jest.Mock, new Error('Database failure'));

      await expect(service.isNameAvailable('123'))
        .rejects.toEqual('Failed to check name: Error: Database failure');
    });
  });
  describe('saveNewMap', () => {
    it('should create a new map', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const createMock = jest.spyOn(model, 'create').mockResolvedValue(null as any); // used any because private
      const newMap = { name: 'Super BlackHole', image: 'url' } as CreateMapDto;

      await service.saveNewMap(newMap);

      expect(createMock).toHaveBeenCalledWith(expect.objectContaining({
        name: 'Super BlackHole',
        isVisible: false,
        image: 'url',
      }));
    });
  });
  describe('editMap', () => {
    it('should update a map using another mock map values', async () => {
      const sourceMap = mockMapDocs[0];
      const targetMap = mockMapDocs[1];

      const fakeDate = new Date('2025-09-27');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      jest.spyOn(service, 'generateDate' as any).mockReturnValue(fakeDate); // used any because private

      const dto: UpdateMapDto = {
        name: targetMap.name,
        description: targetMap.description,
        size: targetMap.size,
        mode: targetMap.mode,
        image: targetMap.image,
        board: targetMap.board,
      };

      const updatedMap = { ...sourceMap, ...targetMap, isVisible: false, lastModified: fakeDate };
      mockExecReturn(model.findOneAndUpdate as jest.Mock, updatedMap);

      await service.editMap(sourceMap._id, dto);

      expect(model.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: sourceMap._id },
        {
          name: targetMap.name,
          description: targetMap.description,
          size: targetMap.size,
          mode: targetMap.mode,
          isVisible: false,
          image: targetMap.image,
          board: targetMap.board,
          lastModified: fakeDate,
        },
        { new: true, upsert: true }
      );
    });
  });
});
