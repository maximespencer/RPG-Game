import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { NoWhitespaceDirective } from './no-whitespace.directive';

@Component({
  imports: [FormsModule, NoWhitespaceDirective],
  template: '<input type="text" maxlength="15" appNoWhitespace [(ngModel)]="value" />',
})
class HostComponent {
  value = '';
}

describe('NoWhitespaceDirective', () => {
  let fixture: ComponentFixture<HostComponent>;
  let input: HTMLInputElement;

  const paste = (text: string): ClipboardEvent => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', text);
    const event = new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true });
    input.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  };

  const type = (data: string): InputEvent => {
    const event = new InputEvent('beforeinput', { data, inputType: 'insertText', bubbles: true, cancelable: true });
    input.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    input = fixture.nativeElement.querySelector('input');
    input.focus();
  });

  it('should refuse a typed space', () => {
    input.value = 'John';
    input.setSelectionRange(input.value.length, input.value.length);
    const event = type(' ');
    expect(event.defaultPrevented).toBeTrue();
    expect(input.value).toBe('John');
  });

  it('should let other typed characters through untouched', () => {
    const event = type('a');
    expect(event.defaultPrevented).toBeFalse();
  });

  it('should insert multi-character input without its whitespace', () => {
    type('John Smith');
    expect(input.value).toBe('JohnSmith');
    expect(fixture.componentInstance.value).toBe('JohnSmith');
  });

  it('should paste without any whitespace and update the model', () => {
    const event = paste('  dse d \t e  ');
    expect(event.defaultPrevented).toBeTrue();
    expect(input.value).toBe('dsede');
    expect(fixture.componentInstance.value).toBe('dsede');
  });

  // Same reason as TrimOnPasteDirective: maxlength must not cut a paste before its spaces are gone.
  it('should keep every letter of a padded paste that only fits once stripped', () => {
    paste('   abcdefghijklmn');
    expect(input.value).toBe('abcdefghijklmn');
  });

  it('should replace the selected text and keep the rest', () => {
    const kept = 'abc';
    input.value = `${kept}XYZ`;
    input.setSelectionRange(kept.length, input.value.length);
    paste(' d e f ');
    expect(input.value).toBe('abcdef');
  });
});
