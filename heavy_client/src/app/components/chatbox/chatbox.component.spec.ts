import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DELETED_SENDER_NAME, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatBoxComponent } from './chatbox.component';

describe('ChatBoxComponent (presentation only)', () => {
    let fixture: ComponentFixture<ChatBoxComponent>;
    let component: ChatBoxComponent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ChatBoxComponent],
            providers: [provideTranslateService({ lang: 'fr' })],
        }).compileComponents();
        TestBed.inject(TranslateService).setTranslation('fr', { chat: { journalTab: 'Journal', detach: 'Détacher' } });
        fixture = TestBed.createComponent(ChatBoxComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('renders messages without creating a socket or authentication service', () => {
        fixture.componentRef.setInput('messages', [{ sender: 'Alice', content: 'Bonjour', time: '12:00:00' }]);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.message').textContent).toContain('Bonjour');
    });

    it('marks messages as mine by sender id, not by name, so a rename keeps them attributed correctly', () => {
        fixture.componentRef.setInput('userId', 'me-id');
        fixture.componentRef.setInput('playerName', 'NewName');
        fixture.componentRef.setInput('messages', [
            { sender: 'OldName', content: 'before rename', time: 't', senderId: 'me-id' },
            { sender: 'NewName', content: 'other account took my old name', time: 't', senderId: 'other-id' },
        ]);
        fixture.detectChanges();
        const [mine, theirs] = fixture.nativeElement.querySelectorAll('.message');
        expect(mine.classList).toContain('user');
        expect(theirs.classList).not.toContain('user');
    });

    it("shows each sender's avatar next to its name, and a placeholder when there is none (3.4.1.3)", () => {
        fixture.componentRef.setInput('messages', [
            { sender: 'Alice', content: 'a', time: 't', senderAvatar: 'assets/profile-avatars/profile1.webp' },
            { sender: '[supprimé]', content: 'b', time: 't', senderAvatar: null },
        ]);
        fixture.detectChanges();
        const [first, second] = fixture.nativeElement.querySelectorAll('.message-header');
        expect(first.querySelector('img.sender-avatar').getAttribute('src')).toBe('assets/profile-avatars/profile1.webp');
        expect(first.querySelector('.sender-name').textContent).toBe('Alice');
        expect(second.querySelector('img')).toBeNull();
        expect(second.querySelector('.sender-avatar.placeholder')).not.toBeNull();
    });

    it("shows a deleted account's name in the current language (3.3.1.13)", () => {
        const translate = TestBed.inject(TranslateService);
        translate.setTranslation('en', { chat: { deletedSender: '[deleted]' } });
        translate.use('en');
        fixture.componentRef.setInput('messages', [{ sender: DELETED_SENDER_NAME, content: 'a', time: 't', senderAvatar: null }]);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.sender-name').textContent).toBe('[deleted]');
    });

    it('falls back to the placeholder when an avatar fails to load (a photo since replaced)', () => {
        fixture.componentRef.setInput('messages', [{ sender: 'Alice', content: 'a', time: 't', senderAvatar: 'https://x/old.png' }]);
        fixture.detectChanges();
        fixture.nativeElement.querySelector('img.sender-avatar').dispatchEvent(new Event('error'));
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('img.sender-avatar')).toBeNull();
        expect(fixture.nativeElement.querySelector('.sender-avatar.placeholder')).not.toBeNull();
    });

    it('emits each draft edit for preservation outside the component', () => {
        const draft = spyOn(component.draftChange, 'emit');
        const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type=text]');
        input.value = 'Mon brouillon';
        input.dispatchEvent(new Event('input'));
        expect(draft).toHaveBeenCalledOnceWith('Mon brouillon');
    });

    it('emits a valid message once and returns focus to the input', () => {
        component.newMessage = 'Bonjour';
        fixture.detectChanges();
        const sent = spyOn(component.messageSent, 'emit');
        fixture.nativeElement.querySelector('.send-button').click();
        expect(sent).toHaveBeenCalledOnceWith('Bonjour');
        expect(document.activeElement).toBe(fixture.nativeElement.querySelector('input[type=text]'));
    });

    it('does not emit empty, invisible, oversized or disabled messages', () => {
        const sent = spyOn(component.messageSent, 'emit');
        spyOn(window, 'alert');
        for (const draft of ['', '  ', '\u200B\uFEFF', 'x'.repeat(MAX_MESSAGE_LENGTH + 1)]) {
            component.newMessage = draft;
            component['sendMessage']();
        }
        component.newMessage = 'Bonjour';
        component.disabled = true;
        component['sendMessage']();
        expect(sent).not.toHaveBeenCalled();
        expect(window.alert).toHaveBeenCalled();
    });

    it('does not send during IME composition', () => {
        component.newMessage = 'Bonjour';
        const sent = spyOn(component.messageSent, 'emit');
        const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type=text]');
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }));
        expect(sent).not.toHaveBeenCalled();
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        expect(sent).toHaveBeenCalledOnceWith('Bonjour');
    });

    it('keeps Journal disabled and hides it in General', () => {
        expect(fixture.nativeElement.querySelectorAll('.tab')[1].disabled).toBeTrue();
        fixture.componentRef.setInput('showJournal', false);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.chatbox-tabs')).toBeNull();
    });

    it('renders every same-second message and preserves UTF-8 content when sending', () => {
        const messages = ['Bonjour 🪐', 'été', 'こんにちは'].map((content) => ({ sender: 'Alice', content, time: '12:00:00' }));
        fixture.componentRef.setInput('messages', messages);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelectorAll('.message').length).toBe(messages.length);
        const sent = spyOn(component.messageSent, 'emit');
        component.newMessage = messages[0].content;
        component['sendMessage']();
        expect(sent).toHaveBeenCalledOnceWith(messages[0].content);
    });

    it('translates validation and returns focus even when the draft is refused', () => {
        const translate = TestBed.inject(TranslateService);
        translate.setTranslation('en', { chat: { messageTooLong: 'Message too long' } });
        translate.use('en');
        const alert = spyOn(window, 'alert');
        component.newMessage = 'x'.repeat(MAX_MESSAGE_LENGTH + 1);
        component['sendMessage']();
        expect(alert).toHaveBeenCalledOnceWith('Message too long');
        expect(document.activeElement).toBe(fixture.nativeElement.querySelector('input[type=text]'));
    });

    it('blocks game keyboard shortcuts without preventing normal text editing', () => {
        const event = new KeyboardEvent('keydown', { key: 'a', cancelable: true });
        const stop = spyOn(event, 'stopImmediatePropagation');
        component['stopGameShortcuts'](event);
        expect(stop).toHaveBeenCalled();
        expect(event.defaultPrevented).toBeFalse();
    });
});
