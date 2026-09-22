// Shared harness for chatbox.gateway.spec.ts and chatbox.gateway.session.spec.ts. Not named
// *.spec.ts so Jest does not try to run it as a suite of its own.

import { AuthService, SessionContext } from '@app/services/auth/auth.service';
import { Test, TestingModule } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { ChatboxGateway } from './chatbox.gateway';

export const AUTH_SESSION_ID = 'auth-session-1';

export interface AuthServiceMock {
    verifySession: jest.Mock;
    isCurrentSession: jest.Mock;
    touchSessions: jest.Mock;
    releaseSessionForUser: jest.Mock;
}

export interface GatewayHarness {
    gateway: ChatboxGateway;
    authService: AuthServiceMock;
    mockClient: Partial<Socket>;
    mockServer: Partial<Server>;
    mockServerTo: { emit: jest.Mock };
    // Every socket the gateway may look up by id when revoking a session.
    liveSockets: Map<string, Partial<Socket>>;
}

export const sessionOf = (userId: string, authSessionId: string | null = AUTH_SESSION_ID): SessionContext => ({ userId, authSessionId });

export async function createGatewayHarness(): Promise<GatewayHarness> {
    const mockServerTo = { emit: jest.fn() };
    const liveSockets = new Map<string, Partial<Socket>>();
    const mockServer: Partial<Server> = {
        to: jest.fn().mockReturnValue(mockServerTo),
        sockets: { sockets: liveSockets } as unknown as Server['sockets'],
    };

    const mockClient: Partial<Socket> = {
        id: 'socket123',
        join: jest.fn(),
        emit: jest.fn(),
        disconnect: jest.fn(),
        to: jest.fn().mockReturnValue(mockServerTo),
        rooms: new Set<string>(),
        data: {},
    };

    const authService: AuthServiceMock = {
        verifySession: jest.fn(),
        isCurrentSession: jest.fn().mockResolvedValue(true),
        touchSessions: jest.fn().mockResolvedValue([]),
        releaseSessionForUser: jest.fn().mockResolvedValue(undefined),
    };

    liveSockets.set(mockClient.id as string, mockClient);

    const module: TestingModule = await Test.createTestingModule({
        providers: [ChatboxGateway, { provide: AuthService, useValue: authService }],
    }).compile();

    const gateway = module.get<ChatboxGateway>(ChatboxGateway);
    gateway.server = mockServer as Server;

    jest.clearAllMocks();

    return { gateway, authService, mockClient, mockServer, mockServerTo, liveSockets };
}
