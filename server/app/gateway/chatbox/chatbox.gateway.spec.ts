import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { ChatboxGateway } from './chatbox.gateway';

describe('ChatboxGateway', () => {
    let gateway: ChatboxGateway;

    const mockServerTo = { emit: jest.fn() };
    const mockServer: Partial<Server> = {
        to: jest.fn().mockReturnValue(mockServerTo),
    };

    const mockClient: Partial<Socket> = {
        id: 'socket123',
        join: jest.fn(),
        to: jest.fn().mockReturnValue(mockServerTo),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [ChatboxGateway],
        }).compile();

        gateway = module.get<ChatboxGateway>(ChatboxGateway);
        gateway.server = mockServer as Server;

        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(gateway).toBeDefined();
    });

    describe('handleMessage', () => {
        it('should emit ReceiveMessage to the correct room', () => {
            const roomId = 'room1';
            const message: ChatMessage = {
                content: 'hello',
                sender: 'p1',
                time: new Date().toISOString(),
            };

            gateway.handleMessage(mockClient as Socket, { roomId, message });

            expect(mockServer.to).toHaveBeenCalledWith(roomId);
            expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, message);
        });

        it('should emit to multiple calls if needed', () => {
            const roomId = 'room2';
            const message1: ChatMessage = { content: 'msg1', sender: 'p1', time: 't1' };
            const message2: ChatMessage = { content: 'msg2', sender: 'p2', time: 't2' };

            gateway.handleMessage(mockClient as Socket, { roomId, message: message1 });
            gateway.handleMessage(mockClient as Socket, { roomId, message: message2 });

            expect(mockServer.to).toHaveBeenCalledTimes(2);
            expect(mockServerTo.emit).toHaveBeenNthCalledWith(1, ChatEvents.ReceiveMessage, message1);
            expect(mockServerTo.emit).toHaveBeenNthCalledWith(2, ChatEvents.ReceiveMessage, message2);
        });
    });
});
