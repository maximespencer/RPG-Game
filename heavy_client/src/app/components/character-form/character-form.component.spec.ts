import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { CharacterFormMessages } from '@app/enums/character-form.messages.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { CharacterFormSocketService } from '@app/services/character-form-socket/character-form-socket.service';
import { CharacterFormService } from '@app/services/character-form/character-form.service';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { Avatar } from '@common/interfaces/avatar.interface';
import { Character } from '@common/interfaces/character.interface';
import { Game } from '@common/interfaces/game.interface';
import { MOCK_CHARACTERS } from '@common/test-utils/mock-characters.const.test-utils';
import { of, throwError } from 'rxjs';
import { CharacterFormComponent } from './character-form.component';

describe('CharacterFormComponent', () => {
  let component: CharacterFormComponent;
  let fixture: ComponentFixture<CharacterFormComponent>;
  let routerSpy: jasmine.SpyObj<Router>;
  let formServiceSpy: jasmine.SpyObj<CharacterFormService>;
  let socketSpy: jasmine.SpyObj<CharacterFormSocketService>;

  const nMaxPlayersInRoute = 4;

  beforeEach(async () => {
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);
    formServiceSpy = jasmine.createSpyObj('CharacterFormService', [
      'loadCharacter',
      'generateRandomCharacter',
      'validateCharacterName',
      'submitCharacter',
      'deleteCharacter',
      'updateAvatars',
      'handleGameLocked',
      'setUpAvatars'
    ]);
    socketSpy = jasmine.createSpyObj('CharacterFormSocketService', [
      'initialize',
      'onAllEvents',
      'emitAvatars'
    ]);

    const routeStub = {
      snapshot: {
        paramMap: convertToParamMap({
          [SessionStorageKeys.GameId]: 'game123',
          roomId: 'room456',
          maxPlayers: nMaxPlayersInRoute,
        }),
      },
    };

    await TestBed.configureTestingModule({
      imports: [CharacterFormComponent],
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: ActivatedRoute, useValue: routeStub },
        { provide: CharacterFormService, useValue: formServiceSpy },
        { provide: CharacterFormSocketService, useValue: socketSpy },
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
    expect(formServiceSpy.loadCharacter).toHaveBeenCalledWith('game123', component.character);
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

  it('should validate name when characterName is defined', () => {
    component.character.characterName = 'Hero';
    formServiceSpy.validateCharacterName.and.returnValue(CharacterFormMessages.NameInvalidChars);
    component.validateName();
    expect(formServiceSpy.validateCharacterName).toHaveBeenCalledWith('Hero');
    expect(component.nameError).toBe(CharacterFormMessages.NameInvalidChars);
  });

  it('should not validate name when characterName is null', () => {
    component.character.characterName = null;
    formServiceSpy.validateCharacterName.calls.reset();
    component.validateName();
    expect(formServiceSpy.validateCharacterName).not.toHaveBeenCalled();
  });

  it('should not submit character when submitClickCount is higher than 0', () => {
    component['submitClickCount'] = 1;
    const mockGame = { roomId: 'newRoom' } as Game;

    formServiceSpy.submitCharacter.and.returnValue(of(mockGame));
    // any is used to bypass protected attribute for testing purpose
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const avatarSpy = spyOn<any>(component, 'isAvatarTaken').and.returnValue(true);

    component.submit();
    expect(component.successMessage).toBeNull();
    expect(avatarSpy).not.toHaveBeenCalled();
    expect(formServiceSpy.submitCharacter).not.toHaveBeenCalled();
  });

  it('should set successMessage on submit success', () => {
    component.isLocked = false;
    const mockGame = { roomId: 'newRoom' } as Game;
    formServiceSpy.submitCharacter.and.returnValue(of(mockGame));

    component.submit();

    expect(formServiceSpy.submitCharacter).toHaveBeenCalled();
    expect(component.successMessage).toBe(CharacterFormMessages.SavingSucess);
    expect(component['roomId']).toBe('newRoom');
  });

  it('should set errorMessage on submit error', () => {
    formServiceSpy.submitCharacter.and.returnValue(throwError(() => ({ message: 'Error' })));

    component.submit();

    expect(component.errorMessage).toBe('Error');
  });

  it('should do nothing when submit is called while locked', () => {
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
    expect(formServiceSpy.deleteCharacter).toHaveBeenCalledWith(component.character, component['mapId']);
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

      expect(routerSpy.navigate).toHaveBeenCalledOnceWith(['/join']);
      expect(fixture.nativeElement.querySelector('app-destructive-dialog')).toBeNull();
    });

    it('should go back to the map list from Retour when creating', () => {
      component['isJoinMode'] = false;
      fixture.detectChanges();
      routerSpy.navigate.calls.reset();

      (fixture.nativeElement.querySelector('.return-button') as HTMLElement).click();

      expect(routerSpy.navigate).toHaveBeenCalledOnceWith(['/creation']);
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

  it('should not validate name when characterName is undefined', () => {
    component.character.characterName = undefined as unknown as string;
    component.validateName();
    expect(formServiceSpy.validateCharacterName).not.toHaveBeenCalled();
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
      socketSpy.onAllEvents.and.callFake((onAvatars, onLock, onOrganizerLeft) => {
        onAvatars(mockAvatars);
        onLock('msg1');
        onOrganizerLeft('msg2');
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

      const mockAvatars: Avatar[] = Object.values(AvatarEnum).map(a => ({ avatar: a, isTaken: false }));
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
      expect(component.mapDeletedMessage).toBe('La carte que vous aviez choisie a été supprimée.');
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

  describe('isAvatarTaken', () => {
    it('should return true, set error message, and clear selected avatar when avatar is taken', () => {
      const character: Character = structuredClone(MOCK_CHARACTERS.character1);
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      character.avatarSelected!.isTaken = true;

      component.character = structuredClone(character);

      const result = component['isAvatarTaken'](character);

      expect(result).toBeTrue();
      expect(component.errorMessage).toBe('Cet avatar est déjà choisi');
      expect(component.character.avatarSelected).toBeNull();
    });

    it('should return false and keep avatar when avatar is not taken', () => {
      const character: Character = structuredClone(MOCK_CHARACTERS.character2);
      component.character = structuredClone(character);

      const result = component['isAvatarTaken'](character);

      expect(result).toBeFalse();
      expect(component.errorMessage).toBeNull();
      expect(component.character.avatarSelected).toEqual(character.avatarSelected);
    });

    it('should return false when character has no selected avatar', () => {
      const character: Character = structuredClone(MOCK_CHARACTERS.character3);
      character.avatarSelected = null;

      component.character = structuredClone(character);

      const result = component['isAvatarTaken'](character);

      expect(result).toBeFalse();
      expect(component.errorMessage).toBeNull();
      expect(component.character.avatarSelected).toBeNull();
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


});
