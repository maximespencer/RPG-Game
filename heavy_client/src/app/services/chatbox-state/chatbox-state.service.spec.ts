import { TestBed } from '@angular/core/testing';
import { LogType } from '@common/enums/journal-log-type.enum';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { JournalLog } from '@common/interfaces/journal-log.interface';
import { ChatboxStateService } from './chatbox-state.service';


describe('ChatboxStateService', () => {
    let service: ChatboxStateService;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [ChatboxStateService],
        });
        service = TestBed.inject(ChatboxStateService);
        sessionStorage.clear();
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('clears only the departing room and its persisted logs', () => {
        const message = { sender: 'Alice', content: 'Salut', time: '12:00:00' };
        service.addMessage('general', message);
        service.addMessage('ROOM1', message);
        sessionStorage.setItem('log-ROOM1', '[]');
        service.clearRoom('ROOM1');
        expect(service.getMessages('ROOM1')).toEqual([]);
        expect(sessionStorage.getItem('chat-ROOM1')).toBeNull();
        expect(sessionStorage.getItem('log-ROOM1')).toBeNull();
        expect(service.getMessages('general')).toEqual([message]);
    });

    it('preserves a restored account and clears all chat data when accounts change or log out', () => {
        service.setAccount('alice');
        service.addMessage('general', { sender: 'Alice', content: 'Salut', time: '12:00:00' });
        sessionStorage.setItem('other-feature', 'preserve');
        service.setAccount('alice');
        expect(service.getMessages('general').length).toBe(1);
        service.setAccount('bob');
        expect(service.getMessages('general')).toEqual([]);
        expect(sessionStorage.getItem('chat-general')).toBeNull();
        service.setAccount(null);
        expect(sessionStorage.getItem('chat-account')).toBeNull();
        expect(sessionStorage.getItem('other-feature')).toBe('preserve');
    });

    describe('getMessages', () => {
        it('should return empty array if no messages exist for room', () => {
            expect(service.getMessages('room1')).toEqual([]);
        });

        it('should return messages after adding them', () => {
            const message: ChatMessage = {
                sender: 'Player One',
                content: 'Message 1',
                time: '12:00:00',
            };
            service.addMessage('room1', message);
            expect(service.getMessages('room1')).toEqual([message]);
        });
    });

    describe('addMessage', () => {
        it('should add message to messagesMap and sessionStorage', () => {
            const message: ChatMessage = {
                sender: 'Player Two',
                content: 'Message 2',
                time: '10:30:00',
            };
            service.addMessage('room2', message);
            expect(service.getMessages('room2')).toEqual([message]);

            const storedRaw = sessionStorage.getItem('chat-room2');
            expect(storedRaw).toBeTruthy();
            const stored = storedRaw ? JSON.parse(storedRaw) : [];
            expect(stored).toEqual([message]);
        });

        it('should append messages to existing array', () => {
            const message1: ChatMessage = {
                sender: 'Player One',
                content: 'Message 1',
                time: '09:00:00',
            };
            const message2: ChatMessage = {
                sender: 'Player Two',
                content: 'Message 2',
                time: '09:01:00',
            };
            service.addMessage('room3', message1);
            service.addMessage('room3', message2);

            expect(service.getMessages('room3')).toEqual([message1, message2]);

            const storedRaw = sessionStorage.getItem('chat-room3');
            const stored = storedRaw ? JSON.parse(storedRaw) : [];
            expect(stored).toEqual([message1, message2]);
        });
    });

    describe('loadMessages', () => {
        it('should load messages from sessionStorage into messagesMap', () => {
            const messages: ChatMessage[] = [
                { sender: 'Player One', content: 'Message 1', time: '08:00:00' },
                { sender: 'Player Two', content: 'Message 2', time: '08:01:00' },
            ];
            sessionStorage.setItem('chat-room4', JSON.stringify(messages));

            service.loadMessages('room4');
            expect(service.getMessages('room4')).toEqual(messages);
        });

        it('should not fail if sessionStorage is empty', () => {
            expect(() => service.loadMessages('room5')).not.toThrow();
            expect(service.getMessages('room5')).toEqual([]);
        });
    });

    describe('Logs Handling', () => {
        describe('getLogs', () => {
            it('should return empty array if no logs exist for a room', () => {
                expect(service.getLogs('room-log-1')).toEqual([]);
            });

            it('should return logs after adding them', () => {
                const log: JournalLog = {
                    visibleTo: ['All'],
                    mentionedPlayers: ['Player One'],
                    content: 'Test log entry',
                    time: '12:05:00',
                    messageType: LogType.ActionLog
                };

                service.addLog('room-log-1', log);

                expect(service.getLogs('room-log-1')).toEqual([log]);
            });
        });

        describe('addLog', () => {
            it('should add log to logsMap and store it in sessionStorage', () => {
                const log: JournalLog = {
                    visibleTo: ['Player One'],
                    mentionedPlayers: ['Player One'],
                    content: 'Log entry #1',
                    time: '14:00:00',
                    messageType: LogType.ActionLog
                };

                service.addLog('room-log-2', log);

                expect(service.getLogs('room-log-2')).toEqual([log]);

                const storedRaw = sessionStorage.getItem('log-room-log-2');
                expect(storedRaw).toBeTruthy();

                const stored = storedRaw ? JSON.parse(storedRaw) : [];
                expect(stored).toEqual([log]);
            });

            it('should append logs to existing room entry', () => {
                const log1: JournalLog = {
                    visibleTo: ['All'],
                    mentionedPlayers: ['Player One'],
                    content: 'First log',
                    time: '10:00:00',
                    messageType: LogType.ActionLog
                };

                const log2: JournalLog = {
                    visibleTo: ['All'],
                    mentionedPlayers: ['Player Two'],
                    content: 'Second log',
                    time: '10:01:00',
                    messageType: LogType.CombatLog
                };

                service.addLog('room-log-3', log1);
                service.addLog('room-log-3', log2);

                expect(service.getLogs('room-log-3')).toEqual([log1, log2]);

                const storedRaw = sessionStorage.getItem('log-room-log-3');
                const stored = storedRaw ? JSON.parse(storedRaw) : [];
                expect(stored).toEqual([log1, log2]);
            });
        });

        describe('loadLogs', () => {
            it('should load logs from sessionStorage into logsMap', () => {
                const logs: JournalLog[] = [
                    { visibleTo: ['All'], mentionedPlayers: ['A'], content: 'Log A', time: '11:00:00', messageType: LogType.ActionLog },
                    { visibleTo: ['Player One'], mentionedPlayers: ['B'], content: 'Log B', time: '11:01:00', messageType: LogType.CombatLog }
                ];

                sessionStorage.setItem('log-room-log-4', JSON.stringify(logs));

                service.loadLogs('room-log-4');

                expect(service.getLogs('room-log-4')).toEqual(logs);
            });

            it('should not throw if no log exists in sessionStorage', () => {
                expect(() => service.loadLogs('room-log-5')).not.toThrow();
                expect(service.getLogs('room-log-5')).toEqual([]);
            });
        });
    });
});

