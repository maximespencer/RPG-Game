import { Directive, ElementRef, HostListener } from '@angular/core';

const HAS_WHITESPACE = /\s/;
const ALL_WHITESPACE = /\s/g;

/**
 * Keeps every whitespace character out of the field: a typed space does nothing and a paste lands
 * without its spaces.
 *
 * For emails, usernames and passwords, none of which may contain any. Stripping a paste here,
 * instead of letting `maxlength` cut it first, also keeps every letter of a padded paste (see
 * TrimOnPasteDirective). Validation still rejects whitespace in case a value arrives some other way
 * (autofill, programmatic).
 */
@Directive({
  selector: 'input[appNoWhitespace]',
})
export class NoWhitespaceDirective {
  constructor(private readonly elementRef: ElementRef<HTMLInputElement>) {}

  @HostListener('beforeinput', ['$event'])
  onBeforeInput(event: InputEvent): void {
    // Pastes go through onPaste; this covers typing, including multi-character input (IME, dictation).
    if (event.inputType === 'insertFromPaste' || !event.data || !HAS_WHITESPACE.test(event.data)) return;
    event.preventDefault();
    this.insert(event.data);
  }

  @HostListener('paste', ['$event'])
  onPaste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text');
    if (text === undefined) return;

    event.preventDefault();
    this.insert(text);
  }

  private insert(text: string): void {
    const input = this.elementRef.nativeElement;
    const end = input.value.length;
    input.setRangeText(text.replace(ALL_WHITESPACE, ''), input.selectionStart ?? end, input.selectionEnd ?? end, 'end');
    // ngModel listens for "input"; setRangeText() doesn't fire it on its own.
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
