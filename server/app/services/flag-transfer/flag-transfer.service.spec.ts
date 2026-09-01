import { Test, TestingModule } from '@nestjs/testing';
import { FlagTransferService } from './flag-transfer.service';

describe('FlagTransferService', () => {
  let service: FlagTransferService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [FlagTransferService],
    }).compile();

    service = module.get<FlagTransferService>(FlagTransferService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should create a request', () => {
    service.createRequest('room1', 'Alice', 'Bob', true);

    const result = service.getRequest('room1');

    expect(result).toEqual({
      currPlayerName: 'Alice',
      targetPlayerName: 'Bob',
      isGiving: true,
    });
  });

  it('should retrieve a request for a room', () => {
    service.createRequest('room2', 'John', 'Doe', false);

    expect(service.getRequest('room2')).toEqual({
      currPlayerName: 'John',
      targetPlayerName: 'Doe',
      isGiving: false,
    });
  });

  it('should return undefined when no request exists', () => {
    expect(service.getRequest('unknown-room')).toBeUndefined();
  });

  it('should clear a request', () => {
    service.createRequest('room3', 'A', 'B', true);

    service.clearRequest('room3');

    expect(service.getRequest('room3')).toBeUndefined();
  });

  it('should overwrite an existing request for the same room', () => {
    service.createRequest('room4', 'Alice', 'Bob', true);
    service.createRequest('room4', 'Charlie', 'Dave', false);

    const result = service.getRequest('room4');

    expect(result).toEqual({
      currPlayerName: 'Charlie',
      targetPlayerName: 'Dave',
      isGiving: false,
    });
  });

  it('should do nothing when clearing a non-existing request', () => {
    expect(() => service.clearRequest('no-room')).not.toThrow();
  });

  it('getPlayersOfRequest → should return from/to when request exists', () => {
        service.createRequest('room5', 'P1', 'P2', true);

        expect(service.getPlayersOfRequest('room5')).toEqual({
            from: 'P1',
            to: 'P2',
        });
  });

  it('getPlayersOfRequest → should return undefined when request does not exist', () => {
        expect(service.getPlayersOfRequest('xxx')).toBeUndefined();
  });
});
