import { INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';
import { PresenceIoAdapter, SOCKET_PING_INTERVAL_MS, SOCKET_PING_TIMEOUT_MS } from './presence-io.adapter';

// Stands in for the game gateways: plain options, and created before anything presence-related.
@WebSocketGateway({ cors: true })
class FirstGateway {
    @WebSocketServer() server: Server;
}

@Module({ providers: [FirstGateway] })
class FirstModule {}

interface EngineOptions {
    pingInterval: number;
    pingTimeout: number;
}

describe('PresenceIoAdapter', () => {
    let app: INestApplication;

    afterEach(async () => app?.close());

    const engineOptionsOf = (server: Server) => (server as unknown as { engine: { opts: EngineOptions } }).engine.opts;

    // The regression this exists for: the shared server is built from the first gateway's
    // options, so ping settings anywhere else were dropped and a dead peer held its lease ~45 s.
    it('should apply the ping options even when the first gateway created declares none', async () => {
        const moduleRef = await Test.createTestingModule({ imports: [FirstModule] }).compile();
        app = moduleRef.createNestApplication();
        app.useWebSocketAdapter(new PresenceIoAdapter(app));
        await app.init();

        const { pingInterval, pingTimeout } = engineOptionsOf(app.get(FirstGateway).server);

        expect(pingInterval).toBe(SOCKET_PING_INTERVAL_MS);
        expect(pingTimeout).toBe(SOCKET_PING_TIMEOUT_MS);
    });

    it('should keep the options the gateway did declare', async () => {
        const moduleRef = await Test.createTestingModule({ imports: [FirstModule] }).compile();
        app = moduleRef.createNestApplication();
        app.useWebSocketAdapter(new PresenceIoAdapter(app));
        await app.init();

        expect(engineOptionsOf(app.get(FirstGateway).server)).toEqual(expect.objectContaining({ cors: true }));
    });
});
