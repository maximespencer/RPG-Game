import { FocusTrap, FocusTrapFactory } from '@angular/cdk/a11y';
import { AfterViewInit, Directive, ElementRef, EventEmitter, HostListener, OnDestroy, Output } from '@angular/core';

/**
 * Makes a hand-rolled overlay behave as a blocking modal: focus moves into it when it opens, Tab and
 * Shift+Tab stay inside it, and focus returns to whatever opened it when it closes.
 *
 * Without this, focus stayed on the element behind the overlay, so Enter re-activated it (re-submitting
 * the login form under its own error modal, or clicking "Retour" under the avatar picker).
 *
 * Put it on the dialog box itself, not on the backdrop, so backdrop clicks still reach the backdrop.
 */
@Directive({
  selector: '[appModal]',
  host: {
    'role': 'dialog',
    // eslint-disable-next-line @typescript-eslint/naming-convention -- HTML attribute name
    'aria-modal': 'true',
    // Lets the box itself take focus when it has nothing focusable (e.g. an auto-closing alert).
    'tabindex': '-1',
  },
})
export class ModalDirective implements AfterViewInit, OnDestroy {
  @Output() readonly modalEscape = new EventEmitter<void>();

  private readonly focusTrap: FocusTrap;
  private readonly previouslyFocused: HTMLElement | null;

  constructor(
    private readonly elementRef: ElementRef<HTMLElement>,
    focusTrapFactory: FocusTrapFactory,
  ) {
    this.previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Anchors deferred: the host may not be in the DOM yet, and the trap needs a parent to put them in.
    this.focusTrap = focusTrapFactory.create(this.elementRef.nativeElement, true);
  }

  ngAfterViewInit(): void {
    this.focusTrap.attachAnchors();
    if (!this.focusTrap.focusInitialElement()) this.elementRef.nativeElement.focus();
  }

  @HostListener('keydown.escape', ['$event'])
  onEscape(event: Event): void {
    event.stopPropagation();
    this.modalEscape.emit();
  }

  ngOnDestroy(): void {
    this.focusTrap.destroy();
    // Only give focus back if the opener is still on the page; a modal that navigated away has nothing to return to.
    if (this.previouslyFocused?.isConnected) this.previouslyFocused.focus();
  }
}
