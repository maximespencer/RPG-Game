import { ComponentFixture, TestBed } from '@angular/core/testing';
import { emptyChatState } from '@app/interfaces/chat/chat-state';
import { MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { ChatPanelComponent } from './chat-panel.component';

describe('ChatPanelComponent responsive layout', () => {
    let fixture: ComponentFixture<ChatPanelComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ChatPanelComponent],
            providers: [provideTranslateService({ lang: 'fr' })],
        }).compileComponents();
        TestBed.inject(TranslateService).setTranslation('fr', { chat: { send: 'Envoyer' } });
        fixture = TestBed.createComponent(ChatPanelComponent);
    });

    for (const narrow of [true, false]) {
        it(`keeps the current chat readable in a ${narrow ? 'game sidebar' : 'wide panel'}`, () => {
            const host: HTMLElement = fixture.nativeElement;
            host.style.width = narrow ? '330px' : '620px';
            host.style.height = '480px';
            const state = emptyChatState();
            state.userId = 'me';
            state.generalJoined = true;
            state.general.messages = [
                { sender: 'Alice', senderId: 'me', content: 'mekfmf ké', time: '16:32:16' },
                { sender: 'VeryLongSenderNameWithoutSpaces', senderId: 'other', content: 'x'.repeat(MAX_MESSAGE_LENGTH), time: '16:32:48' },
            ];
            fixture.componentRef.setInput('state', state);
            fixture.detectChanges();

            const messages = host.querySelector('.messages') as HTMLElement;
            expect(messages.scrollWidth).toBeLessThanOrEqual(messages.clientWidth);
            for (const bubble of Array.from(messages.querySelectorAll<HTMLElement>('.message'))) {
                const bounds = bubble.getBoundingClientRect();
                const sender = bubble.querySelector('.sender-name') as HTMLElement;
                const timestamp = bubble.querySelector('.message-time') as HTMLElement;
                expect(sender.getBoundingClientRect().width).toBeGreaterThan(0);
                expect(timestamp.getBoundingClientRect().right).toBeLessThanOrEqual(bounds.right);
                expect(bubble.scrollWidth).toBeLessThanOrEqual(bubble.clientWidth);
                const content = bubble.querySelector('.content') as HTMLElement;
                const range = document.createRange();
                range.selectNodeContents(content);
                expect(range.getBoundingClientRect().right).toBeLessThanOrEqual(bounds.right);
                expect(range.getBoundingClientRect().bottom).toBeLessThanOrEqual(bounds.bottom);
                const timeBounds = timestamp.getBoundingClientRect();
                expect(timeBounds.top).toBeGreaterThanOrEqual(content.getBoundingClientRect().bottom);
                expect(timeBounds.right).toBe(content.getBoundingClientRect().right);
                expect(timestamp.textContent?.trim()).toMatch(/^\d{2}:\d{2}:\d{2}$/);
            }
            const input = host.querySelector('input[type=text][maxlength]') as HTMLInputElement;
            const send = host.querySelector('.send-button') as HTMLButtonElement;
            expect(send.textContent?.trim()).toBe('Envoyer');
            if (narrow) {
                expect(send.getBoundingClientRect().top).toBeGreaterThanOrEqual(input.getBoundingClientRect().bottom);
                expect(input.getBoundingClientRect().width).toBeGreaterThan(send.getBoundingClientRect().width);
            } else {
                expect(send.getBoundingClientRect().left).toBeGreaterThanOrEqual(input.getBoundingClientRect().right);
            }
            expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
        });
    }
});
