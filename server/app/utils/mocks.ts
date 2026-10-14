import { mockMaps } from '@common/mocks/map-mocks';

export const mockMapModel = () => ({
    find: jest.fn(),
    findOne: jest.fn(),
    deleteOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    exec: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
    deleteMany: jest.fn(),
});
export const mockMapDocs = mockMaps.map(createMockDoc);

function createMockDoc<T extends { _id: string }>(obj: T) {
    return {
        ...obj,
        _id: { toString: () => obj._id },
        toJSON: () => obj,
    };
}