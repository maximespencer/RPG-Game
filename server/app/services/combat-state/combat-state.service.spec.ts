/* eslint-disable max-lines */
import { CombatStateService } from '@app/services/combat-state/combat-state.service';
import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { makeGameBoard } from '@app/test-utils/make-board.function.test-utils';
import { BONUS_VALUE, DEFAULT_VALUE, MAX_WINS } from '@common/constants/combat.consts';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { mockPlayers } from '@common/mocks/player-mocks';
import { Test, TestingModule } from '@nestjs/testing';

describe('CombatStateService', () => {
    let service: CombatStateService;
    let mockGameService: jest.Mocked<Partial<GameService>>;
    let mockRoomsService: jest.Mocked<Partial<RoomsService>>;

    const mockPlayer1 = { ...mockPlayers[0] };
    const mockPlayer2 = { ...mockPlayers[2] };

    const TEST_LIFE_POINTS = 5;
    const ZERO_LIFE_POINTS = 0;
    const NEGATIVE_LIFE_POINTS = -5;

    const mockCombatPlayer1 = (lifePoints?: number, wins?: number): CombatPlayer => ({
        player: { ...mockPlayer1, nLifePoints: lifePoints, nWins: wins, isActive: true },
        isOnIce: false,
        choice: undefined,
    });

    const mockCombatPlayer2 = (lifePoints?: number, wins?: number): CombatPlayer => ({
        player: { ...mockPlayer2, nLifePoints: lifePoints, nWins: wins, isActive: true },
        isOnIce: false,
        choice: undefined,
    });

    const makeMockCombat = (attacker: CombatPlayer, defender: CombatPlayer): Combat => ({
        roomId: 'room1',
        combatRoomId: 'combatRoom1',
        attacker,
        defender,
        isFinished: false,
        winner: null,
    });

    const mockBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

    beforeEach(async () => {
        mockGameService = {
            findTileFromPosition: jest.fn(),
            findNearestFreeTile: jest.fn(),
            dropFlag: jest.fn()
        };

        mockRoomsService = {
            findGameByRoomId: jest.fn(),
            findPlayer: jest.fn(),
        };

        mockRoomsService.findPlayer.mockImplementation((game, name) =>
            game.players?.find(player => player.character.characterName === name)
        );

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                CombatStateService,
                { provide: GameService, useValue: mockGameService },
                { provide: RoomsService, useValue: mockRoomsService },
            ],
        }).compile();

        service = module.get<CombatStateService>(CombatStateService);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it('checkGameWinner returns attacker when attacker reaches MAX_WINS', () => {
        const attacker = mockCombatPlayer1(TEST_LIFE_POINTS, MAX_WINS);
        const defender = mockCombatPlayer2(TEST_LIFE_POINTS, 0);
        const combat = makeMockCombat(attacker, defender);

        const result = service.checkGameWinner(combat);

        expect(result).toBe(attacker.player.character.characterName);
    });

    it('checkGameWinner returns defender when defender reaches MAX_WINS', () => {
        const attacker = mockCombatPlayer1(TEST_LIFE_POINTS, 0);
        const defender = mockCombatPlayer2(TEST_LIFE_POINTS, MAX_WINS);
        const combat = makeMockCombat(attacker, defender);

        const result = service.checkGameWinner(combat);

        expect(result).toBe(defender.player.character.characterName);
    });

    it('checkGameWinner returns null when no one reached MAX_WINS', () => {
        const attacker = mockCombatPlayer1(TEST_LIFE_POINTS, 1);
        const defender = mockCombatPlayer2(TEST_LIFE_POINTS, 2);
        const combat = makeMockCombat(attacker, defender);

        const result = service.checkGameWinner(combat);

        expect(result).toBeNull();
    });

    it('restoreLifePointsAfterCombat restores life points when <= 0', () => {
        const attacker = mockCombatPlayer1(ZERO_LIFE_POINTS, 0);
        const defender = mockCombatPlayer2(NEGATIVE_LIFE_POINTS, 0);
        const combat = makeMockCombat(attacker, defender);

        service.restoreLifePointsAfterCombat(combat);

        expect(attacker.player.nLifePoints).toBe(BONUS_VALUE);
        expect(defender.player.nLifePoints).toBe(DEFAULT_VALUE);
    });

    it('restoreLifePointsAfterCombat does nothing when life > 0', () => {
        const attacker = mockCombatPlayer1(TEST_LIFE_POINTS, 0);
        const defender = mockCombatPlayer2(TEST_LIFE_POINTS, 0);
        const combat = makeMockCombat(attacker, defender);

        service.restoreLifePointsAfterCombat(combat);

        expect(attacker.player.nLifePoints).toBe(TEST_LIFE_POINTS);
        expect(defender.player.nLifePoints).toBe(TEST_LIFE_POINTS);
    });

    it('resetLoserPosition returns unchanged board when game not found', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const combat = makeMockCombat(attacker, defender);

        mockRoomsService.findGameByRoomId.mockReturnValue(undefined);

        const result = service.resetLoserPosition(combat, mockBoard);

        expect(result.updatedBoard).toBe(mockBoard);
        expect(result.updatedPlayers).toEqual([]);
    });

    it('resetLoserPosition resets both active players when no winner', () => {
        const attacker = mockCombatPlayer1(TEST_LIFE_POINTS, 1);
        const defender = mockCombatPlayer2(TEST_LIFE_POINTS, 2);
        const combat = makeMockCombat(attacker, defender);
        combat.winner = null;

        const mockGame: Game = {
            roomId: 'room1',
            board: mockBoard,
            players: [
                { ...attacker.player, isActive: true },
                { ...defender.player, isActive: true }
            ],
            currPlayer: null,
            mapId: 'map1',
            maxPlayers: 4,
            isLocked: false,
            boardSize: BoardSize.Small,
            isDebug: false,
            gameMode: GameType.Classic,
            sanctuaryStates: {}

        };

        mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);
        mockGameService.findTileFromPosition.mockReturnValue({
            position: { x: 0, y: 0 },
            player: null,
            type: TileType.Sky,
            items: []
        } as GameTile);
        mockGameService.findNearestFreeTile.mockReturnValue({
            position: { x: 0, y: 0 },
            player: null,
            type: TileType.Sky,
            items: []
        } as GameTile);

        const result = service.resetLoserPosition(combat, mockBoard);

        expect(result.updatedPlayers).toBe(mockGame.players);
        expect(mockGameService.findTileFromPosition).toHaveBeenCalled();
    });

    it('resetLoserPosition does not reset inactive players when no winner', () => {
        const attacker = mockCombatPlayer1(TEST_LIFE_POINTS, 1);
        const defender = mockCombatPlayer2(TEST_LIFE_POINTS, 2);
        const combat = makeMockCombat(attacker, defender);
        combat.winner = null;

        const mockGame: Game = {
            roomId: 'room1',
            board: mockBoard,
            players: [
                { ...attacker.player, isActive: false },
                { ...defender.player, isActive: false }
            ],
            currPlayer: null,
            mapId: 'map1',
            maxPlayers: 4,
            isLocked: false,
            boardSize: BoardSize.Small,
            isDebug: false,
            gameMode: GameType.Classic,
            sanctuaryStates: {}

        };

        mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

        const result = service.resetLoserPosition(combat, mockBoard);

        expect(mockGameService.findTileFromPosition).not.toHaveBeenCalled();
        expect(result.updatedPlayers).toBe(mockGame.players);
    });

    it('resetLoserPosition resets only active loser when winner exists', () => {
        const attacker = mockCombatPlayer1(TEST_LIFE_POINTS, 1);
        const defender = mockCombatPlayer2(ZERO_LIFE_POINTS, 2);
        const combat = makeMockCombat(attacker, defender);
        combat.winner = attacker.player;

        const mockGame: Game = {
            roomId: 'room1',
            board: mockBoard,
            players: [
                { ...attacker.player, isActive: true },
                { ...defender.player, isActive: true }
            ],
            currPlayer: null,
            mapId: 'map1',
            maxPlayers: 4,
            isLocked: false,
            boardSize: BoardSize.Small,
            isDebug: false,
            gameMode: GameType.Classic,
            sanctuaryStates: {}

        };

        mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);
        mockGameService.findTileFromPosition.mockReturnValue({
            position: { x: 0, y: 0 },
            player: null,
            type: TileType.Sky,
            items: []
        } as GameTile);
        mockGameService.findNearestFreeTile.mockReturnValue({
            position: { x: 0, y: 0 },
            player: null,
            type: TileType.Sky,
            items: []
        });

        const result = service.resetLoserPosition(combat, mockBoard);

        expect(mockGameService.findTileFromPosition).toHaveBeenCalled();
        expect(result.updatedPlayers).toBe(mockGame.players);
    });

    it('resetLoserPosition does not reset inactive loser when winner exists', () => {
        const attacker = mockCombatPlayer1(TEST_LIFE_POINTS, 1);
        const defender = mockCombatPlayer2(ZERO_LIFE_POINTS, 2);
        const combat = makeMockCombat(attacker, defender);
        combat.winner = attacker.player;

        const mockGame: Game = {
            roomId: 'room1',
            board: mockBoard,
            players: [
                { ...attacker.player, isActive: true },
                { ...defender.player, isActive: false }
            ],
            currPlayer: null,
            mapId: 'map1',
            maxPlayers: 4,
            isLocked: false,
            boardSize: BoardSize.Small,
            isDebug: false,
            gameMode: GameType.Classic,
            sanctuaryStates: {}

        };

        mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

        const result = service.resetLoserPosition(combat, mockBoard);

        expect(mockGameService.findTileFromPosition).not.toHaveBeenCalled();
        expect(result.updatedPlayers).toBe(mockGame.players);
    });

    it('resetLoserPosition updates player stats even when inactive', () => {
        const attacker = mockCombatPlayer1(TEST_LIFE_POINTS, 1);
        const defender = mockCombatPlayer2(ZERO_LIFE_POINTS, 2);
        const combat = makeMockCombat(attacker, defender);
        combat.winner = attacker.player;

        const mockGame: Game = {
            roomId: 'room1',
            board: mockBoard,
            players: [
                { ...attacker.player, isActive: false, nLifePoints: 0, nWins: 0, position: { x: 0, y: 0 } },
                { ...defender.player, isActive: false, nLifePoints: 0, nWins: 0, position: { x: 1, y: 1 } }
            ],
            currPlayer: null,
            mapId: 'map1',
            maxPlayers: 4,
            isLocked: false,
            boardSize: BoardSize.Small,
            isDebug: false,
            gameMode: GameType.Classic,
            sanctuaryStates: {}

        };

        mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

        const result = service.resetLoserPosition(combat, mockBoard);

        expect(result.updatedPlayers[0].nLifePoints).toBe(TEST_LIFE_POINTS);
        expect(result.updatedPlayers[0].nWins).toBe(1);
        expect(result.updatedPlayers[1].nLifePoints).toBe(ZERO_LIFE_POINTS);
        expect(result.updatedPlayers[1].nWins).toBe(2);
    });

    it('should not throw when tile is not found in clearPlayerFromCurrentPosition', () => {
        const player = { ...mockPlayer1, position: { x: 999, y: 999 } };
        mockGameService.findTileFromPosition.mockReturnValue(undefined);

        expect(() => service['clearPlayerFromCurrentPosition'](player, mockBoard)).not.toThrow();
    });

    it('should not throw when tile is not found in movePlayerToPosition', () => {
        const player = { ...mockPlayer1 };
        const position = { x: 999, y: 999 };

        mockGameService.findTileFromPosition.mockReturnValue(undefined);

        expect(() => service['movePlayerToPosition'](player, position, mockBoard)).not.toThrow();
    });

    it('should not synchronize when game player not found', () => {
        const player = { ...mockPlayer1 };
        const game: Game = {
            roomId: 'room1',
            board: mockBoard,
            players: [],
            currPlayer: null,
            mapId: 'map1',
            maxPlayers: 4,
            isLocked: false,
            boardSize: BoardSize.Small,
            isDebug: false,
            gameMode: GameType.Classic,
            sanctuaryStates: {}

        };

        service['synchronizeWithGameBoard'](player, mockBoard, game);

        expect(mockGameService.findTileFromPosition).not.toHaveBeenCalled();
    });

    it('should synchronize player position on game board', () => {
        const player = { ...mockPlayer1, position: { x: 0, y: 0 } };
        const gamePlayer = { ...mockPlayer1, position: { x: 5, y: 5 } };
        const game: Game = {
            roomId: 'room1',
            board: mockBoard,
            players: [gamePlayer],
            currPlayer: null,
            mapId: 'map1',
            maxPlayers: 4,
            isLocked: false,
            boardSize: BoardSize.Small,
            isDebug: false,
            gameMode: GameType.Classic,
            sanctuaryStates: {}

        };

        mockGameService.findTileFromPosition.mockReturnValue({
            position: { x: 0, y: 0 },
            player: null,
            type: TileType.Sky,
            items: []
        });

        service['synchronizeWithGameBoard'](player, mockBoard, game);

        expect(mockGameService.findTileFromPosition).toHaveBeenCalled();
    });

    it('should update current player when matching', () => {
        const player = { ...mockPlayer1, position: { x: 2, y: 2 } };
        const game: Game = {
            roomId: 'room1',
            board: mockBoard,
            players: [player],
            currPlayer: { ...mockPlayer1, position: { x: 0, y: 0 } },
            mapId: 'map1',
            maxPlayers: 4,
            isLocked: false,
            boardSize: BoardSize.Small,
            isDebug: false,
            gameMode: GameType.Classic,
            sanctuaryStates: {}

        };

        service['updateCurrentPlayerIfNeeded'](player, game);

        expect(game.currPlayer.position).toEqual(player.position);
    });

    it('should not update when current player does not match', () => {
        const player = { ...mockPlayer1, position: { x: 2, y: 2 } };
        const originalPosition = { x: 0, y: 0 };
        const game: Game = {
            roomId: 'room1',
            board: mockBoard,
            players: [player],
            currPlayer: { ...mockPlayer2, position: originalPosition },
            mapId: 'map1',
            maxPlayers: 4,
            isLocked: false,
            boardSize: BoardSize.Small,
            isDebug: false,
            gameMode: GameType.Classic,
            sanctuaryStates: {}

        };

        service['updateCurrentPlayerIfNeeded'](player, game);

        expect(game.currPlayer.position).toEqual(originalPosition);
    });

    it('should not throw when current player is null', () => {
        const player = { ...mockPlayer1, position: { x: 1, y: 1 } };
        const game: Game = {
            roomId: 'room1',
            board: mockBoard,
            players: [player],
            currPlayer: null,
            mapId: 'map1',
            maxPlayers: 4,
            isLocked: false,
            boardSize: BoardSize.Small,
            isDebug: false,
            gameMode: GameType.Classic,
            sanctuaryStates: {}

        };

        expect(() => service['updateCurrentPlayerIfNeeded'](player, game)).not.toThrow();
    });

    it('getLoser returns undefined when no winner', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const combat = makeMockCombat(attacker, defender);

        const result = service['getLoser'](combat);

        expect(result).toBeUndefined();
    });

    it('getLoser returns defender when attacker wins', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const combat = makeMockCombat(attacker, defender);
        combat.winner = attacker.player;

        const result = service['getLoser'](combat);

        expect(result).toBe(defender.player);
    });

    it('getLoser returns attacker when defender wins', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const combat = makeMockCombat(attacker, defender);
        combat.winner = defender.player;

        const result = service['getLoser'](combat);

        expect(result).toBe(attacker.player);
    });

    describe('incrementWins', () => {
        it('should increment player wins by 1', () => {
            const player = { ...mockPlayer1, nWins: 0 };

            service.incrementWins('room1', player);

            expect(player.nWins).toBe(1);
        });

        it('should increment wins from existing value', () => {
            const mockWins = 3;
            const player = { ...mockPlayer1, nWins: 2 };

            service.incrementWins('room1', player);

            expect(player.nWins).toBe(mockWins);
        });

        it('should increment wins multiple times', () => {
            const mockWins = 3;
            const player = { ...mockPlayer1, nWins: 0 };

            service.incrementWins('room1', player);
            service.incrementWins('room1', player);
            service.incrementWins('room1', player);

            expect(player.nWins).toBe(mockWins);
        });
    });

    describe('findAvailablePosition', () => {
        it('should return init position when tile is available', () => {
            const player = { ...mockPlayer1, initPosition: { x: 2, y: 2 } };
            const freeTile: GameTile = {
                position: { x: 2, y: 2 },
                player: null,
                type: TileType.Sky,
                items: []
            };

            mockGameService.findTileFromPosition.mockReturnValue(freeTile);

            const result = service['findAvailablePosition'](player, mockBoard, 'room1');

            expect(result).toEqual({ x: 2, y: 2 });
            expect(mockGameService.findNearestFreeTile).not.toHaveBeenCalled();
        });

        it('should call findNearestFreeTile when init tile is occupied', () => {
            const player = { ...mockPlayer1, initPosition: { x: 2, y: 2 } };
            const occupiedTile: GameTile = {
                position: { x: 2, y: 2 },
                player: { ...mockPlayer2 },
                type: TileType.Sky,
                items: []
            };
            const nearestFreeTile: GameTile = {
                position: { x: 3, y: 3 },
                player: null,
                type: TileType.Sky,
                items: []
            };

            mockGameService.findTileFromPosition.mockReturnValue(occupiedTile);
            mockGameService.findNearestFreeTile.mockReturnValue(nearestFreeTile);

            const result = service['findAvailablePosition'](player, mockBoard, 'room1');

            expect(result).toEqual({ x: 3, y: 3 });
            expect(mockGameService.findNearestFreeTile).toHaveBeenCalledWith(player.initPosition, mockBoard, 'room1');
        });

        it('should call findNearestFreeTile when init tile is not found', () => {
            const player = { ...mockPlayer1, initPosition: { x: 999, y: 999 } };
            const nearestFreeTile: GameTile = {
                position: { x: 0, y: 0 },
                player: null,
                type: TileType.Sky,
                items: []
            };

            mockGameService.findTileFromPosition.mockReturnValue(undefined);
            mockGameService.findNearestFreeTile.mockReturnValue(nearestFreeTile);

            const result = service['findAvailablePosition'](player, mockBoard, 'room1');

            expect(result).toEqual({ x: 0, y: 0 });
            expect(mockGameService.findNearestFreeTile).toHaveBeenCalledWith(player.initPosition, mockBoard, 'room1');
        });
    });
});