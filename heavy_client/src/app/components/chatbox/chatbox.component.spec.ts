import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatBoxComponent } from './chatbox.component';

describe('ChatBoxComponent (presentation only)', () => {
  let fixture: ComponentFixture<ChatBoxComponent>;
  let component: ChatBoxComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ChatBoxComponent] }).compileComponents();
    fixture = TestBed.createComponent(ChatBoxComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders messages without creating a socket or authentication service', () => {
    fixture.componentRef.setInput('messages', [{ sender: 'Alice', content: 'Bonjour', time: '12:00:00' }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.message').textContent).toContain('Bonjour');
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
});
