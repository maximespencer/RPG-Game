import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { emptyChatState } from '@app/interfaces/chat/chat-state';
import { ElectronChatBridgeService } from './electron-chat-bridge.service';

describe('ElectronChatBridgeService', () => {
    let service: ElectronChatBridgeService;

    beforeEach(() => {
        delete window.chatWindowAPI;
        service = TestBed.inject(ElectronChatBridgeService);
    });
    afterEach(() => delete window.chatWindowAPI);

    it('is a safe, disabled bridge in the browser', async () => {
        expect(service.canDetach).toBeFalse();
        expect(await service.detach()).toBeFalse();
        expect(() => {
            service.attach();
            service.publish({ state: emptyChatState(), preferences: { language: LanguageEnum.French, theme: ThemeEnum.Dark } });
            service.ready();
        }).not.toThrow();
        expect(service.onMode(jasmine.createSpy())).toBeUndefined();
    });

    it('enters Angular for incoming IPC and returns the listener cleanup', () => {
        let callback: (value: boolean) => void = () => undefined;
        const cleanup = jasmine.createSpy('cleanup');
        window.chatWindowAPI = {
            role: 'main',
            detach: jasmine.createSpy().and.resolveTo(true),
            attach: jasmine.createSpy(),
            publish: jasmine.createSpy(),
            onCommand: jasmine.createSpy(),
            onMode: (listener) => {
                callback = listener;
                return cleanup;
            },
        };
        let insideAngular = false;
        const dispose = service.onMode(() => {
            insideAngular = NgZone.isInAngularZone();
        });
        callback(true);
        expect(insideAngular).toBeTrue();
        dispose?.();
        expect(cleanup).toHaveBeenCalledTimes(1);
    });
});
