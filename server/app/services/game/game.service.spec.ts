/* eslint-disable max-lines */
import { hasItem } from '@app/functions/tile-items-type';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { makeGameBoard } from '@app/test-utils/make-board.function.test-utils';
import { MOCK_PLAYERS } from '@app/test-utils/mock-players.const.test-utils';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { Team } from '@common/enums/team.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Player } from '@common/interfaces/player.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { GameService } from './game.service';

describe('GameService', () => {
  let service: GameService;
  let mockRoomsService: jest.Mocked<Partial<RoomsService>>;

  const FIRST_START_INDEX = 5;
  const SECOND_START_INDEX = 1;
  const THIRD_START_INDEX = 104;
  const FOURTH_START_INDEX = 220;
  const TILE_INDEX_FIVE = 5;
  const TILE_INDEX_TEN = 10;
  const POSITION_FIVE = 5;
  const POSITION_HUNDRED = 100;
  const POSITION_FIVE_HUNDRED = 500;
  const ARRAY_LENGTH_THREE = 3;
  const ARRAY_LENGTH_FIVE = 5;
  const MATH_RANDOM_VALUE = 0.3;

  beforeEach(async () => {
    mockRoomsService = {
      findGameByRoomId: jest.fn(),
      findPlayer: jest.fn()
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GameService,
        { provide: RoomsService, useValue: mockRoomsService },
      ],
    }).compile();

    service = module.get<GameService>(GameService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should order players in speed order', () => {
    const players: Player[] = [MOCK_PLAYERS.player3, MOCK_PLAYERS.player1, MOCK_PLAYERS.player2];

    service['orderPlayers'](players);
    expect(players[0]).toEqual(MOCK_PLAYERS.player2);
  });

  describe('initialize correct game', () => {
    let players: Player[];
    let gameBoard: GameBoard;
    const startPointIndexes: number[] = [FIRST_START_INDEX, SECOND_START_INDEX, THIRD_START_INDEX, FOURTH_START_INDEX];

    beforeEach(() => {
      players = [MOCK_PLAYERS.player3, MOCK_PLAYERS.player1, MOCK_PLAYERS.player2];
      gameBoard = makeGameBoard(BoardSize.Medium, TileType.Sky);

      startPointIndexes.forEach(index => {
        gameBoard.tiles[index].items.push({ type: ObjectType.StartingPoint });
      });
      service.initGame(players, gameBoard);
    });

    it('should place all players on a starting point', () => {
      const playersPlaced: Player[] = [];

      startPointIndexes.forEach(index => {
        const startPointTile: GameTile = gameBoard.tiles[index];
        if (startPointTile.player) playersPlaced.push(startPointTile.player);
      });

      expect(playersPlaced).toHaveLength(players.length);
      playersPlaced.forEach(placedPlayer => {
        expect(players).toContain(placedPlayer);
      });
    });

    it('should remove unused starting points', () => {
      const startPointTiles: GameTile[] = [];

      gameBoard.tiles.forEach(tile => {
        if (hasItem(ObjectType.StartingPoint, tile)) startPointTiles.push(tile);
      });

      expect(startPointTiles.length).toBe(players.length);
    });
    it('should order players in speed order', () => {
      expect(players[0]).toEqual(MOCK_PLAYERS.player2);
    });
  });

  describe('isPlayerOnIce', () => {
    let board: GameBoard;
    let player: Player;

    beforeEach(() => {
      board = makeGameBoard(BoardSize.Small, TileType.Sky);
      player = structuredClone(MOCK_PLAYERS.player1);
    });

    it('should return false if player has no position', () => {
      player.position = undefined;
      const result = service.isPlayerOnIce(player, board);
      expect(result).toBe(false);
    });

    it('should return false if player is not on ice', () => {
      const tile = board.tiles[0];
      player.position = structuredClone(tile.position);

      const result = service.isPlayerOnIce(player, board);
      expect(result).toBe(false);
    });

    it('should return true if player is on ice', () => {
      const iceTile = board.tiles[1];
      iceTile.type = TileType.Ice;
      player.position = structuredClone(iceTile.position);

      const result = service.isPlayerOnIce(player, board);
      expect(result).toBe(true);
    });

    it('should return false if tile not found', () => {
      player.position = { x: POSITION_FIVE_HUNDRED, y: POSITION_FIVE_HUNDRED };
      const result = service.isPlayerOnIce(player, board);
      expect(result).toBe(false);
    });
  });

  describe('findNearestFreeTile', () => {
    let board: GameBoard;

    beforeEach(() => {
      board = makeGameBoard(BoardSize.Small, TileType.Sky);
    });

    it('should return the starting tile if it is free', () => {
      const startPos = { x: 0, y: 0 };
      const mockGame = {
        roomId: 'room1',
        board,
        players: [],
        mapId: 'map1',
        maxPlayers: 4,
        isLocked: false,
        boardSize: BoardSize.Small,
        isDebug: false,
        gameMode: GameType.Classic,
        sanctuaryStates: {}
      };

      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

      const result = service.findNearestFreeTile(startPos, board, 'room1');

      expect(result).toBeDefined();
      expect(result.position).toEqual(startPos);
    });

    it('should return nearest free tile when starting position is occupied', () => {
      const startPos = { x: 1, y: 1 };
      const occupiedTile = service.findTileFromPosition(startPos, board);
      occupiedTile.player = structuredClone(MOCK_PLAYERS.player1);

      const mockGame = {
        roomId: 'room1',
        board,
        players: [],
        mapId: 'map1',
        maxPlayers: 4,
        isLocked: false,
        boardSize: BoardSize.Small,
        isDebug: false,
        gameMode: GameType.Classic,
        sanctuaryStates: {}

      };

      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

      const result = service.findNearestFreeTile(startPos, board, 'room1');

      expect(result).toBeDefined();
      expect(result.player).toBeUndefined();
    });

    it('should return undefined if no free tiles available', () => {
      board.tiles.forEach(tile => {
        tile.player = structuredClone(MOCK_PLAYERS.player1);
      });

      const mockGame = {
        roomId: 'room1',
        board,
        players: [],
        mapId: 'map1',
        maxPlayers: 4,
        isLocked: false,
        boardSize: BoardSize.Small,
        isDebug: false,
        gameMode: GameType.Classic,
        sanctuaryStates: {}

      };

      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

      const result = service.findNearestFreeTile({ x: 0, y: 0 }, board, 'room1');

      expect(result).toBeUndefined();
    });

    it('should continue when current position is undefined in queue', () => {
      const searchBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const mockGame = {
        roomId: 'room1',
        board: searchBoard,
        players: [],
        mapId: 'map1',
        maxPlayers: 4,
        isLocked: false,
        boardSize: BoardSize.Small,
        isDebug: false,
        gameMode: GameType.Classic,
        sanctuaryStates: {}

      };

      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

      const originalShift = Array.prototype.shift;
      let shiftCallCount = 0;
      jest.spyOn(Array.prototype, 'shift').mockImplementation(function (this: unknown[]) {
        shiftCallCount++;
        if (shiftCallCount === 1) {
          return undefined;
        }
        return originalShift.call(this);
      });

      const result = service.findNearestFreeTile({ x: 0, y: 0 }, searchBoard, 'room1');

      expect(result).toBeDefined();
      jest.restoreAllMocks();
    });
  });

  describe('isPositionInsideBoard', () => {
    it('should return true for valid position', () => {
      const mockGame = {
        roomId: 'room1',
        board: makeGameBoard(BoardSize.Small, TileType.Sky),
        players: [],
        mapId: 'map1',
        maxPlayers: 4,
        isLocked: false,
        boardSize: BoardSize.Small,
        isDebug: false,
        gameMode: GameType.Classic,
        sanctuaryStates: {}

      };

      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

      const result = service['isPositionInsideBoard']({ x: 2, y: 2 }, 'room1');
      expect(result).toBe(true);
    });

    it('should return false for position outside board', () => {
      const mockGame = {
        roomId: 'room1',
        board: makeGameBoard(BoardSize.Small, TileType.Sky),
        players: [],
        mapId: 'map1',
        maxPlayers: 4,
        isLocked: false,
        boardSize: BoardSize.Small,
        isDebug: false,
        gameMode: GameType.Classic,
        sanctuaryStates: {}

      };

      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

      const result = service['isPositionInsideBoard']({ x: 10, y: 10 }, 'room1');
      expect(result).toBe(false);
    });

    it('should return false for negative position', () => {
      const mockGame = {
        roomId: 'room1',
        board: makeGameBoard(BoardSize.Small, TileType.Sky),
        players: [],
        mapId: 'map1',
        maxPlayers: 4,
        isLocked: false,
        boardSize: BoardSize.Small,
        isDebug: false,
        gameMode: GameType.Classic,
        sanctuaryStates: {}

      };

      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

      const result = service['isPositionInsideBoard']({ x: -1, y: 0 }, 'room1');
      expect(result).toBe(false);
    });

    it('should return false if game not found', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue(undefined);

      const result = service['isPositionInsideBoard']({ x: 0, y: 0 }, 'room1');
      expect(result).toBe(false);
    });
  });

  describe('updatePosition', () => {
    let board: GameBoard;
    let players: Player[];
    let game;

    beforeEach(() => {
      board = makeGameBoard(BoardSize.Small, TileType.Sky);
      players = [structuredClone(MOCK_PLAYERS.player1), structuredClone(MOCK_PLAYERS.player2)];

      players[0].position = { x: 0, y: 0 };
      board.tiles[0].player = players[0];

      game = {
        roomId: 'room1',
        board,
        players,
        currPlayer: players[0],
        mapId: 'map1',
        maxPlayers: 4,
        isLocked: false,
        boardSize: BoardSize.Small,
        isDebug: false,
      };
    });

    it('should update player position on board', () => {
      const newPosition = { x: 1, y: 1 };

      service.updatePosition(game, newPosition);

      expect(board.tiles[0].player).toBeNull();
      expect(game.currPlayer.position).toEqual(newPosition);

      const newTile = service.findTileFromPosition(newPosition, board);
      expect(newTile.player).toEqual(game.currPlayer);
    });

    it('should update player position in players list', () => {
      const newPosition = { x: 2, y: 2 };

      service.updatePosition(game, newPosition);

      const playerInList = game.players.find(
        (currentPlayer: Player) => currentPlayer.character.characterName === game.currPlayer.character.characterName
      );
      expect(playerInList.position).toEqual(newPosition);
    });
  });

  describe('findTileFromPosition', () => {
    let board: GameBoard;

    beforeEach(() => {
      board = makeGameBoard(BoardSize.Small, TileType.Sky);
    });

    it('should return correct tile for given position', () => {
      const position = { x: 1, y: 1 };
      const result = service.findTileFromPosition(position, board);

      expect(result).toBeDefined();
      expect(result.position).toEqual(position);
    });

    it('should return undefined for non-existent position', () => {
      const position = { x: POSITION_HUNDRED, y: POSITION_HUNDRED };
      const result = service.findTileFromPosition(position, board);

      expect(result).toBeUndefined();
    });
  });

  describe('randomizeArray', () => {
    it('should maintain array length after randomization', () => {
      const FIRST_VALUE = 1;
      const SECOND_VALUE = 2;
      const FOURTH_VALUE = 4;

      const array = [FIRST_VALUE, SECOND_VALUE, ARRAY_LENGTH_THREE, FOURTH_VALUE, ARRAY_LENGTH_FIVE];

      const originalLength = array.length;

      service['randomizeArray'](array);

      expect(array.length).toBe(originalLength);
    });

    it('should contain all original elements after randomization', () => {
      const FIRST_VALUE = 1;
      const SECOND_VALUE = 2;
      const FOURTH_VALUE = 4;

      const array = [FIRST_VALUE, SECOND_VALUE, ARRAY_LENGTH_THREE, FOURTH_VALUE, ARRAY_LENGTH_FIVE];

      const originalElements = [...array];

      service['randomizeArray'](array);

      originalElements.forEach(element => {
        expect(array).toContain(element);
      });
    });
  });

  describe('findAllStartingPoints', () => {
    it('should return all tiles with starting points', () => {
      const pointsBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      pointsBoard.tiles[0].items.push({ type: ObjectType.StartingPoint });
      pointsBoard.tiles[TILE_INDEX_FIVE].items.push({ type: ObjectType.StartingPoint });
      pointsBoard.tiles[TILE_INDEX_TEN].items.push({ type: ObjectType.StartingPoint });

      const result = service['findAllStartingPoints'](pointsBoard);

      expect(result).toHaveLength(ARRAY_LENGTH_THREE);
      result.forEach(tile => {
        expect(hasItem(ObjectType.StartingPoint, tile)).toBe(true);
      });
    });

    it('should return empty array if no starting points', () => {
      const emptyBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

      const result = service['findAllStartingPoints'](emptyBoard);

      expect(result).toEqual([]);
    });
  });

  describe('placePlayersOnStartingPoints', () => {
    it('should place each player on a starting point', () => {
      const placementBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const players = [
        structuredClone(MOCK_PLAYERS.player1),
        structuredClone(MOCK_PLAYERS.player2),
      ];
      const startingPoints = [
        placementBoard.tiles[0],
        placementBoard.tiles[TILE_INDEX_FIVE],
        placementBoard.tiles[TILE_INDEX_TEN],
      ];
      startingPoints.forEach(tile => {
        tile.items.push({ type: ObjectType.StartingPoint });
      });

      service['placePlayersOnStartingPoints'](players, startingPoints);

      players.forEach(currentPlayer => {
        expect(currentPlayer.position).toBeDefined();
        expect(currentPlayer.initPosition).toBeDefined();
        expect(currentPlayer.position).toEqual(currentPlayer.initPosition);
      });
    });

    it('should assign players to tiles', () => {
      const assignmentBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const players = [
        structuredClone(MOCK_PLAYERS.player1),
        structuredClone(MOCK_PLAYERS.player2),
      ];
      const startingPoints = [
        assignmentBoard.tiles[0],
        assignmentBoard.tiles[TILE_INDEX_FIVE],
      ];
      startingPoints.forEach(tile => {
        tile.items.push({ type: ObjectType.StartingPoint });
      });

      service['placePlayersOnStartingPoints'](players, startingPoints);

      let playersPlaced = 0;
      startingPoints.forEach(tile => {
        if (tile.player) playersPlaced++;
      });

      expect(playersPlaced).toBe(players.length);
    });
  });

  describe('removeUnusedStartingPoints', () => {
    it('should remove starting points from tiles without players', () => {
      const removalBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const startingPoints = [
        removalBoard.tiles[0],
        removalBoard.tiles[TILE_INDEX_FIVE],
        removalBoard.tiles[TILE_INDEX_TEN],
      ];
      startingPoints.forEach(tile => {
        tile.items.push({ type: ObjectType.StartingPoint });
      });

      startingPoints[0].player = structuredClone(MOCK_PLAYERS.player1);
      startingPoints[1].player = structuredClone(MOCK_PLAYERS.player2);

      service['removeUnusedStartingPoints'](startingPoints);

      expect(startingPoints[0].items[0]).toBeDefined();
      expect(startingPoints[1].items[0]).toBeDefined();
      expect(startingPoints[2].items[0]).toBeUndefined();
    });

    it('should keep starting points on tiles with players', () => {
      const keepBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const startingPoints = [keepBoard.tiles[0]];
      startingPoints[0].items.push({ type: ObjectType.StartingPoint });
      startingPoints[0].player = structuredClone(MOCK_PLAYERS.player1);

      service['removeUnusedStartingPoints'](startingPoints);

      expect(startingPoints[0].items[0]).toBeDefined();
      expect(startingPoints[0].items[0].type).toBe(ObjectType.StartingPoint);

    });
  });

  describe('addPlayerOnTile', () => {
    it('should add player to tile', () => {
      const addBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const position = { x: 1, y: 1 };
      const player = structuredClone(MOCK_PLAYERS.player1);

      service['addPlayerOnTile'](position, addBoard, player);

      const tile = service.findTileFromPosition(position, addBoard);
      expect(tile.player).toEqual(player);
    });
  });

  describe('updateCurrPlayerPosition', () => {
    it('should update both player and players list', () => {
      const player = structuredClone(MOCK_PLAYERS.player1);
      const players = [player, structuredClone(MOCK_PLAYERS.player2)];
      const newPosition = { x: POSITION_FIVE, y: POSITION_FIVE };

      service['updateCurrPlayerPosition'](player, newPosition, {} as Game);

      expect(player.position).toEqual(newPosition);
      const playerInList = players.find(
        playerItem => playerItem.character.characterName === player.character.characterName
      );
      expect(playerInList.position).toEqual(newPosition);
    });
  });

  describe('orderPlayers with same speed', () => {
    it('should randomly order players with same speed', () => {
      const player1 = structuredClone(MOCK_PLAYERS.player1);
      const player2 = structuredClone(MOCK_PLAYERS.player3);
      const players = [player1, player2];

      const mathRandomSpy = jest.spyOn(Math, 'random').mockReturnValue(MATH_RANDOM_VALUE);

      service['orderPlayers'](players);

      expect(mathRandomSpy).toHaveBeenCalled();
      mathRandomSpy.mockRestore();
    });
  });

  describe('findNearestFreeTile edge cases', () => {
    it('should handle empty queue in BFS search', () => {
      const edgeCaseBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const mockGame = {
        roomId: 'room1',
        board: edgeCaseBoard,
        players: [],
        mapId: 'map1',
        maxPlayers: 4,
        isLocked: false,
        boardSize: BoardSize.Small,
        isDebug: false,
        gameMode: GameType.Classic,
        sanctuaryStates: {}

      };

      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

      const result = service.findNearestFreeTile({ x: 0, y: 0 }, edgeCaseBoard, 'room1');

      expect(result).toBeDefined();
    });
  });

  describe('dividePlayers', () => {
    let players: Player[];

    beforeEach(() => {
      players = [
        structuredClone(MOCK_PLAYERS.player1),
        structuredClone(MOCK_PLAYERS.player2),
        structuredClone(MOCK_PLAYERS.player3),
        structuredClone(MOCK_PLAYERS.player4),
      ];
    });

    it('should divide players into two teams', () => {
      const RANDOM = 0.2;
      jest.spyOn(Math, 'random').mockReturnValue(RANDOM);

      const teams = service.dividePlayers(players);

      expect(teams).toHaveLength(2);
      expect(teams[0].members.length + teams[1].members.length).toBe(players.length);
    });

    it('should balance teams when difference is greater than 1', () => {
      const RANDOM2 = 0.9;
      jest.spyOn(Math, 'random').mockReturnValue(RANDOM2);

      const teams = service.dividePlayers(players);

      const teamA = teams.find(t => t.name === Team.TeamA).members;
      const teamB = teams.find(t => t.name === Team.TeamB).members;

      expect(Math.abs(teamA.length - teamB.length)).toBeLessThanOrEqual(1);
    });

    it('should call randomizeArray to shuffle players', () => {
      type GameServiceWithPrivate = {
        randomizeArray: (players: Player[]) => Player[];
      };
      const serviceWithPrivate = service as unknown as GameServiceWithPrivate;

      const shuffleSpy = jest.spyOn(serviceWithPrivate, 'randomizeArray');

      service.dividePlayers(players);

      expect(shuffleSpy).toHaveBeenCalled();
    });

    it('should work with a single player', () => {
      const onePlayer = [structuredClone(MOCK_PLAYERS.player1)];

      const RANDOM3 = 0.1;
      jest.spyOn(Math, 'random').mockReturnValue(RANDOM3);

      const teams = service.dividePlayers(onePlayer);

      const teamA = teams.find(t => t.name === Team.TeamA).members;
      const teamB = teams.find(t => t.name === Team.TeamB).members;

      expect(teamA.length + teamB.length).toBe(1);
      expect(Math.abs(teamA.length - teamB.length)).toBeLessThanOrEqual(1);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });
  });

  describe('handleMoveRide', () => {
    let board: GameBoard;
    let player: Player;
    let game;

    beforeEach(() => {
      board = makeGameBoard(BoardSize.Small, TileType.Sky);
      player = structuredClone(MOCK_PLAYERS.player1);

      player.position = { x: 0, y: 0 };
      board.tiles[0].player = player;
      board.tiles[0].items.push({ type: ObjectType.Shuttle });

      game = {
        currPlayer: player,
        players: [player],
        board,
      };
    });

    it('should clear shuttle on old tile and move shuttle to new tile', () => {
      const newPos = { x: 1, y: 1 };

      service.handleMoveRide(game, newPos);

      const oldTile = service.findTileFromPosition({ x: 0, y: 0 }, board);
      expect(oldTile.items).not.toContainEqual({ type: ObjectType.Shuttle });

      const newTile = service.findTileFromPosition(newPos, board);
      expect(newTile.items).toContainEqual({ type: ObjectType.Shuttle });
    });

    it('should update player position after shuttle move', () => {
      const newPos = { x: 2, y: 2 };
      service.handleMoveRide(game, newPos);

      expect(game.currPlayer.position).toEqual(newPos);
    });
  });

  describe('clearInitTile', () => {
    let board: GameBoard;
    let player: Player;

    beforeEach(() => {
      board = makeGameBoard(BoardSize.Small, TileType.Sky);

      player = structuredClone(MOCK_PLAYERS.player1);

      const tile = board.tiles[0];
      player.initPosition = structuredClone(tile.position);

      tile.items.push({ type: ObjectType.StartingPoint });
    });

    it('should remove StartingPoint item from the player init tile', () => {
      const tile = service.findTileFromPosition(player.initPosition, board);

      expect(tile.items.some(i => i.type === ObjectType.StartingPoint)).toBe(true);

      (service as GameService)['clearInitTile'](player, board);

      expect(tile.items.some(i => i.type === ObjectType.StartingPoint)).toBe(false);
    });

    it('should do nothing if no StartingPoint is on init tile', () => {
      const tile = service.findTileFromPosition(player.initPosition, board);

      tile.items = [];

      (service as GameService)['clearInitTile'](player, board);

      expect(tile.items.length).toBe(0);
    });

    it('should not crash if initPosition points to a tile without items array', () => {
      const tile = service.findTileFromPosition(player.initPosition, board);
      tile.items = undefined as ObjectItem[];

      expect(() => (service as GameService)['clearInitTile'](player, board)).not.toThrow();
    });

    it('should not crash if tile is not found', () => {
      player.initPosition = { x: 999, y: 999 };

      expect(() => (service as GameService)['clearInitTile'](player, board)).not.toThrow();
    });

    it('should do nothing if player has no initPosition', () => {
      player.initPosition = undefined;

      expect(() => (service as GameService)['clearInitTile'](player, board)).not.toThrow();
    });
  });

  describe('dropFlag', () => {
    let board: GameBoard;
    let player: Player;
    let game: Game;

    beforeEach(() => {
      board = makeGameBoard(BoardSize.Small, TileType.Moon);
      player = structuredClone(MOCK_PLAYERS.player1);
      player.position = { x: 1, y: 1 };
      player.hasFlag = true;

      const tile = service.findTileFromPosition(player.position, board);
      tile.player = player;

      game = {
        roomId: 'room1',
        board,
        players: [player],
        currPlayer: player,
        mapId: 'map1',
        maxPlayers: 4,
        isLocked: false,
        boardSize: BoardSize.Small,
        isDebug: false,
        gameMode: GameType.Ctf,
      } as Game;

      mockRoomsService.findPlayer.mockReturnValue(player);
    });

    it('should do nothing if game mode is not CTF', () => {
      game.gameMode = GameType.Classic;

      const result = service.dropFlag(game, player);

      expect(result).toBeUndefined();
    });

    it('should do nothing if player does not have flag', () => {
      player.hasFlag = false;

      const result = service.dropFlag(game, player);

      expect(result).toBeUndefined();
    });

    it('should drop flag on current tile if valid', () => {
      const tile = service.findTileFromPosition(player.position, board);
      tile.player = null;
      tile.items = [];

      const result = service.dropFlag(game, player);

      expect(result).toBeDefined();
      expect(result.items.some(i => i.type === ObjectType.Flag)).toBe(true);
      expect(player.hasFlag).toBe(false);
    });

    it('should find nearest free tile if current tile is invalid', () => {
      const tile = service.findTileFromPosition(player.position, board);
      tile.items.push({ type: ObjectType.StartingPoint });

      mockRoomsService.findGameByRoomId.mockReturnValue(game);

      const result = service.dropFlag(game, player);

      expect(result).toBeDefined();
      expect(result.items.some(i => i.type === ObjectType.Flag)).toBe(true);
    });

    it('should return null if tile not found', () => {
      player.position = { x: 999, y: 999 };

      const result = service.dropFlag(game, player);

      expect(result).toBeNull();
    });

    it('should return null if no free tile is available', () => {
      board.tiles.forEach(tile => {
        tile.player = structuredClone(MOCK_PLAYERS.player2);
      });

      const playerTile = service.findTileFromPosition(player.position, board);
      playerTile.items.push({ type: ObjectType.StartingPoint });

      mockRoomsService.findGameByRoomId.mockReturnValue(game);

      const result = service.dropFlag(game, player);

      expect(result).toBeNull();
    });

    it('should set hasFlag to false on game player', () => {
      const tile = service.findTileFromPosition(player.position, board);
      tile.player = null;
      tile.items = [];

      service.dropFlag(game, player);

      expect(player.hasFlag).toBe(false);
    });
  });

  describe('removePlayerFromBoard', () => {
    let board: GameBoard;
    let player: Player;
    let game: Game;

    beforeEach(() => {
      board = makeGameBoard(BoardSize.Small, TileType.Sky);
      player = structuredClone(MOCK_PLAYERS.player1);
      player.position = { x: 1, y: 1 };
      player.initPosition = { x: 0, y: 0 };
      player.isActive = true;

      const tile = service.findTileFromPosition(player.position, board);
      tile.player = player;

      const initTile = service.findTileFromPosition(player.initPosition, board);
      initTile.items.push({ type: ObjectType.StartingPoint });

      game = {
        roomId: 'room1',
        board,
        players: [player],
        currPlayer: player,
        mapId: 'map1',
        maxPlayers: 4,
        isLocked: false,
        boardSize: BoardSize.Small,
        isDebug: false,
        gameMode: GameType.Classic,
      } as Game;
    });

    it('should set player isActive to false', () => {
      service.removePlayerFromBoard(player, game);

      expect(player.isActive).toBe(false);
    });

    it('should clear the tile where player was standing', () => {
      const tile = service.findTileFromPosition(player.position, board);

      service.removePlayerFromBoard(player, game);

      expect(tile.player).toBeNull();
    });

    it('should clear the init tile starting point', () => {
      const initTile = service.findTileFromPosition(player.initPosition, board);

      service.removePlayerFromBoard(player, game);

      expect(initTile.items.some(i => i.type === ObjectType.StartingPoint)).toBe(false);
    });
  });

  describe('tileHasitem', () => {
    let board: GameBoard;

    beforeEach(() => {
      board = makeGameBoard(BoardSize.Small, TileType.Sky);
    });

    it('should return true if tile has the specified item', () => {
      const tile = board.tiles[0];
      tile.items.push({ type: ObjectType.Flag });

      const result = service.tileHasitem(ObjectType.Flag, tile);

      expect(result).toBe(true);
    });

    it('should return false if tile does not have the specified item', () => {
      const tile = board.tiles[0];
      tile.items = [];

      const result = service.tileHasitem(ObjectType.Flag, tile);

      expect(result).toBe(false);
    });

    it('should return false if tile has different items', () => {
      const tile = board.tiles[0];
      tile.items = [{ type: ObjectType.StartingPoint }, { type: ObjectType.Shuttle }];

      const result = service.tileHasitem(ObjectType.Flag, tile);

      expect(result).toBe(false);
    });

    it('should return true when item exists among multiple items', () => {
      const tile = board.tiles[0];
      tile.items = [{ type: ObjectType.StartingPoint }, { type: ObjectType.Flag }];

      const result = service.tileHasitem(ObjectType.Flag, tile);

      expect(result).toBe(true);
    });
  });

  describe('isValidFlagDropTile', () => {
    let board: GameBoard;

    beforeEach(() => {
      board = makeGameBoard(BoardSize.Small, TileType.Moon);
    });

    it('should return false if tile is undefined', () => {
      const result = (service as GameService)['isValidFlagDropTile'](undefined);

      expect(result).toBe(false);
    });

    it('should return false if tile type is not terrain (Moon, Ice, Sky)', () => {
      const tile = board.tiles[0];
      tile.type = TileType.Wall;
      tile.player = null;
      tile.items = [];

      const result = (service as GameService)['isValidFlagDropTile'](tile);

      expect(result).toBe(false);
    });

    it('should return false if tile has a player', () => {
      const tile = board.tiles[0];
      tile.type = TileType.Moon;
      tile.player = structuredClone(MOCK_PLAYERS.player1);
      tile.items = [];

      const result = (service as GameService)['isValidFlagDropTile'](tile);

      expect(result).toBe(false);
    });

    it('should return false if tile has items', () => {
      const tile = board.tiles[0];
      tile.type = TileType.Moon;
      tile.player = null;
      tile.items = [{ type: ObjectType.StartingPoint }];

      const result = (service as GameService)['isValidFlagDropTile'](tile);

      expect(result).toBe(false);
    });

    it('should return true for valid Moon tile', () => {
      const tile = board.tiles[0];
      tile.type = TileType.Moon;
      tile.player = null;
      tile.items = [];

      const result = (service as GameService)['isValidFlagDropTile'](tile);

      expect(result).toBe(true);
    });

    it('should return true for valid Ice tile', () => {
      const tile = board.tiles[0];
      tile.type = TileType.Ice;
      tile.player = null;
      tile.items = [];

      const result = (service as GameService)['isValidFlagDropTile'](tile);

      expect(result).toBe(true);
    });

    it('should return true for valid Sky tile', () => {
      const tile = board.tiles[0];
      tile.type = TileType.Sky;
      tile.player = null;
      tile.items = [];

      const result = (service as GameService)['isValidFlagDropTile'](tile);

      expect(result).toBe(true);
    });
  });

  describe('clearTile', () => {
    let board: GameBoard;

    beforeEach(() => {
      board = makeGameBoard(BoardSize.Small, TileType.Sky);
    });

    it('should clear player from tile', () => {
      const position = { x: 1, y: 1 };
      const tile = service.findTileFromPosition(position, board);
      tile.player = structuredClone(MOCK_PLAYERS.player1);

      (service as GameService)['clearTile'](position, board);

      expect(tile.player).toBeNull();
    });

    it('should remove specified item from tile', () => {
      const position = { x: 1, y: 1 };
      const tile = service.findTileFromPosition(position, board);
      tile.items = [{ type: ObjectType.Shuttle }, { type: ObjectType.Flag }];

      (service as GameService)['clearTile'](position, board, ObjectType.Shuttle);

      expect(tile.items.some(i => i.type === ObjectType.Shuttle)).toBe(false);
      expect(tile.items.some(i => i.type === ObjectType.Flag)).toBe(true);
    });

    it('should do nothing if tile not found', () => {
      const position = { x: 999, y: 999 };

      expect(() => (service as GameService)['clearTile'](position, board)).not.toThrow();
    });

    it('should not remove items if itemToRemove is null', () => {
      const position = { x: 1, y: 1 };
      const tile = service.findTileFromPosition(position, board);
      tile.items = [{ type: ObjectType.Shuttle }];

      (service as GameService)['clearTile'](position, board, null);

      expect(tile.items.length).toBe(1);
    });
  });

  describe('addItemOnTile', () => {
    let board: GameBoard;

    beforeEach(() => {
      board = makeGameBoard(BoardSize.Small, TileType.Sky);
    });

    it('should add item to tile', () => {
      const position = { x: 1, y: 1 };
      const item: ObjectItem = { type: ObjectType.Flag };

      (service as GameService)['addItemOnTile'](position, board, item);

      const tile = service.findTileFromPosition(position, board);
      expect(tile.items).toContainEqual(item);
    });

    it('should add item to tile with existing items', () => {
      const position = { x: 1, y: 1 };
      const tile = service.findTileFromPosition(position, board);
      tile.items = [{ type: ObjectType.StartingPoint }];

      const newItem: ObjectItem = { type: ObjectType.Flag };
      (service as GameService)['addItemOnTile'](position, board, newItem);

      expect(tile.items.length).toBe(2);
      expect(tile.items).toContainEqual(newItem);
    });
  });

  describe('drop-in starting points', () => {
    let game: Game;
    const tileAt = (x: number, y: number) => game.board.tiles.find((tile) => tile.position.x === x && tile.position.y === y);

    beforeEach(() => {
      game = { roomId: 'room', board: makeGameBoard(BoardSize.Small, TileType.Moon), players: [] } as unknown as Game;
      (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);
    });

    it('should return the starting points nobody got from initGame', () => {
      tileAt(1, 1).items = [{ type: ObjectType.StartingPoint }];
      tileAt(2, 2).items = [{ type: ObjectType.StartingPoint }];
      const players = [{ ...MOCK_PLAYERS.player1 }];

      const free = service.initGame(players, game.board);

      expect(free.length).toBe(1);
      expect([players[0].initPosition, free[0]]).toEqual(expect.arrayContaining([{ x: 1, y: 1 }, { x: 2, y: 2 }]));
    });

    it('should release a starting point once', () => {
      const leaver = { initPosition: { x: 3, y: 3 } } as Player;
      service.releaseStartingPoint(game, leaver);
      service.releaseStartingPoint(game, leaver);
      expect(game.freeStartingPoints).toEqual([{ x: 3, y: 3 }]);
    });

    it('should not release anything for a player without a starting point', () => {
      service.releaseStartingPoint(game, {} as Player);
      expect(game.freeStartingPoints).toBeUndefined();
    });

    it('should fall back to the nearest free tile from the center when no starting point is free', () => {
      const newcomer = {} as Player;
      expect(service.placeDroppedInPlayer(game, newcomer)).toBe(true);
      expect(newcomer.position).toEqual({ x: 5, y: 5 });
      expect(newcomer.initPosition).toEqual({ x: 5, y: 5 });
      expect(tileAt(5, 5).player).toBe(newcomer);
    });

    it('should report a board with no free tile', () => {
      game.board.tiles.forEach((tile) => (tile.player = {} as Player));
      expect(service.placeDroppedInPlayer(game, {} as Player)).toBe(false);
    });
  });

});
