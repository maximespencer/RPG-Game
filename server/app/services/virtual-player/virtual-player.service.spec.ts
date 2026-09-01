import { VIRTUAL_PLAYER_CONSTS } from '@app/constants/virtual-player.consts';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { VirtualPlayerService } from './virtual-player.service';
import { AGGRESSIVE_BOT_NAMES, DEFENSIVE_BOT_NAMES } from '@app/utils/bot-names.utils';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { ProfileType } from '@common/enums/profile-type.enum';
import { Avatar } from '@common/interfaces/avatar.interface';
import { Game } from '@common/interfaces/game.interface';
import { mockPlayers } from '@common/mocks/player-mocks';
import { Test, TestingModule } from '@nestjs/testing';

describe('VirtualPlayerService', () => {
    let service: VirtualPlayerService;
    let mockRoomsService: Partial<jest.Mocked<RoomsService>>;

    const MAX_PLAYERS = 4;
    const RANDOM_MARGIN = 0.01;
    const ROOM_ID = 'room1';

    beforeEach(async () => {
        mockRoomsService = {
            findGameByRoomId: jest.fn(),
            updateAvatarStatus: jest.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                VirtualPlayerService,
                { provide: RoomsService, useValue: mockRoomsService },
            ],
        }).compile();

        service = module.get<VirtualPlayerService>(VirtualPlayerService);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    describe('createVirtualPlayer', () => {
        const mockAvatar: Avatar = { avatar: AvatarEnum.Avatar1, isTaken: false };

        it('should return undefined if game not found', () => {
            mockRoomsService.findGameByRoomId?.mockReturnValueOnce(undefined);

            const result = service.createVirtualPlayer(ROOM_ID, ProfileType.Aggressive);

            expect(result).toBeUndefined();
            expect(mockRoomsService.findGameByRoomId).toHaveBeenCalledWith(ROOM_ID);
        });

        it('should return undefined if no available avatars', () => {
            const mockGame: Partial<Game> = {
                availableAvatars: [{ avatar: AvatarEnum.Avatar1, isTaken: true }],
                players: [],
            };
            mockRoomsService.findGameByRoomId?.mockReturnValueOnce(mockGame as Game);

            const result = service.createVirtualPlayer(ROOM_ID, ProfileType.Aggressive);
            expect(result).toBeUndefined();
        });

        it('should create aggressive virtual player with correct attributes', () => {
            const mockGame: Partial<Game> = {
                availableAvatars: [mockAvatar],
                players: [],
                maxPlayers: MAX_PLAYERS,
                isLocked: false,
            };
            mockRoomsService.findGameByRoomId?.mockReturnValueOnce(mockGame as Game);

            const result = service.createVirtualPlayer(ROOM_ID, ProfileType.Aggressive);

            expect(result).toBeDefined();
            expect(result?.isVirtual).toBe(true);
            expect(result?.profile).toBe(ProfileType.Aggressive);
            expect(result?.character.diceBonus).toBe(AttributeEnum.Attack);
            expect(result?.character.avatarSelected).toEqual(mockAvatar);
            expect(AGGRESSIVE_BOT_NAMES).toContain(result?.character.characterName);
            expect(result?.isOrganizer).toBe(false);
            expect(result?.isActive).toBe(true);
            expect(result?.socketId).toBe('');
            expect(result?.nWins).toBe(0);
            expect(mockRoomsService.updateAvatarStatus).toHaveBeenCalledWith(mockGame, mockAvatar.avatar, true);
        });

        it('should create defensive virtual player with correct attributes', () => {
            const mockGame: Partial<Game> = {
                availableAvatars: [mockAvatar],
                players: [],
                maxPlayers: MAX_PLAYERS,
                isLocked: false,
            };
            mockRoomsService.findGameByRoomId?.mockReturnValueOnce(mockGame as Game);

            const result = service.createVirtualPlayer(ROOM_ID, ProfileType.Defensive);

            expect(result).toBeDefined();
            expect(result?.profile).toBe(ProfileType.Defensive);
            expect(result?.character.diceBonus).toBe(AttributeEnum.Defense);
            expect(DEFENSIVE_BOT_NAMES).toContain(result?.character.characterName);
        });

        it('should return Life as bonusPlus2 when Math.random() < RANDOM_TIE_BREAK_PROBABILITY', () => {
            const mockName = 'BotName';
            jest.spyOn(Math, 'random').mockReturnValue(VIRTUAL_PLAYER_CONSTS.randomTieBreakProbability - RANDOM_MARGIN);

            const result = (service)['generateCharacter'](mockName, mockAvatar, ProfileType.Aggressive);

            expect(result.bonusPlus2).toBe(AttributeEnum.Life);
            expect(result.diceBonus).toBe(AttributeEnum.Attack);
        });

        it('should return Speed as bonusPlus2 when Math.random() >= RANDOM_TIE_BREAK_PROBABILITY', () => {
            const mockName = 'BotName';
            jest.spyOn(Math, 'random').mockReturnValue(VIRTUAL_PLAYER_CONSTS.randomTieBreakProbability + RANDOM_MARGIN);

            const result = (service)['generateCharacter'](mockName, mockAvatar, ProfileType.Defensive);

            expect(result.bonusPlus2).toBe(AttributeEnum.Speed);
            expect(result.diceBonus).toBe(AttributeEnum.Defense);
        });

        it('should generate unique playerId with correct format', () => {
            const mockGame: Partial<Game> = {
                availableAvatars: [mockAvatar],
                players: [],
                maxPlayers: MAX_PLAYERS,
                isLocked: false,
            };
            mockRoomsService.findGameByRoomId?.mockReturnValueOnce(mockGame as Game);

            const result = service.createVirtualPlayer(ROOM_ID, ProfileType.Aggressive);

            expect(result?.playerId).toMatch(/^bot-\d+-\d+$/);
        });

        it('should add player to game players array', () => {
            const mockGame: Partial<Game> = {
                availableAvatars: [mockAvatar],
                players: [],
                maxPlayers: MAX_PLAYERS,
                isLocked: false,
            };
            mockRoomsService.findGameByRoomId?.mockReturnValueOnce(mockGame as Game);

            service.createVirtualPlayer(ROOM_ID, ProfileType.Aggressive);

            expect(mockGame.players?.length).toBe(1);
        });

        it('should lock game when max players reached', () => {
            const mockGame: Partial<Game> = {
                availableAvatars: [mockAvatar],
                players: [mockPlayers[0], mockPlayers[1]],
                maxPlayers: MAX_PLAYERS - 1,
                isLocked: false,
            };
            mockRoomsService.findGameByRoomId?.mockReturnValueOnce(mockGame as Game);

            service.createVirtualPlayer(ROOM_ID, ProfileType.Aggressive);

            expect(mockGame.isLocked).toBe(true);
            expect(mockGame.players?.length).toBe(MAX_PLAYERS - 1);
        });

        it('should not lock game when max players not reached', () => {
            const mockGame: Partial<Game> = {
                availableAvatars: [mockAvatar],
                players: [mockPlayers[0]],
                maxPlayers: MAX_PLAYERS,
                isLocked: false,
            };
            mockRoomsService.findGameByRoomId?.mockReturnValueOnce(mockGame as Game);

            service.createVirtualPlayer(ROOM_ID, ProfileType.Aggressive);

            expect(mockGame.isLocked).toBe(false);
            expect(mockGame.players?.length).toBe(2);
        });

        it('should generate unique name not already taken', () => {
            const takenName = AGGRESSIVE_BOT_NAMES[0];
            mockPlayers[0].character.characterName = takenName;
            const mockGame: Partial<Game> = {
                availableAvatars: [mockAvatar],
                players: [mockPlayers[0]],
                maxPlayers: MAX_PLAYERS,
                isLocked: false,
            };
            mockRoomsService.findGameByRoomId?.mockReturnValueOnce(mockGame as Game);

            const result = service.createVirtualPlayer(ROOM_ID, ProfileType.Aggressive);

            expect(result?.character.characterName).not.toBe(takenName);
            expect(AGGRESSIVE_BOT_NAMES).toContain(result?.character.characterName);
        });

        it('should select random available avatar', () => {
            const mockAvatar2: Avatar = { avatar: AvatarEnum.Avatar2, isTaken: false };
            const mockGame: Partial<Game> = {
                availableAvatars: [mockAvatar, mockAvatar2, { avatar: AvatarEnum.Avatar3, isTaken: true }],
                players: [],
                maxPlayers: MAX_PLAYERS,
                isLocked: false,
            };
            mockRoomsService.findGameByRoomId?.mockReturnValueOnce(mockGame as Game);

            const result = service.createVirtualPlayer(ROOM_ID, ProfileType.Aggressive);

            expect([mockAvatar, mockAvatar2]).toContainEqual(result?.character.avatarSelected);
            expect(result?.character.avatarSelected.isTaken).toBe(false);
        });
    });
});
