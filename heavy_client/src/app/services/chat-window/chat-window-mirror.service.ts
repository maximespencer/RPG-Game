import { DOCUMENT } from '@angular/common';
import { Inject, Injectable, OnDestroy } from '@angular/core';
import {
    ChatAction, ChatChannelCommand, ChatState, ChatWindowCommand, ChatWindowSnapshot, applyChatEdit, emptyChatState,
} from '@app/interfaces/chat/chat-state';
import { BehaviorSubject, Subscription } from 'rxjs';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { TranslateService } from '@ngx-translate/core';
import { v4 as uuid } from 'uuid';
import { ElectronChatBridgeService } from './electron-chat-bridge.service';

// A detached view has no auth, router or socket dependency. Only its unacknowledged edits are local.
@Injectable()
export class ChatWindowMirrorService implements OnDestroy {
    readonly state$ = new BehaviorSubject<ChatState>(emptyChatState());
    private readonly subscriptions = new Subscription();
    private readonly clientId = uuid();
    private sequence = 0;
    private pending: ChatWindowCommand[] = [];

    constructor(
        private readonly bridge: ElectronChatBridgeService,
        private readonly translate: TranslateService,
        @Inject(DOCUMENT) private readonly document: Document,
    ) {
        this.subscriptions.add(bridge.onSnapshot((snapshot) => this.receive(snapshot)));
        this.subscriptions.add(bridge.onBeforeClose(() => this.attach()));
        bridge.ready();
    }

    dispatch(action: ChatAction): void {
        this.state$.next(applyChatEdit(this.state$.value, action));
        this.send(action);
    }

    manageChannel(command: ChatChannelCommand): void {
        this.send({ type: 'manage', ...command });
    }

    attach(): void {
        this.send({ type: 'attach' });
    }

    ngOnDestroy(): void {
        this.subscriptions.unsubscribe();
        this.pending = [];
    }

    private send(action: ChatWindowCommand['action']): void {
        const command = { clientId: this.clientId, sequence: ++this.sequence, action };
        this.pending.push(command);
        this.bridge.command(command);
    }

    private receive(snapshot: ChatWindowSnapshot): void {
        const { language, theme } = snapshot.preferences;
        if (language === LanguageEnum.French || language === LanguageEnum.English) {
            if (this.translate.getCurrentLang() !== language) this.translate.use(language);
        }
        if (theme === ThemeEnum.Dark || theme === ThemeEnum.Light) this.document.documentElement.setAttribute('data-theme', theme);
        if (snapshot.acknowledged?.clientId === this.clientId) {
            const sequence = snapshot.acknowledged.sequence;
            this.pending = this.pending.filter((command) => command.sequence > sequence);
        }
        let state = snapshot.state;
        for (const command of this.pending) {
            if (command.action.type !== 'attach' && command.action.type !== 'manage') state = applyChatEdit(state, command.action);
        }
        this.state$.next(state);
    }
}
