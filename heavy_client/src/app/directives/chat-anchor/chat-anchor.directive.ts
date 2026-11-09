import { AfterViewInit, Directive, ElementRef, HostListener, NgZone, OnDestroy } from '@angular/core';
import { ChatAnchorService } from '@app/services/chat-anchor/chat-anchor.service';

/**
 * Marks the element the chat drawer opens over (on the game page: the space under the player list).
 * Its box is followed as it changes size, so the chat keeps fitting when players join or leave.
 */
@Directive({ selector: '[appChatAnchor]' })
export class ChatAnchorDirective implements AfterViewInit, OnDestroy {
    private observer: ResizeObserver | null = null;

    constructor(
        private readonly element: ElementRef<HTMLElement>,
        private readonly chatAnchor: ChatAnchorService,
        private readonly zone: NgZone,
    ) {}

    ngAfterViewInit(): void {
        this.observer = new ResizeObserver(() => this.zone.run(() => this.report()));
        this.observer.observe(this.element.nativeElement);
        this.report();
    }

    ngOnDestroy(): void {
        this.observer?.disconnect();
        this.chatAnchor.clear();
    }

    @HostListener('window:resize')
    protected report(): void {
        const box = this.element.nativeElement.getBoundingClientRect();
        this.chatAnchor.set({
            top: Math.round(box.top),
            right: Math.round(window.innerWidth - box.right),
            width: Math.round(box.width),
            height: Math.round(box.height),
        });
    }
}
