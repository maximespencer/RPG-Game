/* eslint-disable max-lines */
import { TestBed } from '@angular/core/testing';
import { TurnPhase } from '@app/enums/turn-phases.enum';
import { GameBoardStateService } from '@app/services/game-board-state/game-board-state.service';
import { PlayerStateService } from '@app/services/player-state/player-state.service';
import { TurnStateService } from '@app/services/turn-state/turn-state.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { MoveType } from '@common/enums/move-type.enum';
import { Team } from '@common/enums/team.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { mockPlayers as testPlayers } from '@common/mocks/player-mocks';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { gameTile } from 'src/test-utils/tile-no-item-generator.function.test-utils';
import { GameStateFacadeService } from './game-state-facade.service';
import { ObjectType } from '@common/enums/object-type.enum';
import { SPACESHIP_BONUS } from '@app/consts/spaceship-bonus.consts';

describe('GameStateFacadeService', () => {
  let service: GameStateFacadeService;
  let mockBoardState: jasmine.SpyObj<GameBoardStateService>;
  let mockPlayerState: jasmine.SpyObj<PlayerStateService>;
  let mockTurnState: jasmine.SpyObj<TurnStateService>;

  const mockPlayer1: Player = testPlayers[0];
  const mockPlayer2: Player = testPlayers[1];

  const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Moon);

  const mockGame: Game = {
    roomId: '123',
    players: [mockPlayer1, mockPlayer2],
    mapId: '456',
    maxPlayers: 2,
    isLocked: true,
    board: mockBoard,
    boardSize: BoardSize.Small,
    isDebug: false,
    gameMode: GameType.Classic,
  };

  beforeEach(() => {

    mockBoardState = jasmine.createSpyObj('GameBoardStateService', [
      'updateBoard',
    ]);

    mockPlayerState = jasmine.createSpyObj('PlayerStateService', [
      'initializeMyPlayer',
      'setPlayers',
      'findPlayerInList',
      'setTeams',
      'setCurrentPlayer',
      'setNextPlayer',
      'updatePlayerPosition',
      'updatePlayersAfterCombat',
      'splitPlayersInTeams',
      'updatePlayerAfterSanctuary',
    ]);

    mockTurnState = jasmine.createSpyObj('TurnStateService', [
      'setMaxActions',
      'setMaxMoves',
      'setActionMode',
      'setTurnPhase',
      'setIsMyTurn',
      'startMyTurn',
      'endTurn',
      'decreaseActionsRemaining',
      'increaseActionsRemaining',
    ]);

    TestBed.configureTestingModule({
      providers: [
        GameStateFacadeService,
        { provide: GameBoardStateService, useValue: mockBoardState },
        { provide: PlayerStateService, useValue: mockPlayerState },
        { provide: TurnStateService, useValue: mockTurnState },
      ]
    });
    service = TestBed.inject(GameStateFacadeService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('getters', () => {
    it('should get gameModeValue', () => {
      service['gameModeValue'] = GameType.Ctf;
      expect(service.gameMode).toBe(GameType.Ctf);
    });

    it('should get debugModeValue', () => {
      expect(service.isDebugMode).toBeFalse();

      service['isDebugModeSubject'].next(true);
      expect(service.isDebugMode).toBeTrue();
    });

    it('should get myPlayer', () => {
      const mockPlayer = mockPlayer1;
      Object.defineProperty(mockPlayerState, 'myPlayer', {
        get: () => mockPlayer1,
      });
      expect(service.myPlayer).toEqual(mockPlayer);
    });

    it('should get currenPlayer', () => {
      const mockPlayer = mockPlayer2;
      mockPlayerState.currentPlayer = mockPlayer;
      expect(service.currentPlayer).toEqual(mockPlayer);
    });

    it('should get nextPlayer', () => {
      const mockPlayer = mockPlayer1;
      mockPlayerState.nextPlayer = mockPlayer;
      expect(service.nextPlayer).toEqual(mockPlayer);
    });

    it('should get players', () => {
      const mockPlayers = [mockPlayer1, mockPlayer2];
      Object.defineProperty(mockPlayerState, 'players', {
        get: () => mockPlayers,
      });
      expect(service.players).toEqual(jasmine.objectContaining(mockPlayers));
    });

    it('should get if my player is organizer', () => {
      Object.defineProperty(mockPlayerState, 'isOrganizer', {
        get: () => true,
      });
      expect(service.isOrganizer).toBeTrue();
    });

    it('should get teams', () => {
      const mockTeams: TeamInfo[] = [
        { name: Team.TeamA, members: [mockPlayer1] },
        { name: Team.TeamB, members: [mockPlayer2] },
      ];

      Object.defineProperty(mockPlayerState, 'teams', {
        get: () => mockTeams,
      });

      expect(service.teams).toEqual(jasmine.objectContaining(mockTeams));
    });

    it('should get the board', () => {
      Object.defineProperty(mockBoardState, 'currentBoard', {
        get: () => mockBoard,
      });
      expect(service.currentBoard).toEqual(mockBoard);
    });

    it('should get board size', () => {
      mockBoardState.boardSize = BoardSize.Medium;
      expect(service.boardSize).toEqual(BoardSize.Medium);
    });

    it('should get isMyTurn value', () => {
      mockTurnState.isMyTurn = true;
      expect(service.isMyTurn).toBeTrue();
    });

    it('should get the turn phase', () => {
      mockTurnState.turnPhase = TurnPhase.Transition;
      expect(service.turnPhase).toEqual(TurnPhase.Transition);

      mockTurnState.turnPhase = TurnPhase.Turn;
      expect(service.turnPhase).toEqual(TurnPhase.Turn);
    });

    it('should get number of remaining moves', () => {
      const nMoves = 4;
      mockTurnState.nMovesRemaining = nMoves;
      expect(service.movesRemaining).toEqual(nMoves);
    });

    it('should get isAction', () => {
      mockTurnState.isActionMode = true;
      expect(service.isActionMode).toBeTrue();
    });

    it('should number of remaining actions', () => {
      const nActions = 1;
      mockTurnState.nActionsRemaining = nActions;
      expect(service.nActionsRemaining).toEqual(nActions);
    });
  });

  describe('initializeMyPlayer', () => {
    it('should call initializeMyPlayer from playerStateService', () => {
      mockPlayerState.initializeMyPlayer.and.returnValue();
      service.initializeMyPlayer(mockPlayer1);
      expect(mockPlayerState.initializeMyPlayer).toHaveBeenCalledWith(mockPlayer1);
    });
  });

  describe('initGame', () => {

    const mockTeams: TeamInfo[] = [
      { name: Team.TeamA, members: [mockPlayer1] },
      { name: Team.TeamB, members: [mockPlayer2] },
    ];
    const game = { ...mockGame, teams: mockTeams, currPlayer: mockPlayer2 };


    beforeEach(() => {
      Object.defineProperty(mockPlayerState, 'myPlayer', {
        get: () => mockPlayer1,
      });

      mockBoardState.updateBoard.and.returnValue();

      mockPlayerState.setPlayers.and.returnValue();
      mockPlayerState.findPlayerInList.and.returnValue(mockPlayer1);
      mockPlayerState.initializeMyPlayer.and.returnValue();
      mockPlayerState.setTeams.and.returnValue();
      mockPlayerState.setCurrentPlayer.and.returnValue();

      mockTurnState.setMaxActions.and.returnValue();
      mockTurnState.setMaxMoves.and.returnValue();
    });

    it('should initialize myPlayer only if found in players list', () => {
      mockPlayerState.findPlayerInList.and.returnValue(mockPlayer1);
    
      service.initGame({ ...mockGame, teams: [], currPlayer: undefined });
    
      expect(mockPlayerState.initializeMyPlayer).toHaveBeenCalledWith(mockPlayer1);
    });
    
    it('should not initialize myPlayer if not found in players list', () => {
      mockPlayerState.findPlayerInList.and.returnValue(undefined);
    
      service.initGame({ ...mockGame, teams: [], currPlayer: undefined });
    
      expect(mockPlayerState.initializeMyPlayer).not.toHaveBeenCalled();
    });
    
    it('should call setCurrentPlayer when game.currPlayer exists', () => {
      service.initGame({ ...mockGame, currPlayer: mockPlayer2 });
    
      expect(mockPlayerState.setCurrentPlayer).toHaveBeenCalledWith(mockPlayer2);
    });
    

    it('should set boardSize, roomId, board, gameMode and debug mode', () => {
      service.initGame(game);

      expect(service.boardSize).toEqual(game.boardSize);
      expect(service.roomId).toEqual(game.roomId);
      expect(mockBoardState.updateBoard).toHaveBeenCalledWith(game.board);
      expect(service.gameMode).toEqual(game.gameMode);
      expect(service.isDebugMode).toBeFalse();
    });

    it('should set players, myPlayer, teams and currentPlayer', () => {
      service.initGame(game);

      expect(mockPlayerState.setPlayers).toHaveBeenCalledWith(game.players);
      expect(mockPlayerState.initializeMyPlayer).toHaveBeenCalledWith(mockPlayer1);
      expect(mockPlayerState.setTeams).toHaveBeenCalledWith(game.teams);
      expect(mockPlayerState.setCurrentPlayer).toHaveBeenCalledWith(game.currPlayer);
    });

    it('it should set maxActions, maxMoves and nMoves', () => {
      service.initGame(game);

      expect(mockTurnState.setMaxActions).toHaveBeenCalledWith(game.gameMode);
      expect(mockTurnState.setMaxMoves).toHaveBeenCalledWith(service.myPlayer.character.bonusPlus2);
    });
  });

  describe('toggleDebugMode', () => {
    it('should reverse debug mode', () => {
      service['isDebugModeSubject'].next(false);
      service.toggleDebugMode();

      expect(service.isDebugMode).toBeTrue();
    });

    it('should toggle debug mode and return new state', () => {
      service['isDebugModeSubject'].next(false);
    
      const result = service.toggleDebugMode();
    
      expect(result).toBeTrue();
      expect(service.isDebugMode).toBeTrue();
    });

  });

  describe('setNextTurn', () => {

    beforeEach(() => {
      Object.defineProperty(mockPlayerState, 'myPlayer', {
        get: () => mockPlayer1,
      });
    });

    it('should call setNextPlayer and set turn phase to Transition', () => {

      service.setNextTurn(mockPlayer2);

      expect(mockPlayerState.setNextPlayer).toHaveBeenCalledWith(mockPlayer2);
      expect(mockTurnState.setTurnPhase).toHaveBeenCalledWith(TurnPhase.Transition);
    });

    it('should set turnPhase to Transition and isMyTurn to false', () => {
      service.setNextTurn(mockPlayer2);
    
      expect(mockTurnState.setTurnPhase).toHaveBeenCalledWith(TurnPhase.Transition);
      expect(mockTurnState.setIsMyTurn).toHaveBeenCalledWith(false);
    });

  });

  describe('startTurn', () => {
    it('should set currentPlayer to nextPlayer and set turn phase to Turn', () => {
      mockPlayerState.nextPlayer = mockPlayer2;
      mockTurnState.isMyTurn = false;
      Object.defineProperty(mockPlayerState, 'myPlayer', {
        get: () => mockPlayer2,
      });

      service.startTurn();

      expect(mockPlayerState.setCurrentPlayer).toHaveBeenCalledWith(mockPlayer2);
      expect(mockTurnState.setTurnPhase).toHaveBeenCalledWith(TurnPhase.Turn);
    });

    it('should not proceed when nextPlayer is undefined', () => {
      mockPlayerState.nextPlayer = undefined;
    
      service.startTurn();
    
      expect(mockPlayerState.setCurrentPlayer).not.toHaveBeenCalled();
      expect(mockTurnState.setIsMyTurn).not.toHaveBeenCalled();
    });

    it('should call startMyTurn if it is my turn', () => {
      mockPlayerState.nextPlayer = mockPlayer2;
      mockTurnState.isMyTurn = false;
      Object.defineProperty(mockPlayerState, 'myPlayer', {
        get: () => mockPlayer2,
      });

      service.startTurn();

      expect(mockTurnState.startMyTurn).toHaveBeenCalled();
    });

    it('should not call startMyTurn if it is not my turn', () => {
      mockPlayerState.nextPlayer = mockPlayer2;
      mockTurnState.isMyTurn = false;
      Object.defineProperty(mockPlayerState, 'myPlayer', {
        get: () => mockPlayer1,
      });

      service.startTurn();

      expect(mockTurnState.startMyTurn).not.toHaveBeenCalled();
    });

    it('should not set currentPlayer if nextPlayer is undefined', () => {
      mockPlayerState.nextPlayer = undefined;
      mockTurnState.isMyTurn = false;

      service.startTurn();

      expect(mockPlayerState.setCurrentPlayer).not.toHaveBeenCalled();
    });
  });

  describe('endTurn', () => {
    it('should call endTurn from turnState', () => {
      service.endTurn();

      expect(mockTurnState.endTurn).toHaveBeenCalled();
    });
  });

  describe('shouldTurnEnd', () => {
    let accessibleTiles: GameTile[] = [];

    beforeEach(() => {
      accessibleTiles = [];
    });

    it('should return false if moves are left', () => {
      mockTurnState.isMyTurn = true;
      service['isDebugModeSubject'].next(false);
    
      const result = service.shouldTurnEnd([{} as GameTile]);
    
      expect(result).toBeFalse();
    });

    it('should return true if all turn ending conditions are met', () => {
      mockTurnState.isMyTurn = true;
      service['isDebugModeSubject'].next(false);

      expect(service.shouldTurnEnd(accessibleTiles)).toBeTrue();
    });

    it('should return false if it is not my turn', () => {
      mockTurnState.isMyTurn = false;
      service['isDebugModeSubject'].next(false);

      expect(service.shouldTurnEnd(accessibleTiles)).toBeFalse();
    });

    it('should return false if debug mode is on', () => {
      mockTurnState.isMyTurn = true;
      service['isDebugModeSubject'].next(true);

      expect(service.shouldTurnEnd(accessibleTiles)).toBeFalse();
    });

    it('should return false if there are moves left', () => {
      mockTurnState.isMyTurn = true;
      service['isDebugModeSubject'].next(false);
      accessibleTiles.push(gameTile(1, 1, TileType.Moon));

      expect(service.shouldTurnEnd(accessibleTiles)).toBeFalse();
    });
  });

  describe('updateAfterMove', () => {
    const newPosition: Vec2 = { x: 2, y: 3 };
    const newBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Moon);
    const nMoves = 3;
    const moveCalculator = jasmine.createSpy('moveCalculator').and.returnValue(nMoves);

    beforeEach(() => {
      mockPlayerState.currentPlayer = mockPlayer1;
      mockTurnState.isMyTurn = true;
      mockTurnState.nMovesRemaining = nMoves + 1;
    });

    it('should set spaceshipBonusMoves when moveType is BoardedSpaceship', () => {
      mockTurnState.isMyTurn = true;
    
      service.updateAfterMove(mockBoard, { x: 0, y: 0 }, MoveType.BoardedSpaceship, jasmine.createSpy());
    
      expect(mockTurnState.spaceshipBonusMoves).toBe(SPACESHIP_BONUS);
    });

    it('should update player position if currentPlayer exists', () => {
      service.updateAfterMove(newBoard, newPosition, MoveType.ArrowMove, moveCalculator);

      expect(mockPlayerState.updatePlayerPosition).toHaveBeenCalledWith(mockPlayer1.playerId, newPosition);
    });

    it('should update board', () => {
      service.updateAfterMove(newBoard, newPosition, MoveType.ArrowMove, moveCalculator);

      expect(mockBoardState.updateBoard).toHaveBeenCalledWith(newBoard);
    });

    it('should calculate and set new move count if it is my turn', () => {
      service.updateAfterMove(newBoard, newPosition, MoveType.ArrowMove, moveCalculator);

      expect(moveCalculator).toHaveBeenCalledWith(nMoves + 1, newPosition, newBoard.tiles);
    });

    it('should calculate and set new move count if move is not a debug jump', () => {
      mockTurnState.isMyTurn = true;
      mockPlayerState.currentPlayer = mockPlayer1;

      service.updateAfterMove(newBoard, newPosition, MoveType.ArrowMove, moveCalculator);

      expect(moveCalculator).toHaveBeenCalledWith(nMoves + 1, newPosition, newBoard.tiles);
    });
  });

  describe('updateAfterCombat', () => {
    const newBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Moon);
    const updatedPlayers: Player[] = [mockPlayer1, mockPlayer2];

    it('should update board and players', () => {
      service.updateAfterCombat(newBoard, updatedPlayers);

      expect(mockBoardState.updateBoard).toHaveBeenCalledWith(newBoard);
      expect(mockPlayerState.updatePlayersAfterCombat).toHaveBeenCalledWith(updatedPlayers);
    });
  });

  describe('decreaseAction', () => {
    it('should call decreaseActionsRemaining', () => {
      service.decreaseAction();

      expect(mockTurnState.decreaseActionsRemaining).toHaveBeenCalled();
    });
  });

  describe('increaseAction', () => {
    it('should call increaseActionsRemaining', () => {
      service.increaseAction();

      expect(mockTurnState.increaseActionsRemaining).toHaveBeenCalled();
    });
  });

  describe('splitPlayerInTeams', () => {
    it('should call splitPlayersInTeams if game mode is Ctf', () => {
      service['gameModeValue'] = GameType.Ctf;

      service.splitPlayerInTeams();

      expect(mockPlayerState.splitPlayersInTeams).toHaveBeenCalled();
    });

    it('should not call splitPlayersInTeams if game mode is not Ctf', () => {
      service['gameModeValue'] = GameType.Classic;

      service.splitPlayerInTeams();

      expect(mockPlayerState.splitPlayersInTeams).not.toHaveBeenCalled();
    });
  });

  describe('setPlayers', () => {
    it('should call setPlayers from playerState', () => {
      const players = [mockPlayer1, mockPlayer2];

      service.setPlayers(players);

      expect(mockPlayerState.setPlayers).toHaveBeenCalledWith(players);
    });
  });

  describe('updateBoard', () => {
    it('should call updateBoard from boardState', () => {
      service.updateBoard(mockBoard);

      expect(mockBoardState.updateBoard).toHaveBeenCalledWith(mockBoard);
    });
  });

  describe('updateDebugMode', () => {
    it('should update debug mode to given bool', () => {
      service.updateDebugMode(true);

      expect(service.isDebugMode).toBeTrue();
    });
  });

  describe('setActionMode', () => {
    it('should call setActionMode from turnState', () => {
      service.setActionMode(true);

      expect(mockTurnState.setActionMode).toHaveBeenCalledWith(true);
    });
  });

  describe('updatePlayerAfterSanctuary', () => {
    it('should call updatePlayerAfterSanctuary from playerStateService', () => {
      const mockPlayer = { ...mockPlayer1, nLifePoints: 42 };

      service.updatePlayerAfterSanctuary(mockPlayer);

      expect(mockPlayerState.updatePlayerAfterSanctuary)
        .toHaveBeenCalledWith(mockPlayer);
    });
  });

  describe('resetGameState', () => {
    it('should reset turn phase, isMyTurn and actionMode', () => {
      service.resetGameState();
  
      expect(mockTurnState.setTurnPhase).toHaveBeenCalledWith(TurnPhase.Transition);
      expect(mockTurnState.setIsMyTurn).toHaveBeenCalledWith(false);
      expect(mockTurnState.setActionMode).toHaveBeenCalledWith(false);
    });
  });

  describe('isOnSpaceShip', () => {

    beforeEach(() => {
      Object.defineProperty(mockPlayerState, 'myPlayer', {
        get: () => ({ ...mockPlayer1, position: { x: 1, y: 1 } }),
        configurable: true
      });
  
      Object.defineProperty(mockBoardState, 'currentBoard', {
        get: () => mockBoard,
        configurable: true
      });
    });
  
    it('should return false if board has no tiles', () => {
      Object.defineProperty(mockBoardState, 'currentBoard', {
        get: () => ({ tiles: undefined }) as unknown as GameBoard,
        configurable: true
      });
  
      expect(service.isOnSpaceShip()).toBeFalse();
    });
  
    it('should return false if no tile matches player position', () => {
      const board = { tiles: [] } as unknown as GameBoard;
  
      Object.defineProperty(mockBoardState, 'currentBoard', {
        get: () => board,
        configurable: true
      });
  
      expect(service.isOnSpaceShip()).toBeFalse();
    });
  
    it('should return false if current tile does not contain a Shuttle item', () => {
      mockBoard.tiles = [
        { position: { x: 1, y: 1 }, type: TileType.Moon, items: [] } as GameTile
      ];
  
      expect(service.isOnSpaceShip()).toBeFalse();
    });
  
    it('should return true if current tile contains a Shuttle item', () => {
      mockBoard.tiles = [
        { 
          position: { x: 1, y: 1 },
          type: TileType.Moon,
          items: [{ type: ObjectType.Shuttle }]
        } as GameTile
      ];
  
      expect(service.isOnSpaceShip()).toBeTrue();
    });
  });
});
