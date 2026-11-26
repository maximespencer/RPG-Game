/* eslint-disable max-lines */
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, NavigationStart, Router, convertToParamMap } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { CharacterFormMessages } from '@app/enums/character-form.messages.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { CharacterFormSocketService } from '@app/services/character-form-socket/character-form-socket.service';
import { CharacterFormService } from '@app/services/character-form/character-form.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { Avatar } from '@common/interfaces/avatar.interface';
import { Character } from '@common/interfaces/character.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { CharacterFormComponent } from './character-form.component';
import { provideTranslateService } from '@ngx-translate/core';

describe('CharacterFormComponent', () => {
    let mockWalletStore: { canUseAvatar: jasmine.Spy; balance: jasmine.Spy };
    let component: CharacterFormComponent;
    let fixture: ComponentFixture<CharacterFormComponent>;
    let routerSpy: jasmine.SpyObj<Router>;
    let routerEvents: Subject<unknown>;
    let formServiceSpy: jasmine.SpyObj<CharacterFormService>;
    let socketSpy: jasmine.SpyObj<CharacterFormSocketService>;
    let coordinatorSpy: jasmine.SpyObj<GameCoordinatorService>;

    const nMaxPlayersInRoute = 4;

    const completeCharacter = (): Character => ({
        characterName: 'Hero',
        avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: false },
        bonusPlus2: AttributeEnum.Life,
        diceBonus: AttributeEnum.Attack,
    });

    beforeEach(async () => {
        mockWalletStore = {
            canUseAvatar: jasmine.createSpy('canUseAvatar').and.returnValue(true),
            balance: jasmine.createSpy('balance').and.returnValue(100),
        };
        routerEvents = new Subject<unknown>();
        routerSpy = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl'], { events: routerEvents });
        formServiceSpy = jasmine.createSpyObj('CharacterFormService', [
            'takeDraft',
            'saveDraft',
            'generateRandomCharacter',
            'submitCharacter',
            'deleteCharacter',
            'updateAvatars',
            'handleGameLocked',
            'setUpAvatars',
            'setGameAccess',
            'setEntryFee',
        ]);
        socketSpy = jasmine.createSpyObj('CharacterFormSocketService', ['initialize', 'onAllEvents', 'emitAvatars', 'onDropInAccepted', 'onError']);
        coordinatorSpy = jasmine.createSpyObj('GameCoordinatorService', ['enterGameInProgress']);

        const routeStub = {
            snapshot: {
                paramMap: convertToParamMap({
                    [SessionStorageKeys.GameId]: 'game123',
                    roomId: 'room456',
                    maxPlayers: nMaxPlayersInRoute,
                }),
                queryParamMap: convertToParamMap({}),
            },
        };

        await TestBed.configureTestingModule({
            imports: [CharacterFormComponent],
            providers: [
                { provide: WalletStoreService, useValue: mockWalletStore },
                provideTranslateService(),
                { provide: Router, useValue: routerSpy },
                { provide: ActivatedRoute, useValue: routeStub },
                { provide: CharacterFormService, useValue: formServiceSpy },
                { provide: CharacterFormSocketService, useValue: socketSpy },
                { provide: GameCoordinatorService, useValue: coordinatorSpy },
                { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject(null) } },
                { provide: SupabaseService, useValue: jasmine.createSpyObj('SupabaseService', ['signOut']) },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(CharacterFormComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize route and sockets on ngOnInit', () => {
        const initRouteSpy = spyOn(component as never, 'initializeRoute').and.callThrough();
        const initSocketsSpy = spyOn(component as never, 'initializeSockets').and.callThrough();

        component.ngOnInit();

        expect(initRouteSpy).toHaveBeenCalled();
        expect(initSocketsSpy).toHaveBeenCalled();
        expect(formServiceSpy.takeDraft).toHaveBeenCalledWith('room456');
    });

    describe('draft kept while the account page is open', () => {
        it('should restore the form left for the account page', () => {
            const draftEntryFee = 25;
            formServiceSpy.takeDraft.and.returnValue({
                character: { characterName: null, bonusPlus2: AttributeEnum.Life, diceBonus: AttributeEnum.Attack, avatarSelected: null },
                entryFee: draftEntryFee,
            });

            component.ngOnInit();

            expect(component.character.bonusPlus2).toBe(AttributeEnum.Life);
            expect(component.character.diceBonus).toBe(AttributeEnum.Attack);
            expect(component.entryFee).toBe(draftEntryFee);
        });

        it('should save the form when leaving for the account page only', () => {
            component.ngOnInit();
            component.entryFee = 10;

            routerEvents.next(new NavigationStart(1, '/join'));
            expect(formServiceSpy.saveDraft).not.toHaveBeenCalled();

            routerEvents.next(new NavigationStart(2, '/account'));
            expect(formServiceSpy.saveDraft).toHaveBeenCalledWith('room456', { character: component.character, entryFee: 10 });
        });
    });

    it('should select avatar correctly', () => {
        const avatar = { avatar: AvatarEnum.Avatar1, isTaken: false };
        component.selectAvatar(avatar);
        expect(component.character.avatarSelected).toEqual(avatar);
    });

    it('should call generateRandomCharacter', () => {
        component.avatars = [{ avatar: AvatarEnum.Avatar1, isTaken: false }];
        component.generateRandomCharacter();
        expect(formServiceSpy.generateRandomCharacter).toHaveBeenCalledWith(component.avatars, component.character);
    });

    it('should only offer the exclusive avatars the account bought', () => {
        component.avatars = [
            { avatar: AvatarEnum.Avatar1, isTaken: false },
            { avatar: AvatarEnum.Avatar10, isTaken: false },
        ];
        mockWalletStore.canUseAvatar.and.callFake((avatar: AvatarEnum) => avatar !== AvatarEnum.Avatar10);

        expect(component.selectableAvatars).toEqual([{ avatar: AvatarEnum.Avatar1, isTaken: false }]);
        component.generateRandomCharacter();
        expect(formServiceSpy.generateRandomCharacter).toHaveBeenCalledWith(component.selectableAvatars, component.character);
    });

    it('should not submit character when submitClickCount is higher than 0', () => {
        component['submitClickCount'] = 1;
        const mockGame = { roomId: 'newRoom' } as Game;

        formServiceSpy.submitCharacter.and.returnValue(of(mockGame));

        component.submit();
        expect(component.successMessage).toBeNull();
        expect(formServiceSpy.submitCharacter).not.toHaveBeenCalled();
    });

    it('should not submit while a field is missing', () => {
        component.character = { characterName: 'Hero', avatarSelected: null, bonusPlus2: undefined, diceBonus: undefined };

        component.submit();

        expect(formServiceSpy.submitCharacter).not.toHaveBeenCalled();
        expect(component.errorMessage).toBeNull();
    });

    it('should set successMessage on submit success', () => {
        component.character = completeCharacter();
        component.isLocked = false;
        const mockGame = { roomId: 'newRoom' } as Game;
        formServiceSpy.submitCharacter.and.returnValue(of(mockGame));

        component.submit();

        expect(formServiceSpy.submitCharacter).toHaveBeenCalled();
        expect(component.successMessage).toBe(CharacterFormMessages.SavingSucess);
        expect(component['roomId']).toBe('newRoom');
    });

    it('should set errorMessage on submit error', () => {
        component.character = completeCharacter();
        formServiceSpy.submitCharacter.and.returnValue(throwError(() => ({ message: 'Error' })));

        component.submit();

        expect(component.errorMessage).toBe('Error');
    });

    it('should do nothing when submit is called while locked', () => {
        component.character = completeCharacter();
        component.isLocked = true;
        component.successMessage = 'previous';
        component.submit();
        expect(component.successMessage).toBeNull();
        expect(formServiceSpy.submitCharacter).not.toHaveBeenCalled();
    });

    it('should delete character and reset messages', () => {
        component.errorMessage = 'Error';
        component.successMessage = 'Success';
        component.deleteCharacter();
        expect(component.errorMessage).toBeNull();
        expect(component.successMessage).toBeNull();
        expect(formServiceSpy.deleteCharacter).toHaveBeenCalledWith(component.character, component['draftId']);
    });

    it('should handle success and navigate', () => {
        spyOn(sessionStorage, 'setItem');
        component['roomId'] = 'room123';
        component.successMessage = 'SavingSuccess';
        component['handleSuccess']();
        expect(sessionStorage.setItem).toHaveBeenCalledWith(SessionStorageKeys.FromInitialPage, 'true');
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/wait', 'room123', nMaxPlayersInRoute]);
    });

    it('should go back to maps and clear message', () => {
        component.gameLockedMessage = 'Locked';
        component.goBackToMaps();
        expect(component.gameLockedMessage).toBeNull();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/join']);
    });

    describe('page header', () => {
        it('should not leave the form when the header title is clicked', () => {
            fixture.detectChanges();
            routerSpy.navigate.calls.reset();

            (fixture.nativeElement.querySelector('.page-title') as HTMLElement).click();

            expect(routerSpy.navigate).not.toHaveBeenCalled();
        });

        it('should go back to the join list from Retour, without a placeholder dialog', () => {
            component['isJoinMode'] = true;
            fixture.detectChanges();
            routerSpy.navigate.calls.reset();

            (fixture.nativeElement.querySelector('.return-button') as HTMLElement).click();
            fixture.detectChanges();

            expect(routerSpy.navigateByUrl).toHaveBeenCalledOnceWith('/join');
            expect(fixture.nativeElement.querySelector('app-destructive-dialog')).toBeNull();
        });

        it('should go back to the map list from Retour when creating', () => {
            component['isJoinMode'] = false;
            fixture.detectChanges();
            routerSpy.navigate.calls.reset();

            (fixture.nativeElement.querySelector('.return-button') as HTMLElement).click();

            expect(routerSpy.navigateByUrl).toHaveBeenCalledOnceWith('/creation');
        });
    });

    describe('entry fee', () => {
        beforeEach(() => {
            component['isJoinMode'] = false;
            component.character = completeCharacter();
        });

        it('should accept a price from 0 up to the organizer balance', () => {
            component.entryFee = 0;
            expect(component.missingField).toBeNull();
            component.entryFee = 100;
            expect(component.missingField).toBeNull();
        });

        it('should refuse a price above the organizer balance', () => {
            component.entryFee = 101;
            expect(component.missingField).toBe(CharacterFormMessages.EntryFeeTooHigh);
        });

        it('should refuse a negative or fractional price', () => {
            component.entryFee = -1;
            expect(component.missingField).toBe(CharacterFormMessages.EntryFeeInvalid);
            component.entryFee = 2.5;
            expect(component.missingField).toBe(CharacterFormMessages.EntryFeeInvalid);
        });

        it('should not ask a joining player for a price', () => {
            component['isJoinMode'] = true;
            component.entryFee = 9999;
            expect(component.missingField).toBeNull();
        });

        it('should send the price with the new game', () => {
            formServiceSpy.submitCharacter.and.returnValue(of(null));
            component.entryFee = 40;

            component.submit();

            expect(formServiceSpy.setEntryFee).toHaveBeenCalledWith(40);
        });
    });

    it('should retry', () => {
        component.gameLockedMessage = 'Locked';
        component.retry();
        expect(component.gameLockedMessage).toBeNull();
    });

    it('should emit player quit on handleDeconnexion when playerName or roomId exists', () => {
        const waitingRoomSpy = jasmine.createSpyObj('WaitingRoomSocketService', ['emitPlayerQuit']);
        (component as unknown as { waitingRoomService: typeof waitingRoomSpy }).waitingRoomService = waitingRoomSpy;
        sessionStorage.setItem(SessionStorageKeys.PlayerName, 'John');
        component['roomId'] = 'room1';

        component.handleDeconnexion();

        expect(waitingRoomSpy.emitPlayerQuit).toHaveBeenCalledWith('room1');
        sessionStorage.removeItem(SessionStorageKeys.PlayerName);
    });

    it('should emit player quit on browser back when playerName or roomId exists', () => {
        const waitingRoomSpy = jasmine.createSpyObj('WaitingRoomSocketService', ['emitPlayerQuit']);
        (component as unknown as { waitingRoomService: typeof waitingRoomSpy }).waitingRoomService = waitingRoomSpy;
        sessionStorage.setItem(SessionStorageKeys.PlayerName, 'Alice');
        component['roomId'] = 'room123';

        component.handleBrowserBack();

        expect(waitingRoomSpy.emitPlayerQuit).toHaveBeenCalledWith('room123');
        sessionStorage.removeItem(SessionStorageKeys.PlayerName);
    });

    it('should correctly initialize route variables', () => {
        component['initializeRoute']();
        expect(component['mapId']).toBe('game123');
        expect(component['roomId']).toBe('room456');
        expect(component['isJoinMode']).toBeTrue();
    });

    it('should replace previous avatar when selecting new one', () => {
        const avatar1 = { avatar: AvatarEnum.Avatar1, isTaken: false };
        const avatar2 = { avatar: AvatarEnum.Avatar2, isTaken: false };
        component.character.avatarSelected = avatar1;
        component.selectAvatar(avatar2);
        expect(component.character.avatarSelected).toEqual(avatar2);
    });

    describe('initializeSockets', () => {
        it('should initialize sockets properly and call setUpAvatars', () => {
            component['isJoinMode'] = true;
            component['roomId'] = 'room1';
            const mockAvatars: Avatar[] = [{ avatar: AvatarEnum.Avatar1, isTaken: false }];

            formServiceSpy.setUpAvatars.and.returnValue(mockAvatars);
            formServiceSpy.updateAvatars.and.returnValue(mockAvatars);
            socketSpy.onAllEvents.and.callFake((_destroyRef, { onAvatars, onGameLocked, onOrganizerQuit }) => {
                onAvatars(mockAvatars);
                onGameLocked('msg1');
                onOrganizerQuit('msg2');
            });

            (component as unknown as { initializeSockets: () => void }).initializeSockets();

            expect(socketSpy.initialize).toHaveBeenCalledWith('room1');
            expect(formServiceSpy.setUpAvatars).toHaveBeenCalledWith(true, 'room1');
            expect(component.avatars).toEqual(mockAvatars);
            expect(formServiceSpy.updateAvatars).toHaveBeenCalled();
            expect(formServiceSpy.handleGameLocked).toHaveBeenCalledTimes(2);
        });

        it('should initialize sockets in create mode (no roomId)', () => {
            component['isJoinMode'] = false;
            component['roomId'] = null;

            const mockAvatars: Avatar[] = Object.values(AvatarEnum).map((a) => ({ avatar: a, isTaken: false }));
            formServiceSpy.setUpAvatars.and.returnValue(mockAvatars);

            (component as unknown as { initializeSockets: () => void }).initializeSockets();

            expect(socketSpy.initialize).toHaveBeenCalledWith(null);
            expect(formServiceSpy.setUpAvatars).toHaveBeenCalledWith(false, null);
            expect(component.avatars.length).toBe(mockAvatars.length);
        });
    });

    describe('handleMapDeleted', () => {
        it('should lock and set message when mapId matches deletedMapId', () => {
            component['mapId'] = 'map1';
            component['handleMapDeleted']('map1');
            expect(component.isLocked).toBeTrue();
            expect(component.mapDeletedMessage).toBe(AlertMessage.MapDeleted);
            expect(component.successMessage).toBeNull();
        });

        it('should not change state when mapId does not match deletedMapId', () => {
            component['mapId'] = 'map1';
            component['isLocked'] = false;
            component['mapDeletedMessage'] = null;
            component['handleMapDeleted']('other');
            expect(component.isLocked).toBeFalse();
            expect(component.mapDeletedMessage).toBeNull();
        });
    });

    describe('handleGameUnlocked', () => {
        it('should set isLocked to false', () => {
            component['isLocked'] = true;

            component['handleGameUnlocked']();

            expect(component['isLocked']).toBeFalse();
        });
    });

    describe('missingField', () => {
        it('should be null for a complete character', () => {
            component.character = completeCharacter();
            expect(component.missingField).toBeNull();
        });

        it('should never ask for a name: the account username is used (3.5.1.9)', () => {
            component.character = { ...completeCharacter(), characterName: null };
            expect(component.missingField).toBeNull();
        });

        it('should ask for the attributes, then the avatar', () => {
            component.character = { ...completeCharacter(), diceBonus: undefined, avatarSelected: null };
            expect(component.missingField).toBe(CharacterFormMessages.AttributesRequired);
            component.character.diceBonus = AttributeEnum.Attack;
            expect(component.missingField).toBe(CharacterFormMessages.AvatarRequired);
        });

        it('should report an avatar taken in the meantime', () => {
            component.character = { ...completeCharacter(), avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: true } };
            expect(component.missingField).toBe(CharacterFormMessages.AvatarTaken);
        });

        it('should disable Enregistrer and show the line while something is missing', () => {
            component.character = { ...completeCharacter(), avatarSelected: null };
            fixture.detectChanges();
            const button: HTMLButtonElement = fixture.nativeElement.querySelector('.submit-button');
            expect(button.disabled).toBeTrue();
            expect(fixture.nativeElement.querySelector('.submit-error').textContent).toContain(CharacterFormMessages.AvatarRequired);

            component.character = completeCharacter();
            fixture.detectChanges();
            expect(button.disabled).toBeFalse();
            expect(fixture.nativeElement.querySelector('.submit-error')).toBeNull();
        });
    });

    describe('gameLockedButtons', () => {
        it('should offer retry and quit when the game is locked', () => {
            component.isOrganizerLeft = false;

            expect(component.gameLockedButtons.map((b) => b.action)).toEqual(['retry', 'quit']);
        });

        it('should only offer quit when the organizer left', () => {
            component.isOrganizerLeft = true;

            expect(component.gameLockedButtons).toEqual([{ label: 'character.quit', action: 'quit' }]);
        });
    });

    describe('handleGameLockedAction', () => {
        it('should call retry() when action is retry', () => {
            const retrySpy = spyOn(component, 'retry');
            const backSpy = spyOn(component, 'goBackToMaps');

            component['handleGameLockedAction']('retry');

            expect(retrySpy).toHaveBeenCalled();
            expect(backSpy).not.toHaveBeenCalled();
        });

        it('should call goBackToMaps() when action is quit', () => {
            const retrySpy = spyOn(component, 'retry');
            const backSpy = spyOn(component, 'goBackToMaps');

            component['handleGameLockedAction']('quit');

            expect(backSpy).toHaveBeenCalled();
            expect(retrySpy).not.toHaveBeenCalled();
        });

        it('should do nothing for unknown action', () => {
            const retrySpy = spyOn(component, 'retry');
            const backSpy = spyOn(component, 'goBackToMaps');

            component['handleGameLockedAction']('unknown');

            expect(retrySpy).not.toHaveBeenCalled();
            expect(backSpy).not.toHaveBeenCalled();
        });
    });

    describe('drop-in', () => {
        const seated = { playerId: 'old-id', character: { characterName: 'Hero-2' } } as Player;
        const game = { roomId: 'room456', mapId: 'map9' } as Game;

        beforeEach(() => {
            component['isDropIn'] = true;
            routerSpy.navigate.calls.reset();
        });

        it('should send the drop-in flag with the character', () => {
            formServiceSpy.submitCharacter.and.returnValue(of(null));
            component.character = completeCharacter();

            component.submit();

            expect(formServiceSpy.submitCharacter).toHaveBeenCalledWith(component.character, true, 'room456', 'game123', true);
        });

        it('should wait for the server instead of going to the waiting room', () => {
            component.successMessage = CharacterFormMessages.SavingSucess;
            component['handleSuccess']();
            expect(routerSpy.navigate).not.toHaveBeenCalled();
        });

        it('should start the game with the player the server seated', () => {
            const accepted = { game, player: seated, isTurnStarting: false };
            component['handleDropInAccepted'](accepted);

            expect(coordinatorSpy.enterGameInProgress).toHaveBeenCalledWith(accepted);
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/game', 'room456', 'map9']);
        });

        it('should show a refusal and allow sending again', () => {
            component['submitClickCount'] = 1;
            component.successMessage = 'saving';

            component['handleDropInRefused']('Avatar pris');

            expect(component.errorMessage).toBe('Avatar pris');
            expect(component.successMessage).toBeNull();
            expect(component['submitClickCount']).toBe(0);
        });

        it('should allow sending again after a full game is retried', () => {
            component['submitClickCount'] = 1;
            component.retry();
            expect(component['submitClickCount']).toBe(0);
        });
    });
});
