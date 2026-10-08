import { Injectable, NgZone } from '@angular/core';
import { ChatWindowCommand, ChatWindowSnapshot } from '@app/interfaces/chat/chat-state';

type Unsubscribe = () => void;

interface MainChatApi {
  role: 'main';
  detach(): Promise<boolean>;
  attach(): void;
  publish(snapshot: ChatWindowSnapshot): void;
  onCommand(callback: (command: ChatWindowCommand) => void): Unsubscribe;
  onMode(callback: (detached: boolean) => void): Unsubscribe;
}

interface DetachedChatApi {
  role: 'detached';
  ready(): void;
  command(command: ChatWindowCommand): void;
  onSnapshot(callback: (snapshot: ChatWindowSnapshot) => void): Unsubscribe;
  onBeforeClose(callback: () => void): Unsubscribe;
}

declare global {
  interface Window {
    chatWindowAPI?: MainChatApi | DetachedChatApi;
  }
}

@Injectable({ providedIn: 'root' })
export class ElectronChatBridgeService {
  constructor(private readonly zone: NgZone) {}

  get canDetach(): boolean {
    return window.chatWindowAPI?.role === 'main';
  }

  detach(): Promise<boolean> {
    return window.chatWindowAPI?.role === 'main' ? window.chatWindowAPI.detach() : Promise.resolve(false);
  }

  attach(): void {
    if (window.chatWindowAPI?.role === 'main') window.chatWindowAPI.attach();
  }

  publish(snapshot: ChatWindowSnapshot): void {
    if (window.chatWindowAPI?.role === 'main') window.chatWindowAPI.publish(snapshot);
  }

  onCommand(callback: (command: ChatWindowCommand) => void): Unsubscribe | undefined {
    return window.chatWindowAPI?.role === 'main' ? window.chatWindowAPI.onCommand((command) => this.zone.run(() => callback(command))) : undefined;
  }

  onMode(callback: (detached: boolean) => void): Unsubscribe | undefined {
    return window.chatWindowAPI?.role === 'main' ? window.chatWindowAPI.onMode((detached) => this.zone.run(() => callback(detached))) : undefined;
  }

  ready(): void {
    if (window.chatWindowAPI?.role === 'detached') window.chatWindowAPI.ready();
  }

  command(command: ChatWindowCommand): void {
    if (window.chatWindowAPI?.role === 'detached') window.chatWindowAPI.command(command);
  }

  onSnapshot(callback: (snapshot: ChatWindowSnapshot) => void): Unsubscribe | undefined {
    return window.chatWindowAPI?.role === 'detached' ? window.chatWindowAPI.onSnapshot((value) => this.zone.run(() => callback(value))) : undefined;
  }

  onBeforeClose(callback: () => void): Unsubscribe | undefined {
    return window.chatWindowAPI?.role === 'detached' ? window.chatWindowAPI.onBeforeClose(() => this.zone.run(callback)) : undefined;
  }
}
