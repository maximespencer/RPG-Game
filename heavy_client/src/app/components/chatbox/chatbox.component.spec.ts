/* eslint-disable @typescript-eslint/no-explicit-any */
/* any is used in multiple tests to bypass protected attribute for testing purpose */
/* eslint-disable max-lines */

import { ElementRef, SimpleChanges } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChatboxSocketService } from '@app/services/chatbox-socket/chatbox-socket.service';
import { ChatboxStateService } from '@app/services/chatbox-state/chatbox-state.service';
import { ChatboxTabs } from '@common/enums/chatbox-tabs.enum';
import { LogType } from '@common/enums/journal-log-type.enum';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { JournalLog } from '@common/interfaces/journal-log.interface';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs'; //, Subscription
import { ChatBoxComponent } from './chatbox.component';

describe('ChatBoxComponent', () => {
    let component: ChatBoxComponent;
    let fixture: ComponentFixture<ChatBoxComponent>;
    let socketServiceSpy: jasmine.SpyObj<ChatboxSocketService>;
    let stateServiceSpy: jasmine.SpyObj<ChatboxStateService>;
    let mockMessage$: Subject<ChatMessage>;
    let mockLog$: Subject<JournalLog>;
    let messagesContainerMock: ElementRef<HTMLDivElement>;

    beforeEach(async () => {
        mockMessage$ = new Subject<ChatMessage>();
        mockLog$ = new Subject<JournalLog>();
        socketServiceSpy = jasmine.createSpyObj('ChatboxSocketService', ['onMessage', 'sendMessage', 'onLog']);
        socketServiceSpy.onMessage.and.returnValue(mockMessage$.asObservable());
        socketServiceSpy.onLog.and.returnValue(mockLog$.asObservable());

        stateServiceSpy = jasmine.createSpyObj('ChatboxStateService', ['loadMessages', 'getMessages', 'addMessage', 'loadLogs', 'getLogs', 'addLog']);
        stateServiceSpy.getMessages.and.returnValue([]);
        stateServiceSpy.getLogs.and.returnValue([]);

        await TestBed.configureTestingModule({
            imports: [ChatBoxComponent],
            providers: [
                { provide: ChatboxSocketService, useValue: socketServiceSpy },
                { provide: ChatboxStateService, useValue: stateServiceSpy },
                provideTranslateService(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(ChatBoxComponent);
        component = fixture.componentInstance;

        messagesContainerMock = {
            nativeElement: { scrollTop: 0, scrollHeight: 100 },
        } as ElementRef<HTMLDivElement>;

        component['messagesContainer'] = messagesContainerMock;
        component['roomId'] = 'room-one';
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('ngOnChanges', () => {
        it('should subscribe to messages if roomId exists', () => {
            const changes: SimpleChanges = {
                roomId: { currentValue: 'room-one', previousValue: null, firstChange: true, isFirstChange: () => true },
            };
            component.ngOnChanges(changes);
            expect(socketServiceSpy.onMessage).toHaveBeenCalled();
        });

        it('should not subscribe if roomId is null', () => {
            component['roomId'] = null;
            socketServiceSpy.onMessage.calls.reset();
            const changes: SimpleChanges = {
                roomId: { currentValue: null, previousValue: 'room-one', firstChange: false, isFirstChange: () => false },
            };
            component.ngOnChanges(changes);
            expect(socketServiceSpy.onMessage).not.toHaveBeenCalled();
        });

        it('should push messages from the socket and store them', () => {
            const changes: SimpleChanges = {
                roomId: { currentValue: 'room-one', previousValue: null, firstChange: true, isFirstChange: () => true },
            };
            component.ngOnChanges(changes);

            const message: ChatMessage = { sender: 'Player One', content: 'Message 1', time: '12:00:00' };
            mockMessage$.next(message);

            expect(component['messages']).toContain(message);
            expect(component['shouldScroll']).toBeTrue();
            expect(stateServiceSpy.addMessage).toHaveBeenCalledWith('room-one', message);
        });
    });

    describe('ngOnChanges log subscription', () => {
        it('should push logs from the socket and store them', () => {
            const changes: SimpleChanges = {
                roomId: { currentValue: 'room-one', previousValue: null, firstChange: true, isFirstChange: () => true },
            };
            component.ngOnChanges(changes);

            const log: JournalLog = {
                visibleTo: ['all'],
                mentionedPlayers: ['Player One'],
                content: 'Test log',
                time: '12:01:00',
                messageType: LogType.ActionLog,
            };
            mockLog$.next(log);

            expect(component['logs']).toContain(log);
            expect(component['shouldScroll']).toBeTrue();
            expect(stateServiceSpy.addLog).toHaveBeenCalledWith('room-one', log);
        });
    });

    describe('ngAfterViewChecked logsContainer branch', () => {
        it('should scroll logs container when shouldScroll is true and messagesContainer does not exist', () => {
            const scrollSpy = spyOn<any>(component, 'scrollToBottom').and.callThrough();

            component['messagesContainer'] = undefined as unknown as ElementRef<HTMLDivElement>;
            component['logsContainer'] = { nativeElement: { scrollTop: 0, scrollHeight: 400 } } as ElementRef<HTMLDivElement>;
            component['activeTab'] = ChatboxTabs.Journal;
            component['shouldScroll'] = true;

            component.ngAfterViewChecked();

            expect(scrollSpy).toHaveBeenCalled();
            expect(component['shouldScroll']).toBeFalse();
        });
    });

    describe('sendMessage', () => {
        beforeEach(() => {
            component['roomId'] = 'room-one';
            component['newMessage'] = 'Message 1';
        });

        it('should not send empty or whitespace-only messages', () => {
            component['newMessage'] = '   ';
            (component as any).sendMessage();
            expect(socketServiceSpy.sendMessage).not.toHaveBeenCalled();
        });

        it('should not send a message made only of newlines and tabs', () => {
            component['newMessage'] = '\n\t\n';
            (component as any).sendMessage();
            expect(socketServiceSpy.sendMessage).not.toHaveBeenCalled();
        });

        it('should not send a message made only of invisible unicode characters', () => {
            component['newMessage'] = '​​﻿ ';
            (component as any).sendMessage();
            expect(socketServiceSpy.sendMessage).not.toHaveBeenCalled();
        });

        it('should send messages containing UTF-8 and special characters', () => {
            spyOn(Date.prototype, 'toLocaleTimeString').and.returnValue('10:00:00');
            component['newMessage'] = 'Héllo 世界 🎉 <script>';

            (component as any).sendMessage();

            expect(socketServiceSpy.sendMessage).toHaveBeenCalledWith('room-one', {
                sender: component['playerName'],
                content: 'Héllo 世界 🎉 <script>',
                time: '10:00:00',
            });
        });

        it('should ignore a second rapid send once the input has already been cleared', () => {
            spyOn(Date.prototype, 'toLocaleTimeString').and.returnValue('10:00:00');

            (component as any).sendMessage();
            (component as any).sendMessage();

            expect(socketServiceSpy.sendMessage).toHaveBeenCalledTimes(1);
        });

        it('should not send when the chatbox is disabled', () => {
            component['disabled'] = true;
            (component as any).sendMessage();
            expect(socketServiceSpy.sendMessage).not.toHaveBeenCalled();
        });

        it('should call sendMessage when the send button is clicked', () => {
            spyOn(Date.prototype, 'toLocaleTimeString').and.returnValue('10:00:00');
            fixture.detectChanges();

            const button: HTMLButtonElement = fixture.nativeElement.querySelector('.send-button');
            button.click();

            expect(socketServiceSpy.sendMessage).toHaveBeenCalledWith('room-one', {
                sender: component['playerName'],
                content: 'Message 1',
                time: '10:00:00',
            });
        });

        it('should disable the send button when disabled is true', () => {
            component['disabled'] = true;
            fixture.detectChanges();

            const button: HTMLButtonElement = fixture.nativeElement.querySelector('.send-button');
            expect(button.disabled).toBeTrue();
        });

        it('should not send if no roomId', () => {
            component['roomId'] = null;
            (component as any).sendMessage();
            expect(socketServiceSpy.sendMessage).not.toHaveBeenCalled();
        });

        it('should alert if message too long', () => {
            spyOn(window, 'alert');

            /** eslint disabled, it is used to generate a long string for testing */
            // eslint-disable-next-line @typescript-eslint/no-magic-numbers
            component['newMessage'] = 'x'.repeat(201);
            (component as any).sendMessage();
            expect(window.alert).toHaveBeenCalledWith('chat.messageTooLong');
            expect(socketServiceSpy.sendMessage).not.toHaveBeenCalled();
        });

        it('should hand focus back to the input when a draft is refused, not leave it on the button', () => {
            spyOn(window, 'alert');
            const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type="text"]');
            const button: HTMLButtonElement = fixture.nativeElement.querySelector('.send-button');

            // button.focus() is where a real click leaves things before the handler ever runs.
            component['newMessage'] = '   ';
            button.focus();
            (component as any).sendMessage();
            expect(socketServiceSpy.sendMessage).not.toHaveBeenCalled();
            expect(document.activeElement).toBe(input);

            // alert() takes the focus for itself, so the too-long path has to give it back as well.
            /** eslint disabled, it is used to generate a long string for testing */
            // eslint-disable-next-line @typescript-eslint/no-magic-numbers
            component['newMessage'] = 'x'.repeat(201);
            button.focus();
            (component as any).sendMessage();
            expect(document.activeElement).toBe(input);
        });

        it('should send a valid message', () => {
            spyOn(Date.prototype, 'toLocaleTimeString').and.returnValue('10:00:00');
            (component as any).sendMessage();

            expect(socketServiceSpy.sendMessage).toHaveBeenCalledWith('room-one', {
                sender: component['playerName'],
                content: 'Message 1',
                time: '10:00:00',
            });
            expect(component['newMessage']).toBe('');
            expect(component['shouldScroll']).toBeTrue();
        });
    });

    describe('switchTab', () => {
        it('should NOT switch to Journal tab if isJournalActive is false', () => {
            component['isJournalActive'] = false;
            component['activeTab'] = ChatboxTabs.Chat;

            (component as unknown as { switchTab(tab: ChatboxTabs): void }).switchTab(ChatboxTabs.Journal);

            expect(component['activeTab']).toBe(ChatboxTabs.Chat);
        });

        it('should switch active tab', () => {
            component['activeTab'] = ChatboxTabs.Journal;
            (component as any).switchTab(ChatboxTabs.Chat);
            expect(component['activeTab']).toBe(ChatboxTabs.Chat);
        });
    });

    describe('playerName', () => {
        it('should default to Anonymous if no session storage value', () => {
            spyOn(sessionStorage, 'getItem').and.returnValue(null);
            const newComponent = new ChatBoxComponent(socketServiceSpy, stateServiceSpy, TestBed.inject(TranslateService));
            expect(newComponent['playerName']).toBe('Anonymous');
        });

        it('should use playerName from session storage if available', () => {
            spyOn(sessionStorage, 'getItem').and.returnValue('Player Two');
            const newComponent = new ChatBoxComponent(socketServiceSpy, stateServiceSpy, TestBed.inject(TranslateService));
            expect(newComponent['playerName']).toBe('Player Two');
        });
    });

    describe('visibleLogs', () => {
        beforeEach(() => {
            component['playerName'] = 'Player One';
            component['logs'] = [
                { visibleTo: ['all'], mentionedPlayers: ['Player One'], content: 'Log 1', time: '10:00', messageType: LogType.ActionLog },
                { visibleTo: ['Player One'], mentionedPlayers: ['Player Two'], content: 'Log 2', time: '10:01', messageType: LogType.CombatLog },
                { visibleTo: ['Player Two'], mentionedPlayers: ['Player One'], content: 'Log 3', time: '10:02', messageType: LogType.DebugLog },
                { visibleTo: ['Player Two'], mentionedPlayers: ['Player Two'], content: 'Log 4', time: '10:03', messageType: LogType.GameLog },
            ];
        });

        it('should return logs visible to All or current player', () => {
            const result = (component as any).visibleLogs;
            expect(result).toEqual([component['logs'][0], component['logs'][1]]);
        });

        it('should filter logs by mentions when filterByMentionOnly is true', () => {
            component['filterByMentionOnly'] = true;
            const result = (component as any).visibleLogs;
            expect(result).toEqual([component['logs'][0]]);
        });

        it('should return empty array if no logs match mention filter', () => {
            component['playerName'] = 'Unknown';
            component['filterByMentionOnly'] = true;
            const result = (component as any).visibleLogs;
            expect(result).toEqual([]);
        });
    });

    describe('ngAfterViewChecked', () => {
        it('should scroll when shouldScroll is true and messagesContainer exists', () => {
            const scrollSpy = spyOn<any>(component, 'scrollToBottom').and.callThrough();
            component['shouldScroll'] = true;

            component['activeTab'] = ChatboxTabs.Chat;

            component.ngAfterViewChecked();
            expect(scrollSpy).toHaveBeenCalled();
            expect(component['shouldScroll']).toBeFalse();
        });

        it('should not scroll when shouldScroll is false', () => {
            const scrollSpy = spyOn<any>(component, 'scrollToBottom');
            component['shouldScroll'] = false;
            component.ngAfterViewChecked();
            expect(scrollSpy).not.toHaveBeenCalled();
        });
    });

    describe('scrollToBottom', () => {
        it('should scroll messages container when active tab is Chat', () => {
            const mockElem = { scrollTop: 0, scrollHeight: 300 };
            component['messagesContainer'] = { nativeElement: mockElem } as ElementRef<HTMLDivElement>;
            component['activeTab'] = ChatboxTabs.Chat;

            (component as any).scrollToBottom();
            /** eslint disabled, it is used to for testing */
            // eslint-disable-next-line @typescript-eslint/no-magic-numbers
            expect(mockElem.scrollTop).toBe(300);
        });

        it('should scroll logs container when active tab is Journal', () => {
            const mockElem = { scrollTop: 0, scrollHeight: 700 };
            component['logsContainer'] = { nativeElement: mockElem } as ElementRef<HTMLDivElement>;
            component['activeTab'] = ChatboxTabs.Journal;

            (component as any).scrollToBottom();
            /** eslint disabled, it is used for testing */
            // eslint-disable-next-line @typescript-eslint/no-magic-numbers
            expect(mockElem.scrollTop).toBe(700);
        });

        it('should do nothing if no container exists', () => {
            component['messagesContainer'] = undefined as unknown as ElementRef<HTMLDivElement>;
            component['logsContainer'] = undefined as unknown as ElementRef<HTMLDivElement>;
            component['activeTab'] = 'UNKNOWN_TAB' as ChatboxTabs;

            expect(() => (component as any).scrollToBottom()).not.toThrow();
        });
    });

    describe('unsubscribeSocket', () => {
        it('should unsubscribe from subscriptions if they exist', () => {
            component['msgSub'] = jasmine.createSpyObj('Subscription', ['unsubscribe']);
            component['logSub'] = jasmine.createSpyObj('Subscription', ['unsubscribe']);

            (component as any).unsubscribeSocket();

            expect(component['msgSub']).toBeUndefined();
            expect(component['logSub']).toBeUndefined();
        });

        it('should not throw if no subscriptions exist', () => {
            component['msgSub'] = undefined;
            component['logSub'] = undefined;

            expect(() => (component as any).unsubscribeSocket()).not.toThrow();
        });
    });

    describe('ngOnDestroy', () => {
        it('should unsubscribe sockets on destroy', () => {
            component['msgSub'] = jasmine.createSpyObj('Subscription', ['unsubscribe']);
            component['logSub'] = jasmine.createSpyObj('Subscription', ['unsubscribe']);

            component.ngOnDestroy();

            expect(component['msgSub']).toBeUndefined();
            expect(component['logSub']).toBeUndefined();
        });
    });

    describe('getStorageKey', () => {
        it('should return roomId when defined', () => {
            component['roomId'] = 'test-room';
            expect((component as any).getStorageKey()).toEqual('test-room');
        });

        it('should return fallback key when roomId is null', () => {
            component['roomId'] = null;
            expect((component as any).getStorageKey()).toEqual('unknown-room');
        });
    });

    describe('showJournal', () => {
        it('should show the tab bar with Chat and Journal by default', () => {
            fixture.detectChanges();
            const tabs = fixture.nativeElement.querySelectorAll('.chatbox-tabs .tab');
            expect(tabs.length).toBe(2);
        });

        it('should hide the tab bar entirely when showJournal is false', () => {
            component['showJournal'] = false;
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelector('.chatbox-tabs')).toBeNull();
            expect(fixture.nativeElement.querySelector('.tab-content.chat')).not.toBeNull();
        });
    });

    describe('stopGameShortcuts', () => {
        it('should stop propagation, immediate propagation, and prevent default', () => {
            const event = {
                stopPropagation: jasmine.createSpy('stopPropagation'),
                stopImmediatePropagation: jasmine.createSpy('stopImmediatePropagation'),
                preventDefault: jasmine.createSpy('preventDefault'),
            } as unknown as KeyboardEvent;

            (component as any).stopGameShortcuts(event);

            expect(event.stopPropagation).toHaveBeenCalled();
            expect(event.stopImmediatePropagation).toHaveBeenCalled();
            expect(event.preventDefault).toHaveBeenCalled();
        });
    });

    describe('draft handling', () => {
        beforeEach(() => {
            component.ngOnChanges({ roomId: { currentValue: 'room-one', previousValue: null, firstChange: true, isFirstChange: () => true } });
            socketServiceSpy.sendMessage.calls.reset();
        });

        it('should disable Envoyer and send nothing for a whitespace-only draft', () => {
            component['newMessage'] = '    ';
            fixture.detectChanges();
            const send = fixture.nativeElement.querySelector('.send-button') as HTMLButtonElement;
            expect(send.disabled).toBeTrue();
            component['sendMessage']();
            expect(socketServiceSpy.sendMessage).not.toHaveBeenCalled();
        });

        it('should send the message trimmed', () => {
            component['newMessage'] = '   hello there   ';
            component['sendMessage']();
            expect(socketServiceSpy.sendMessage).toHaveBeenCalledWith('room-one', jasmine.objectContaining({ content: 'hello there' }));
        });

        // Regression: rows were tracked by an HH:MM:SS timestamp, so a burst within one second collided (NG0955).
        it('should render every message of a same-second burst', () => {
            const time = '12:00:00';
            const burstSize = 3;
            for (let i = 0; i < burstSize; i++) mockMessage$.next({ sender: 'p', content: `burst ${i}`, time });
            fixture.detectChanges();
            const contents = Array.from(fixture.nativeElement.querySelectorAll('.content') as NodeListOf<HTMLElement>).map((el) => el.textContent);
            expect(contents.filter((c) => c?.startsWith('burst')).length).toBe(burstSize);
        });
    });
});
