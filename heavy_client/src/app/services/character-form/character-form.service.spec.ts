import { TestBed } from '@angular/core/testing';
import { CharacterFormMessages } from '@app/enums/character-form.messages.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SessionStorageService } from '@app/services/session-storage/session-storage.service';
import { CharacterFormSocketService } from '@app/services/character-form-socket/character-form-socket.service';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { GameAccess } from '@common/enums/game-access.enum';
import { Character } from '@common/interfaces/character.interface';
import { Game } from '@common/interfaces/game.interface';
import { BehaviorSubject, of } from 'rxjs';
import { CharacterFormService } from './character-form.service';
import { provideFrenchTranslations } from 'src/test-utils/french-translations.test-utils';

describe('CharacterFormService', () => {
  let service: CharacterFormService;
  let sessionStorageServiceSpy: jasmine.SpyObj<SessionStorageService>;
  let socketServiceSpy: jasmine.SpyObj<CharacterFormSocketService>;

  beforeEach(() => {
    sessionStorageServiceSpy = jasmine.createSpyObj('SessionStorageService', [
      'getFromStorage',
      'saveToStorage',
      'deleteFromStorage',
      'clearStorage'
    ]);

    socketServiceSpy = jasmine.createSpyObj('CharacterFormSocketService', [
      'emitJoinGame',
      'joinGame',
      'emitDropIn',
      'createGame',
      'emitAvatars'
    ]);

    TestBed.configureTestingModule({
      providers: [provideFrenchTranslations(), 
        { provide: SessionStorageService, useValue: sessionStorageServiceSpy },
        { provide: CharacterFormSocketService, useValue: socketServiceSpy },
        { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject({ username: 'alice' }) } },
        CharacterFormService,
      ],
    });

    service = TestBed.inject(CharacterFormService);
    socketServiceSpy.joinGame.and.returnValue(of({ roomId: 'room1' } as Game));

    spyOn(sessionStorage, 'getItem').and.callFake((key: string) => {
      if (key === 'playerId') return 'existingId';
      return null;
    });
    spyOn(sessionStorage, 'setItem');
  });


  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should generate random character using available avatars', () => {
    const mockCharacter: Character = { characterName: null, avatarSelected: null } as Character;
    const avatars = [{ avatar: AvatarEnum.Avatar1, isTaken: false }];
    spyOn(service as unknown as { getRandom: <T>(arr: T[]) => T }, 'getRandom')
      .and.callFake(<T>(arr: T[]) => arr[0]);
    service.generateRandomCharacter(avatars, mockCharacter);
    expect(mockCharacter.avatarSelected).toEqual(avatars[0]);
    expect(mockCharacter.characterName).toBeNull();
    expect(mockCharacter.bonusPlus2).toBeDefined();
    expect(mockCharacter.diceBonus).toBeDefined();
  });

  it('should use default avatars when availableAvatars is empty', () => {
    const mockCharacter = {} as Character;
    const spyGetRandom = spyOn(
      service as unknown as { getRandom: <T>(arr: T[]) => T },
      'getRandom'
    ).and.callFake(<T>(arr: T[]) => arr[0]);
    service['avatars'][0].isTaken = false;
    service.generateRandomCharacter([], mockCharacter);
    expect(spyGetRandom).toHaveBeenCalled();
  });

  describe('submitCharacter', () => {
    let character: Character;

    beforeEach(() => {
      character = {
        characterName: 'Hero',
        avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: false },
        diceBonus: AttributeEnum.Attack,
        bonusPlus2: AttributeEnum.Life,
      };

    });

   it('should throw error if invalid character', (done) => {
      const invalidCharacter = { characterName: null } as Character;

      service.submitCharacter(invalidCharacter, false, null, null).subscribe({
        next: () => fail('Expected an error, but got success'),
        error: (err) => {
          expect(err).toBeInstanceOf(Error);
          expect(err.message).toBe(CharacterFormMessages.AttributesRequired);
          done();
        },
      });
    });

    it('should play under the account username (3.5.1.9)', () => {
      character.characterName = null;

      service.submitCharacter(character, true, 'room1', 'map1').subscribe();

      const sent = socketServiceSpy.joinGame.calls.mostRecent().args[1];
      expect(sent.character.characterName).toBe('alice');
      expect(sessionStorage.setItem).toHaveBeenCalledWith('playerName', 'alice');
    });


    it('should emitDropIn instead of emitJoinGame for a game in progress', () => {
      service.submitCharacter(character, true, 'room1', 'map1', true).subscribe((result) => {
        expect(result).toBeNull();
      });
      expect(socketServiceSpy.emitDropIn).toHaveBeenCalledWith('room1', jasmine.any(Object));
      expect(socketServiceSpy.joinGame).not.toHaveBeenCalled();
    });

    it('should wait for the server to confirm a join', () => {
      service.submitCharacter(character, true, 'room1', 'map1').subscribe((result) => {
        expect(result?.roomId).toBe('room1');
      });
      expect(socketServiceSpy.joinGame).toHaveBeenCalled();
    });

    it('should create game when not in join mode', () => {
      const gameMock = { roomId: 'r1',players: [
        { 
          socketId: '', 
          character: { characterName: 'Hero' } 
        }
      ] } as Game;
      socketServiceSpy.createGame.and.returnValue(of(gameMock));
      service.setGameAccess(GameAccess.FriendsOnly);
      service.setEntryFee(25);
      service.submitCharacter(character, false, 'r1', 'm1').subscribe((result) => {
        expect(result).toEqual(gameMock);
      });
      expect(socketServiceSpy.createGame).toHaveBeenCalledWith('m1', jasmine.any(Object), GameAccess.FriendsOnly, 25);
    });
  });

  describe('drafts', () => {
    it('should do nothing without an id', () => {
      service.saveDraft(null, { character: {} as Character, entryFee: 0 });
      expect(service.takeDraft(null)).toBeNull();
      expect(sessionStorageServiceSpy.saveToStorage).not.toHaveBeenCalled();
      expect(sessionStorageServiceSpy.getFromStorage).not.toHaveBeenCalled();
    });

    it('should save a draft under its game', () => {
      const draft = { character: { characterName: 'Saved' } as Character, entryFee: 5 };
      service.saveDraft('1', draft);
      expect(sessionStorageServiceSpy.saveToStorage).toHaveBeenCalledWith('savedCharacter_1', draft);
    });

    it('should hand back a draft once, then forget it', () => {
      const draft = { character: { characterName: 'Saved' } as Character, entryFee: 5 };
      sessionStorageServiceSpy.getFromStorage.and.returnValue(draft);
      expect(service.takeDraft('1')).toEqual(draft);
      expect(sessionStorageServiceSpy.deleteFromStorage).toHaveBeenCalledWith('savedCharacter_1');
    });
  });

  describe('validate', () => {
    it('should not ask for a name: the account username is used', () => {
      const result = service.validate({
        characterName: null,
        bonusPlus2: AttributeEnum.Life,
        diceBonus: AttributeEnum.Attack,
        avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: false },
      } as Character);
      expect(result).toBeNull();
    });

    it('should return AttributesRequired if missing bonuses', () => {
      const result = service.validate({
        characterName: 'Hero',
        bonusPlus2: undefined,
        diceBonus: undefined,
      } as Character);
      expect(result).toBe(CharacterFormMessages.AttributesRequired);
    });

    it('should return AvatarRequired if missing avatar', () => {
      const result = service.validate({
        characterName: 'Hero',
        bonusPlus2: AttributeEnum.Life,
        diceBonus: AttributeEnum.Attack,
        avatarSelected: null,
      } as Character);
      expect(result).toBe(CharacterFormMessages.AvatarRequired);
    });

    it('should return null if valid', () => {
      const result = service.validate({
        characterName: 'Hero',
        bonusPlus2: AttributeEnum.Life,
        diceBonus: AttributeEnum.Attack,
        avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: false },
      } as Character);
      expect(result).toBeNull();
    });
  });

  describe('deleteCharacter', () => {
    it('should reset character and delete from storage if id exists', () => {
      const char = {
        characterName: 'Hero',
        bonusPlus2: AttributeEnum.Life,
        diceBonus: AttributeEnum.Attack,
        avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: false },
      } as Character;
      service.deleteCharacter(char, '1');
      expect(char.characterName).toBeNull();
      expect(char.bonusPlus2).toBeUndefined();
      expect(sessionStorageServiceSpy.deleteFromStorage).toHaveBeenCalled();
    });

    it('should not delete from storage if id is null', () => {
      const char = {} as Character;
      service.deleteCharacter(char, null);
      expect(sessionStorageServiceSpy.deleteFromStorage).not.toHaveBeenCalled();
    });
  });

  describe('handleGameLocked', () => {
    it('should update state correctly', () => {
      const state = {
        gameLockedMessage: null,
        isLocked: false,
        isOrganizerLeft: false,
        successMessage: 'ok',
      };
      service.handleGameLocked('locked', true, state);
      expect(state.isLocked).toBeTrue();
      expect(state.gameLockedMessage as string | null).toBe('locked');
      expect(state.isOrganizerLeft).toBeTrue();
      expect(state.successMessage).toBeNull();
    });
  });

  describe('updateAvatars', () => {
    it('should return empty array if no available avatars', () => {
      const result = service.updateAvatars(null as unknown as { avatar: AvatarEnum; isTaken: boolean }[], {} as Character);
      expect(result).toEqual([]);
    });

    it('should update selected avatar if match found', () => {
      const avatars = [{ avatar: AvatarEnum.Avatar1, isTaken: false }];
      const character: Character = { avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: true } } as Character;
      const result = service.updateAvatars(avatars, character);
      expect(result).toBe(avatars);
      expect(character.avatarSelected).toEqual(avatars[0]);
    });

    it('should return avatars unchanged if no match', () => {
      const avatars = [{ avatar: AvatarEnum.Avatar2, isTaken: false }];
      const character: Character = { avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: true } } as Character;
      const result = service.updateAvatars(avatars, character);
      expect(result).toBe(avatars);
      expect(character.avatarSelected).not.toEqual(avatars[0]);
    });
    it('should return avatars unchanged if character has no avatar selected', () => {
      const avatars = [{ avatar: AvatarEnum.Avatar1, isTaken: false }];
      const result = service.updateAvatars(avatars, { avatarSelected: null } as Character);
      expect(result).toBe(avatars);
    });
  });

  describe('createPlayer', () => {
    it('should create player correctly', () => {

      const char = { characterName: 'Hero' } as Character;
      const player = (service as unknown as {
        createPlayer: (character: Character, isOrganizer: boolean) => { character: Character; isOrganizer: boolean };
      }).createPlayer(char, true);
      expect(player.character).toBe(char);
      expect(player.isOrganizer).toBeTrue();
    });
  });

  describe('setUpAvatars', () => {
    it('should emit avatars and return empty array in join mode', () => {
      const result = service.setUpAvatars(true, 'room1');
      expect(socketServiceSpy.emitAvatars).toHaveBeenCalledWith('room1');
      expect(result).toEqual([]);
    });

    it('should return default avatars list in create mode', () => {
      const result = service.setUpAvatars(false, null);
      expect(result.length).toBe(Object.values(AvatarEnum).length);
      expect(result[0]).toEqual(
        jasmine.objectContaining({
          isTaken: false,
        })
      );
      expect(socketServiceSpy.emitAvatars).not.toHaveBeenCalled();
    });
  });

  describe('getRandom', () => {
    it('should always pick first element if Math.random returns 0', () => {
      const arr = ['a', 'b', 'c'];
      spyOn(Math, 'random').and.returnValue(0);
      const result = (service as unknown as { getRandom: <T>(arr: T[]) => T }).getRandom(arr);
      expect(result).toBe('a');
    });
  });

});
