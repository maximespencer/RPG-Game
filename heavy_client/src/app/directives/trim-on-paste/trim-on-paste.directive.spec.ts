import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { TrimOnPasteDirective } from './trim-on-paste.directive';

@Component({
  imports: [FormsModule, TrimOnPasteDirective],
  template: '<input type="text" maxlength="15" appTrimOnPaste [(ngModel)]="value" />',
})
class HostComponent {
  value = '';
}

describe('TrimOnPasteDirective', () => {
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

  beforeEach(async () => {
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    input = fixture.nativeElement.querySelector('input');
    input.focus();
  });

  it('should insert the pasted text without its surrounding whitespace and update the model', () => {
    const event = paste('   John  ');
    expect(event.defaultPrevented).toBeTrue();
    expect(input.value).toBe('John');
    expect(fixture.componentInstance.value).toBe('John');
  });

  // Regression: maxlength used to cut the paste before the spaces were trimmed away.
  it('should keep every letter of a padded paste that only fits once trimmed', () => {
    paste('   abcdefghijklmn');
    expect(input.value).toBe('abcdefghijklmn');
  });

  it('should keep a paste that is still too long, so validation can report it instead of cutting it', () => {
    paste('abcdefghijklmnopq');
    expect(input.value).toBe('abcdefghijklmnopq');
  });

  it('should keep whitespace inside the pasted text, for validation to reject', () => {
    paste('  dse d     e  ');
    expect(input.value).toBe('dse d     e');
  });

  it('should replace the selected text and keep the rest', () => {
    const kept = 'abc';
    input.value = `${kept}XYZ`;
    input.setSelectionRange(kept.length, input.value.length);
    paste('  def ');
    expect(input.value).toBe('abcdef');
  });
});
