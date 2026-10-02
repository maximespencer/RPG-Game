import { Directive, ElementRef, HostListener } from '@angular/core';

/**
 * Strips surrounding whitespace from pasted text before it lands in the field.
 *
 * For fields whose value is trimmed anyway (usernames, emails, names): `maxlength` cuts a paste
 * *before* the app trims it, so "   abcdefghijklmn" lost its last letters to spaces that were about to
 * be thrown away. Inserting the trimmed text with setRangeText() also bypasses `maxlength`, so a paste
 * that is still too long shows the field's "too long" error instead of being cut without a word.
 *
 * Not for passwords: there, surrounding spaces are part of the value.
 */
@Directive({
  selector: 'input[appTrimOnPaste]',
})
export class TrimOnPasteDirective {
  constructor(private readonly elementRef: ElementRef<HTMLInputElement>) {}

  @HostListener('paste', ['$event'])
  onPaste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text');
    if (text === undefined) return;

    event.preventDefault();
    const input = this.elementRef.nativeElement;
    const end = input.value.length;
    input.setRangeText(text.trim(), input.selectionStart ?? end, input.selectionEnd ?? end, 'end');
    // ngModel listens for "input"; setRangeText() doesn't fire it on its own.
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
