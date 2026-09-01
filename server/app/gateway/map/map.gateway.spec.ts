import { MapService } from '@app/services/map/map.service';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { Server } from 'socket.io';
import { MapGateway } from './map.gateway';

const mockMapService = {
    getAllMaps: jest.fn(),
};

describe('MapGateway', () => {
    let gateway: MapGateway;

    const mockServer = {
        emit: jest.fn(),
    } as unknown as Server;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({

            imports: [EventEmitterModule.forRoot()],
            providers: [
                MapGateway,
                {
                    provide: MapService,
                    useValue: mockMapService,
                },
            ],
        }).compile();

        gateway = module.get<MapGateway>(MapGateway);
        gateway.server = mockServer;
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(gateway).toBeDefined();
    });

    describe('handleUpdate', () => {
        it('should call mapService.getAllMaps and emit mapsUpdated event', async () => {
            const mockMaps = [{ id: '123', name: 'aName' }, { id: '456', name: 'alsoName' }];
            mockMapService.getAllMaps.mockResolvedValue(mockMaps);

            await gateway.handleUpdate();

            expect(mockMapService.getAllMaps).toHaveBeenCalledTimes(1);
            expect(mockServer.emit).toHaveBeenCalledTimes(1);
            expect(mockServer.emit).toHaveBeenCalledWith('mapsUpdated', mockMaps);
        });
    });

     describe('handleMapDeleted', () => {
        it('should emit mapDeleted event with the given mapId', () => {
            const mapId = 'map-123';

            gateway.handleMapDeleted(mapId);

            expect(mockServer.emit).toHaveBeenCalledTimes(1);
            expect(mockServer.emit).toHaveBeenCalledWith('mapDeleted', mapId);
        });
    });

});
