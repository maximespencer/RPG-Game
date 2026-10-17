import { TestBed } from '@angular/core/testing';
import { CHARACTER_NAME_MAX_LENGTH } from '@app/consts/character-consts';
import { CharacterFormMessages } from '@app/enums/character-form.messages.enum';
import { SessionStorageService } from '@app/services/session-storage/session-storage.service';
import { CharacterFormSocketService } from '@app/services/character-form-socket/character-form-socket.service';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { Character } from '@common/interfaces/character.interface';
import { Game } from '@common/interfaces/game.interface';
import { of } from 'rxjs';
import { CharacterFormService } from './character-form.service';

describe('CharacterFormService', () => {
  let service: CharacterFormService;
  let sessionStorageServiceSpy: jasmine.SpyObj<SessionStorageService>;
  let socketServiceSpy: jasmine.SpyObj<CharacterFormSocketService>;

  beforeEach(() => {
    sessionStorageServiceSpy = jasmine.createSpyObj('SessionStorageService', [
      'getFromStorage',
      'deleteFromStorage',
      'clearStorage'
    ]);

    socketServiceSpy = jasmine.createSpyObj('CharacterFormSocketService', [
      'emitJoinGame',
      'emitDropIn',
      'createGame',
      'emitAvatars'
    ]);

    TestBed.configureTestingModule({
      providers: [
        { provide: SessionStorageService, useValue: sessionStorageServiceSpy },
        { provide: CharacterFormSocketService, useValue: socketServiceSpy },
        CharacterFormService,
      ],
    });

    service = TestBed.inject(CharacterFormService);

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
    expect(mockCharacter.characterName).toBeDefined();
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

  describe('validateCharacterName', () => {
    it('should return NameRequired if empty', () => {
      expect(service.validateCharacterName('')).toBe(CharacterFormMessages.NameRequired);
    });

    it('should return NameInvalidKeyword for "null" or "undefined"', () => {
      expect(service.validateCharacterName('null')).toBe(CharacterFormMessages.NameInvalidKeyword);
      expect(service.validateCharacterName('undefined')).toBe(CharacterFormMessages.NameInvalidKeyword);
    });

    it('should return NameTooShort if shorter than min', () => {
      expect(service.validateCharacterName('a')).toBe(CharacterFormMessages.NameTooShort);
    });

    it('should return NameTooLong if longer than max', () => {
      const longName = 'a'.repeat(CHARACTER_NAME_MAX_LENGTH + 1);
      expect(service.validateCharacterName(longName)).toBe(CharacterFormMessages.NameTooLong);
    });

    it('should return NameInvalidChars if contains invalid chars', () => {
      expect(service.validateCharacterName('ab$')).toBe(CharacterFormMessages.NameInvalidChars);
    });

    it('should return NameOnlyNumbers if only digits', () => {
      expect(service.validateCharacterName('12345')).toBe(CharacterFormMessages.NameOnlyNumbers);
    });

    it('should return null if valid', () => {
      expect(service.validateCharacterName('Hero123')).toBeNull();
    });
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
          expect(err.message).toBe(CharacterFormMessages.NameRequired);
          done();
        },
      });
    });

    it('should throw specific error message from validate', (done) => {
      const invalidChar = { characterName: null } as Character;

      service.submitCharacter(invalidChar, false, null, null).subscribe({
        next: () => fail('Expected an error'),
        error: (err) => {
          expect(err.message).toBe(CharacterFormMessages.NameRequired);
          done();
        },
      });
    });


    it('should emitDropIn instead of emitJoinGame for a game in progress', () => {
      service.submitCharacter(character, true, 'room1', 'map1', true).subscribe((result) => {
        expect(result).toBeNull();
      });
      expect(socketServiceSpy.emitDropIn).toHaveBeenCalledWith('room1', jasmine.any(Object));
      expect(socketServiceSpy.emitJoinGame).not.toHaveBeenCalled();
    });

    it('should emitJoinGame in join mode', () => {
      service.submitCharacter(character, true, 'room1', 'map1').subscribe((result) => {
        expect(result).toBeNull();
      });
      expect(socketServiceSpy.emitJoinGame).toHaveBeenCalled();
    });

    it('should create game when not in join mode', () => {
      const gameMock = { roomId: 'r1',players: [
        { 
          socketId: '', 
          character: { characterName: 'Hero' } 
        }
      ] } as Game;
      socketServiceSpy.createGame.and.returnValue(of(gameMock));
      service.submitCharacter(character, false, 'r1', 'm1').subscribe((result) => {
        expect(result).toEqual(gameMock);
      });
      expect(socketServiceSpy.createGame).toHaveBeenCalledWith('m1', jasmine.any(Object));
    });
  });

  describe('loadCharacter', () => {
    it('should do nothing if id is null', () => {
      service.loadCharacter(null, {} as Character);
      expect(sessionStorageServiceSpy.getFromStorage).not.toHaveBeenCalled();
    });

    it('should assign saved character if found', () => {
      const mockChar = { characterName: 'Saved' };
      sessionStorageServiceSpy.getFromStorage.and.returnValue(mockChar);
      const character = {} as Character;
      service.loadCharacter('1', character);
      expect(character.characterName).toBe('Saved');
    });
  });

  describe('validate', () => {
    it('should return NameRequired if missing name', () => {
      const result = service.validate({ characterName: null } as Character);
      expect(result).toBe(CharacterFormMessages.NameRequired);
    });

    it('should refuse an invalid name like the light client does', () => {
      const result = service.validate({
        characterName: 'ab',
        bonusPlus2: AttributeEnum.Life,
        diceBonus: AttributeEnum.Attack,
        avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: false },
      } as Character);
      expect(result).toBe(CharacterFormMessages.NameTooShort);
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
