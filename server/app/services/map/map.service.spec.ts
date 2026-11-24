import { CreateMapDto } from '@app/model/dto/map/create-map.dto';
import { UpdateMapDto } from '@app/model/dto/map/update-map.dto';
import { MapDocument } from '@app/model/schema/map.schema';
import { AuthService } from '@app/services/auth/auth.service';
import { mockMapDocs, mockMapModel } from '@app/utils/mocks';
import { MapState } from '@common/enums/map-state.enum';
import { MapEvents } from '@common/enums/socket-events/map-events.enum';
import { mockMaps } from '@common/mocks/map-mocks';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Model } from 'mongoose';
import { createStubInstance, SinonStubbedInstance } from 'sinon';
import { MapService } from './map.service';
import { MAP_PREVIEW_PLACEHOLDER } from '@app/services/map-preview/map-preview.constants';

function mockExecReturn<T>(mockFn: jest.Mock, value: T) {
  mockFn.mockReturnValue({ exec: jest.fn().mockResolvedValue(value) });
}
function mockChainedQueryError(mockFn: jest.Mock, error: Error) {
  mockFn.mockReturnValue({
    select: jest.fn().mockReturnThis(),
    exec: jest.fn().mockRejectedValue(error),
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockChainedQuery = (returnValue: any) => ({  //used any because multiple return values possible
  select: jest.fn().mockReturnThis(),
  exec: jest.fn().mockResolvedValue(returnValue),
});

const VALID_ID = '64b7f0c2a1b2c3d4e5f60718';
const OWNER = 'owner-1';
const OTHER = 'other-1';
const OWNER_2 = 'owner-2';

const docOf = (fields: object) => ({
  ...fields,
  _id: { toString: () => VALID_ID },
  toJSON: () => ({ ...fields, _id: VALID_ID }),
});

const contentDto: UpdateMapDto = {
  name: 'Super BlackHole',
  description: 'desc',
  size: mockMaps[0].size,
  mode: mockMaps[0].mode,
  image: 'url',
  board: { tiles: [] },
};

describe('MapService', () => {
  let service: MapService;
  let model: jest.Mocked<Model<MapDocument>>;
  let authService: SinonStubbedInstance<AuthService>;
  let eventEmitter: { emit: jest.Mock };

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.restoreAllMocks();

    eventEmitter = { emit: jest.fn() };
    authService = createStubInstance(AuthService);
    authService.getUsernamesByIds.resolves({ [OWNER]: 'alice', [OWNER_2]: 'bob' });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MapService,
        { provide: getModelToken('Map'), useFactory: mockMapModel },
        { provide: EventEmitter2, useValue: eventEmitter },
        { provide: AuthService, useValue: authService },
      ],
    }).compile();

    service = module.get<MapService>(MapService);
    model = module.get(getModelToken('Map'));
  });

  describe('getManageableMaps', () => {
    it('queries public-or-owned maps and attaches owner usernames', async () => {
      mockExecReturn(model.find as jest.Mock, mockMapDocs);

      const result = await service.getManageableMaps(OWNER);

      expect(model.find).toHaveBeenCalledWith({ $or: [{ state: MapState.Public }, { ownerId: OWNER }] });
      expect(result.find((m) => m._id === '2')?.ownerUsername).toBe('alice');
      expect(result.find((m) => m._id === '1')?.ownerUsername).toBeNull(); // ownerless legacy map
    });

    it('looks every distinct owner up in a single call', async () => {
      mockExecReturn(model.find as jest.Mock, mockMapDocs);

      await service.getManageableMaps(OWNER);

      expect(authService.getUsernamesByIds.callCount).toBe(1);
      expect(authService.getUsernamesByIds.firstCall.args[0].sort()).toEqual([OWNER, OWNER_2]);
    });

    it('still returns maps with null usernames when the lookup fails', async () => {
      mockExecReturn(model.find as jest.Mock, mockMapDocs);
      authService.getUsernamesByIds.rejects(new Error('supabase down'));

      const result = await service.getManageableMaps(OWNER);

      expect(result).toHaveLength(mockMapDocs.length);
      expect(result.every((m) => m.ownerUsername === null)).toBe(true);
    });
  });

  describe('getPlayableMaps', () => {
    it('queries not-private-or-owned maps', async () => {
      mockExecReturn(model.find as jest.Mock, []);

      await service.getPlayableMaps(OWNER);

      expect(model.find).toHaveBeenCalledWith({ $or: [{ state: { $ne: MapState.Private } }, { ownerId: OWNER }] });
    });
  });

  describe('getMap', () => {
    it('returns one map regardless of the caller', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Private, ownerId: OWNER }));

      await expect(service.getMap(VALID_ID)).resolves.toMatchObject({ _id: VALID_ID });
    });

    it('throws NotFoundException if map not found', async () => {
      mockExecReturn(model.findOne as jest.Mock, null);

      await expect(service.getMap(VALID_ID)).rejects.toThrow(NotFoundException);
    });
  });

  describe('getReadableMap', () => {
    it('returns a readable map with its owner username', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Shared, ownerId: OWNER }));

      await expect(service.getReadableMap(VALID_ID, OTHER)).resolves.toMatchObject({ _id: VALID_ID, ownerUsername: 'alice' });
    });

    it('hides another user\'s private map as not found', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Private, ownerId: OWNER }));

      await expect(service.getReadableMap(VALID_ID, OTHER)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('treats a malformed id as not found without querying', async () => {
      await expect(service.getReadableMap('not-an-objectid', OWNER)).rejects.toBeInstanceOf(NotFoundException);
      expect(model.findOne).not.toHaveBeenCalled();
    });
  });

  describe('saveNewMap', () => {
    it('forces owner and private state, ignoring client-sent values, and emits Created', async () => {
      const body = { ...contentDto, state: MapState.Public, ownerId: 'someone-else' } as unknown as CreateMapDto;

      await service.saveNewMap(body, OWNER);

      expect(model.create).toHaveBeenCalledWith(expect.objectContaining({
        name: 'Super BlackHole', ownerId: OWNER, state: MapState.Private,
        image: MAP_PREVIEW_PLACEHOLDER, previewPending: true, previewRevision: expect.any(String),
      }));
      expect(eventEmitter.emit).toHaveBeenCalledWith(MapEvents.Created);
    });
  });

  describe('editMap', () => {
    it('updates content only, never state/owner, without upsert, and emits Edited', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Public, ownerId: OWNER }));
      mockExecReturn(model.findOneAndUpdate as jest.Mock, {});

      await service.editMap(VALID_ID, contentDto, OTHER); // public → anyone may edit

      const [filter, update, options] = (model.findOneAndUpdate as jest.Mock).mock.calls[0];
      expect(filter).toMatchObject({ _id: VALID_ID });
      expect(update).toMatchObject({ name: contentDto.name, description: contentDto.description, board: contentDto.board });
      expect(update).toMatchObject({ image: MAP_PREVIEW_PLACEHOLDER, previewPending: true, previewRevision: expect.any(String) });
      expect(update).not.toHaveProperty('state');
      expect(update).not.toHaveProperty('ownerId');
      expect(update).not.toHaveProperty('isVisible');
      expect(options?.upsert).toBeFalsy();
      expect(eventEmitter.emit).toHaveBeenCalledWith(MapEvents.Edited, VALID_ID);
    });

    it('repeats the access rule in the write filter, so a concurrent state change cannot slip through', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Public, ownerId: OWNER }));
      mockExecReturn(model.findOneAndUpdate as jest.Mock, {});

      await service.editMap(VALID_ID, contentDto, OTHER);

      expect((model.findOneAndUpdate as jest.Mock).mock.calls[0][0]).toEqual({
        _id: VALID_ID,
        $or: [{ state: MapState.Public }, { ownerId: OTHER }],
      });
    });

    it('forbids the edit when the map turned privé-partagé between the check and the write', async () => {
      (model.findOne as jest.Mock)
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(docOf({ state: MapState.Public, ownerId: OWNER })) })
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(docOf({ state: MapState.Shared, ownerId: OWNER })) });
      mockExecReturn(model.findOneAndUpdate as jest.Mock, null);

      await expect(service.editMap(VALID_ID, contentDto, OTHER)).rejects.toBeInstanceOf(ForbiddenException);
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('reports not found when the map was deleted between the check and the write', async () => {
      (model.findOne as jest.Mock)
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(docOf({ state: MapState.Public, ownerId: OWNER })) })
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(null) });
      mockExecReturn(model.findOneAndUpdate as jest.Mock, null);

      await expect(service.editMap(VALID_ID, contentDto, OTHER)).rejects.toBeInstanceOf(NotFoundException);
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('lets the owner edit their private map', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Private, ownerId: OWNER }));
      mockExecReturn(model.findOneAndUpdate as jest.Mock, {});

      await expect(service.editMap(VALID_ID, contentDto, OWNER)).resolves.toBeUndefined();
    });

    it('forbids editing another user\'s privé-partagé map', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Shared, ownerId: OWNER }));

      await expect(service.editMap(VALID_ID, contentDto, OTHER)).rejects.toBeInstanceOf(ForbiddenException);
      expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('404s an unknown map instead of creating one', async () => {
      mockExecReturn(model.findOne as jest.Mock, null);

      await expect(service.editMap(VALID_ID, contentDto, OWNER)).rejects.toBeInstanceOf(NotFoundException);
      expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    });
  });

  describe('setMapState', () => {
    it('lets the owner change the state and emits StateChanged', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Private, ownerId: OWNER }));
      mockExecReturn(model.findOneAndUpdate as jest.Mock, docOf({ state: MapState.Shared, ownerId: OWNER }));

      const result = await service.setMapState(VALID_ID, MapState.Shared, OWNER);

      expect(model.findOneAndUpdate).toHaveBeenCalledWith({ _id: VALID_ID }, { state: MapState.Shared }, { new: true });
      expect(result.state).toBe(MapState.Shared);
      expect(eventEmitter.emit).toHaveBeenCalledWith(MapEvents.StateChanged, VALID_ID);
    });

    it('forbids a non-owner, even on a public map', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Public, ownerId: OWNER }));

      await expect(service.setMapState(VALID_ID, MapState.Private, OTHER)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('forbids everyone on an ownerless legacy map', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Public, ownerId: null }));

      await expect(service.setMapState(VALID_ID, MapState.Private, OTHER)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('hides another user\'s private map as not found', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Private, ownerId: OWNER }));

      await expect(service.setMapState(VALID_ID, MapState.Public, OTHER)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('deleteMap', () => {
    it('lets anyone delete a public map and emits Deleted', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Public, ownerId: OWNER }));
      mockExecReturn(model.deleteOne as jest.Mock, { deletedCount: 1 });

      await service.deleteMap(VALID_ID, OTHER);

      expect(eventEmitter.emit).toHaveBeenCalledWith(MapEvents.Deleted, VALID_ID);
    });

    it('repeats the access rule in the delete filter', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Public, ownerId: OWNER }));
      mockExecReturn(model.deleteOne as jest.Mock, { deletedCount: 1 });

      await service.deleteMap(VALID_ID, OTHER);

      expect(model.deleteOne).toHaveBeenCalledWith({ _id: VALID_ID, $or: [{ state: MapState.Public }, { ownerId: OTHER }] });
    });

    it('forbids the delete when the map turned privé-partagé between the check and the write', async () => {
      (model.findOne as jest.Mock)
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(docOf({ state: MapState.Public, ownerId: OWNER })) })
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(docOf({ state: MapState.Shared, ownerId: OWNER })) });
      mockExecReturn(model.deleteOne as jest.Mock, { deletedCount: 0 });

      await expect(service.deleteMap(VALID_ID, OTHER)).rejects.toBeInstanceOf(ForbiddenException);
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('forbids deleting another user\'s privé-partagé map', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Shared, ownerId: OWNER }));

      await expect(service.deleteMap(VALID_ID, OTHER)).rejects.toBeInstanceOf(ForbiddenException);
      expect(model.deleteOne).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the map vanished before the delete', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ state: MapState.Public, ownerId: OWNER }));
      mockExecReturn(model.deleteOne as jest.Mock, { deletedCount: 0 });

      await expect(service.deleteMap(VALID_ID, OWNER)).rejects.toThrow(NotFoundException);
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });
  });

  describe('duplicateMap', () => {
    const original = { ...contentDto, name: 'Forest', state: MapState.Public, ownerId: OWNER, lastModified: '01/01/2020' };
    const takenNames = (...names: string[]) => (model.find as jest.Mock).mockReturnValue(mockChainedQuery(names.map((name) => ({ name }))));

    beforeEach(() => {
      mockExecReturn(model.findOne as jest.Mock, docOf(original));
      takenNames('Forest');
      (model.create as jest.Mock).mockImplementation(async (fields: object) => docOf(fields));
    });

    it('copies the content under « _copie », private and owned by the duplicator, and emits Created (3.6.1.12–17)', async () => {
      const result = await service.duplicateMap(VALID_ID, OTHER);
      const created = (model.create as jest.Mock).mock.calls[0][0];
      expect(created).toEqual(expect.objectContaining({
        ...contentDto, image: MAP_PREVIEW_PLACEHOLDER, name: 'Forest_copie', state: MapState.Private, ownerId: OTHER,
      }));
      expect(created.lastModified).not.toBe(original.lastModified);
      expect(result).toMatchObject({ name: 'Forest_copie', state: MapState.Private, ownerId: OTHER });
      expect(eventEmitter.emit).toHaveBeenCalledWith(MapEvents.Created);
    });

    it('duplicates an ownerless legacy public map', async () => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ ...original, ownerId: null }));
      await expect(service.duplicateMap(VALID_ID, OTHER)).resolves.toMatchObject({ ownerId: OTHER });
    });

    it.each([
      { what: 'its own privé-partagé map', state: MapState.Shared, userId: OWNER, error: ForbiddenException },
      { what: 'another user\'s private map, hidden as missing', state: MapState.Private, userId: OTHER, error: NotFoundException },
    ])('refuses to duplicate $what', async ({ state, userId, error }) => {
      mockExecReturn(model.findOne as jest.Mock, docOf({ ...original, state }));
      await expect(service.duplicateMap(VALID_ID, userId)).rejects.toBeInstanceOf(error);
      expect(model.create).not.toHaveBeenCalled();
    });

    it.each([
      { taken: ['Forest_copie'], expected: 'Forest_copie2' },
      { taken: ['forest _COPIE', 'FOREST_copie 2'], expected: 'Forest_copie3' },
      { taken: ['Forest_copie', 'Forest_copie3'], expected: 'Forest_copie2' },
    ])('numbers the copy $expected when $taken is taken (3.6.1.14)', async ({ taken, expected }) => {
      takenNames('Forest', ...taken);
      await expect(service.duplicateMap(VALID_ID, OTHER)).resolves.toMatchObject({ name: expected });
    });

    it('takes the next number when a concurrent duplication grabs the free name first', async () => {
      // The first lookup still sees « _copie » free; the retry sees the concurrent copy.
      takenNames('Forest', 'Forest_copie').mockReturnValueOnce(mockChainedQuery([{ name: 'Forest' }]));
      (model.create as jest.Mock).mockRejectedValueOnce(Object.assign(new Error('E11000'), { code: 11000 }));
      await expect(service.duplicateMap(VALID_ID, OTHER)).resolves.toMatchObject({ name: 'Forest_copie2' });
    });

    it.each([
      { what: 'after name races keep happening', error: Object.assign(new Error('E11000'), { code: 11000 }), retries: true },
      { what: 'at once on another write failure', error: new Error('mongo down'), retries: false },
    ])('gives up $what', async ({ error, retries }) => {
      (model.create as jest.Mock).mockRejectedValue(error);
      await expect(service.duplicateMap(VALID_ID, OTHER)).rejects.toBe(error);
      expect((model.create as jest.Mock).mock.calls.length > 1).toBe(retries);
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });
  });

  describe('deleteMapsOwnedBy', () => {
    it('deletes every map of the user and emits their ids once', async () => {
      (model.find as jest.Mock).mockReturnValue(mockChainedQuery([{ _id: { toString: () => 'a' } }, { _id: { toString: () => 'b' } }]));
      mockExecReturn(model.deleteMany as jest.Mock, { deletedCount: 2 });

      await service.deleteMapsOwnedBy(OWNER);

      expect(model.find).toHaveBeenCalledWith({ ownerId: OWNER });
      expect(model.deleteMany).toHaveBeenCalledWith({ ownerId: OWNER });
      expect(eventEmitter.emit).toHaveBeenCalledWith(MapEvents.OwnerMapsDeleted, ['a', 'b']);
    });

    it('does nothing when the user owns no map', async () => {
      (model.find as jest.Mock).mockReturnValue(mockChainedQuery([]));

      await service.deleteMapsOwnedBy(OWNER);

      expect(model.deleteMany).not.toHaveBeenCalled();
    });

    it('never throws (account deletion already happened)', async () => {
      mockChainedQueryError(model.find as jest.Mock, new Error('mongo down'));

      await expect(service.deleteMapsOwnedBy(OWNER)).resolves.toBeUndefined();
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

  describe('migrateLegacyMaps', () => {
    it('turns maps without a state into ownerless public maps and drops isVisible', async () => {
      mockExecReturn(model.updateMany as jest.Mock, { modifiedCount: 2 });

      await service.migrateLegacyMaps();

      expect(model.updateMany).toHaveBeenCalledWith(
        { state: { $exists: false } },
        { $set: { state: MapState.Public, ownerId: null }, $unset: { isVisible: '' } },
        { strict: false },
      );
    });

    it('runs on module init', async () => {
      const spy = jest.spyOn(service, 'migrateLegacyMaps').mockResolvedValue();
      await service.onModuleInit();
      expect(spy).toHaveBeenCalled();
    });
  });
});
