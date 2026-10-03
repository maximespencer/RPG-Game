import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalDirective } from './modal.directive';

@Component({
  imports: [ModalDirective],
  template: `
    <button id="opener" (click)="open = true">Ouvrir</button>
    <button id="behind" (click)="behindClicks = behindClicks + 1">Derrière</button>
    @if (open) {
      <div appModal (modalEscape)="escapes = escapes + 1; open = false">
        <button id="first">Premier</button>
        <button id="last">Dernier</button>
      </div>
    }
    @if (emptyOpen) {
      <div appModal id="empty"><p>Rien à cliquer</p></div>
    }
  `,
})
class HostComponent {
  open = false;
  emptyOpen = false;
  escapes = 0;
  behindClicks = 0;
}

describe('ModalDirective', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  const el = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => fixture.nativeElement.remove());

  const openModal = () => {
    el('#opener').focus();
    host.open = true;
    fixture.detectChanges();
  };

  it('should mark the element as a modal dialog', () => {
    openModal();
    const dialog = el('[appModal]');
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
  });

  it('should move focus to the first focusable element inside', () => {
    openModal();
    expect(document.activeElement).toBe(el('#first'));
  });

  it('should focus the dialog itself when it has nothing focusable', () => {
    host.emptyOpen = true;
    fixture.detectChanges();
    expect(document.activeElement).toBe(el('#empty'));
  });

  it('should emit modalEscape on Escape', () => {
    openModal();
    el('#first').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(host.escapes).toBe(1);
  });

  it('should give focus back to the opener when it closes', () => {
    openModal();
    host.open = false;
    fixture.detectChanges();
    expect(document.activeElement).toBe(el('#opener'));
  });

  it('should wrap focus with focus-trap anchors around the dialog', () => {
    openModal();
    const dialog = el('[appModal]');
    expect(dialog.previousElementSibling?.classList).toContain('cdk-focus-trap-anchor');
    expect(dialog.nextElementSibling?.classList).toContain('cdk-focus-trap-anchor');
  });
});
