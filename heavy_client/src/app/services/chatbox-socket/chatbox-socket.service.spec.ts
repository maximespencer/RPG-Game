import { TestBed } from '@angular/core/testing';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { of, Subject } from 'rxjs';
import { ChatboxSocketService } from './chatbox-socket.service';

describe('ChatboxSocketService', () => {
    const historyCursor = 42;
    let service: ChatboxSocketService;
    let socketClientSpy: jasmine.SpyObj<SocketClientService>;

    beforeEach(() => {
        socketClientSpy = jasmine.createSpyObj('SocketClientService', ['send', 'onObservable']);

        TestBed.configureTestingModule({
            providers: [
                ChatboxSocketService,
                { provide: SocketClientService, useValue: socketClientSpy },
            ],
        });

        service = TestBed.inject(ChatboxSocketService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    describe('sendMessage', () => {
        it('should send a SendMessage event', () => {
            const roomId = 'room1';
            const message: ChatMessage = { sender: 'Player', content: 'hi', time: '10:00' };

            service.sendMessage(roomId, message);

            expect(socketClientSpy.send).toHaveBeenCalledWith(ChatEvents.SendMessage, { roomId, message });
        });
    });

    describe('onMessage', () => {
        it('should listen for ReceiveMessage events scoped to the given room', (done) => {
            const mockMsg: ChatMessage = { sender: 'Player', content: 'hello', time: '11:11' };
            socketClientSpy.onObservable.and.returnValue(of({ roomId: 'room1', message: mockMsg }));

            service.onMessage('room1').subscribe((result) => {
                expect(result).toEqual(jasmine.objectContaining({ sender: 'Player', content: 'hello' }));
                expect(socketClientSpy.onObservable).toHaveBeenCalledWith(ChatEvents.ReceiveMessage);
                done();
            });
        });

        // Regression: the sender's wall-clock time was shown as-is, so players in other time zones saw
        // the sender's hour instead of their own.
        it('should stamp a received message with the receiver local time, not the sender time', () => {
            const arrival = new Date('2026-01-01T09:08:07'); // no "Z": local time, so this holds in any time zone
            jasmine.clock().install();
            jasmine.clock().mockDate(arrival);
            try {
                const fromOtherTimeZone: ChatMessage = { sender: 'Player', content: 'hello', time: '23:59:59' };
                socketClientSpy.onObservable.and.returnValue(of({ roomId: 'room1', message: fromOtherTimeZone }));

                const emitted: ChatMessage[] = [];
                service.onMessage('room1').subscribe((result) => emitted.push(result));

                expect(emitted[0].time).toBe('09:08:07');
            } finally {
                jasmine.clock().uninstall();
            }
        });

        it('should ignore ReceiveMessage events for a different room', () => {
            const mockMsg: ChatMessage = { sender: 'Player', content: 'hello', time: '11:11' };
            socketClientSpy.onObservable.and.returnValue(of({ roomId: 'other-room', message: mockMsg }));

            const emitted: ChatMessage[] = [];
            service.onMessage('room1').subscribe((result) => emitted.push(result));

            expect(emitted).toEqual([]);
        });
    });

    describe('joinGeneralChannel', () => {
        it('should send a JoinGeneralChannel event with the access token', () => {
            service.joinGeneralChannel('token-123');

            expect(socketClientSpy.send).toHaveBeenCalledWith(ChatEvents.JoinGeneralChannel, { accessToken: 'token-123' });
        });
    });

    describe('history', () => {
        it('requests the first and subsequent pages with a cursor', () => {
            service.requestHistory('room1');
            service.requestHistory('room1', historyCursor);

            expect(socketClientSpy.send).toHaveBeenCalledWith(ChatEvents.GetHistory, { roomId: 'room1' });
            expect(socketClientSpy.send).toHaveBeenCalledWith(ChatEvents.GetHistory, { roomId: 'room1', beforeId: historyCursor });
        });

        it('converts persisted timestamps to a local display time', (done) => {
            socketClientSpy.onObservable.and.returnValue(of({
                roomId: 'room1',
                messages: [{ id: 1, sender: 'A', content: 'x', time: '', createdAt: '2026-01-01T12:00:00Z' }],
                isFirstPage: true,
                hasMore: false,
            }));

            service.onHistoryPage().subscribe((page) => {
                expect(page.messages[0].time).toMatch(/^\d{2}:\d{2}:\d{2}$/);
                done();
            });
        });

        it('exposes the room whose history request was rejected', (done) => {
            socketClientSpy.onObservable.and.returnValue(of({ roomId: 'room1' }));

            service.onHistoryRejected().subscribe((roomId) => {
                expect(roomId).toBe('room1');
                expect(socketClientSpy.onObservable).toHaveBeenCalledWith(ChatEvents.HistoryRejected);
                done();
            });
        });
    });

    it('leaves a game chat channel when its results page closes', () => {
        service.leaveGameChannel('room1');

        expect(socketClientSpy.send).toHaveBeenCalledWith(ChatEvents.LeaveGameChannel, 'room1');
    });

    describe('onGeneralChannelJoined', () => {
        it('should listen for GeneralChannelJoined event', (done) => {
            socketClientSpy.onObservable.and.returnValue(of(undefined));

            service.onGeneralChannelJoined().subscribe(() => {
                expect(socketClientSpy.onObservable).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoined);
                done();
            });
        });
    });

    describe('onGeneralChannelJoinRejected', () => {
        it('should listen for GeneralChannelJoinRejected event', (done) => {
            socketClientSpy.onObservable.and.returnValue(of(undefined));

            service.onGeneralChannelJoinRejected().subscribe(() => {
                expect(socketClientSpy.onObservable).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoinRejected);
                done();
            });
        });
    });

    it('drops history responses from before a block/unblock refresh', () => {
        const pages = new Subject<import('@common/interfaces/chat-history.interface').ChatHistoryPage>();
        socketClientSpy.onObservable.and.returnValue(pages);
        const received: string[] = [];
        service.onHistoryPage().subscribe((page) => received.push(page.roomId));
        service.resetHistoryVisibility();
        service.requestHistory('room');
        expect(socketClientSpy.send).toHaveBeenCalledWith(ChatEvents.GetHistory, { roomId: 'room', visibilityVersion: 1 });
        pages.next({ roomId: 'old', messages: [], isFirstPage: true, hasMore: false });
        pages.next({ roomId: 'current', messages: [], isFirstPage: true, hasMore: false, visibilityVersion: 1 });
        expect(received).toEqual(['current']);
    });

});
