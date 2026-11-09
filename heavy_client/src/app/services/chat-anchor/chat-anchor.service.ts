import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

// Where a page wants the chat drawer to open, in viewport pixels. `right` is the distance from the
// viewport's right edge.
export interface ChatAnchor {
    top: number;
    right: number;
    width: number;
    height: number;
}

/**
 * Lets a page (the game page) give the global chat drawer a spot to open in, instead of the middle of
 * the screen. Null: the drawer opens in its usual place.
 */
@Injectable({ providedIn: 'root' })
export class ChatAnchorService {
    private readonly anchorSubject = new BehaviorSubject<ChatAnchor | null>(null);
    readonly anchor$ = this.anchorSubject.asObservable();

    set(anchor: ChatAnchor): void {
        const current = this.anchorSubject.value;
        const isSame =
            current &&
            current.top === anchor.top &&
            current.right === anchor.right &&
            current.width === anchor.width &&
            current.height === anchor.height;
        if (!isSame) this.anchorSubject.next(anchor);
    }

    clear(): void {
        this.anchorSubject.next(null);
    }
}
