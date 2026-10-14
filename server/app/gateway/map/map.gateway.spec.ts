import { MapEvents } from '@common/enums/socket-events/map-events.enum';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { Server } from 'socket.io';
import { MapGateway } from './map.gateway';

describe('MapGateway', () => {
    let gateway: MapGateway;
    let emitter: EventEmitter2;
    const server = { emit: jest.fn() } as unknown as Server;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            imports: [EventEmitterModule.forRoot()],
            providers: [MapGateway],
        }).compile();
        await module.init(); // registers the @OnEvent listeners
        gateway = module.get(MapGateway);
        gateway.server = server;
        emitter = module.get(EventEmitter2);
        jest.clearAllMocks();
    });

    it.each([MapEvents.Created, MapEvents.Edited, MapEvents.StateChanged, MapEvents.Deleted, MapEvents.OwnerMapsDeleted])(
        'broadcasts maps.changed with no payload on %s',
        (event) => {
            emitter.emit(event, event === MapEvents.OwnerMapsDeleted ? [] : 'id-1');
            expect(server.emit).toHaveBeenCalledWith(MapEvents.Changed);
        },
    );

    it('never broadcasts map contents', () => {
        emitter.emit(MapEvents.Edited, 'id-1');
        const changedCalls = (server.emit as jest.Mock).mock.calls.filter(([event]) => event === MapEvents.Changed);
        expect(changedCalls).toEqual([[MapEvents.Changed]]);
    });

    it('emits mapDeleted for a single delete', () => {
        emitter.emit(MapEvents.Deleted, 'id-1');
        expect(server.emit).toHaveBeenCalledWith('mapDeleted', 'id-1');
    });

    it('emits mapDeleted for every map of a deleted account', () => {
        emitter.emit(MapEvents.OwnerMapsDeleted, ['a', 'b']);
        expect(server.emit).toHaveBeenCalledWith('mapDeleted', 'a');
        expect(server.emit).toHaveBeenCalledWith('mapDeleted', 'b');
    });
});
