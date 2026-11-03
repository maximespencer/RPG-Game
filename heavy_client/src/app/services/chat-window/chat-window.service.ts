import { Injectable, OnDestroy } from '@angular/core';
import { ChatWindowCommand, ChatWindowSnapshot } from '@app/interfaces/chat/chat-state';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { ChatSessionService } from '@app/services/chat-session/chat-session.service';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { TranslateService } from '@ngx-translate/core';
import { BehaviorSubject, combineLatest, distinctUntilChanged, map, startWith, Subscription } from 'rxjs';
import { ElectronChatBridgeService } from './electron-chat-bridge.service';

// Owns only the presentation mode; the chat session keeps receiving messages in either mode.
@Injectable({ providedIn: 'root' })
export class ChatWindowService implements OnDestroy {
    readonly detached$ = new BehaviorSubject(false);
    readonly error$ = new BehaviorSubject('');
    private readonly subscriptions = new Subscription();
    private acknowledged?: { clientId: string; sequence: number };
    private opening = false;
    private preferences: ChatWindowSnapshot['preferences'] = { language: LanguageEnum.French, theme: ThemeEnum.Dark };

    constructor(
        private readonly session: ChatSessionService,
        private readonly bridge: ElectronChatBridgeService,
        auth: AuthStateService,
        translate: TranslateService,
    ) {
        this.subscriptions.add(
            bridge.onMode((detached) => {
                this.opening = false;
                this.detached$.next(detached);
            }),
        );
        this.subscriptions.add(bridge.onCommand((command) => this.handleCommand(command)));
        // The owner sends presentation values only; the detached view never instantiates account services.
        const theme$ = auth.currentUser$.pipe(
            map((user) => user?.theme ?? ThemeEnum.Dark),
            distinctUntilChanged(),
        );
        const language$ = translate.onLangChange.pipe(
            map((event) => event.lang),
            startWith(translate.getCurrentLang()),
            distinctUntilChanged(),
        );
        this.subscriptions.add(
            combineLatest([session.state$, theme$, language$]).subscribe(([, theme, language]) => {
                this.preferences = { theme, language: language === LanguageEnum.English ? LanguageEnum.English : LanguageEnum.French };
                this.publishSnapshot();
            }),
        );
    }

    get canDetach(): boolean {
        return this.bridge.canDetach;
    }

    async detach(): Promise<void> {
        if (this.opening || !this.canDetach || !this.session.state$.value.username) return;
        this.opening = true;
        this.error$.next('');
        try {
            if (!(await this.bridge.detach())) throw new Error('Window unavailable');
        } catch {
            this.error$.next('chat.windowError');
        } finally {
            this.opening = false;
        }
    }

    ngOnDestroy(): void {
        this.subscriptions.unsubscribe();
        this.bridge.attach();
    }

    private handleCommand(command: ChatWindowCommand): void {
        if (this.acknowledged?.clientId === command.clientId && command.sequence <= this.acknowledged.sequence) return;
        this.acknowledged = { clientId: command.clientId, sequence: command.sequence };
        if (command.action.type === 'attach') {
            this.bridge.attach();
        } else if (command.action.type === 'manage') {
            const { action, value } = command.action;
            switch (action) {
                case 'list': this.session.listUserChannels(value); break;
                case 'create': this.session.createUserChannel(value); break;
                case 'join': this.session.joinUserChannel(value); break;
                case 'leave': this.session.leaveUserChannel(value); break;
                case 'delete': this.session.deleteUserChannel(value); break;
            }
        } else {
            this.session.dispatch(command.action);
        }
        // A rejected action also needs an acknowledgement, so the view drops stale optimistic edits.
        this.publishSnapshot();
    }

    private publishSnapshot(): void {
        this.bridge.publish({ state: this.session.state$.value, preferences: this.preferences, acknowledged: this.acknowledged });
    }
}
