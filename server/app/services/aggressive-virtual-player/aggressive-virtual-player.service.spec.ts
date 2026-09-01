/* eslint-disable max-lines */
import { VirtualPlayerUtilitiesService } from '@app/services/virtual-player-utilities/virtual-player-utilities.service';
import { GameType } from '@common/enums/game-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { AggressiveVirtualPlayerService } from './aggressive-virtual-player.service';

describe('AggressiveVirtualPlayerService', () => {
    let service: AggressiveVirtualPlayerService;
    let mockUtilsService: VirtualPlayerUtilitiesService;

    const mockMaxMoves = 6;
    const mockIdleAction = { type: 'idle' };
    const mockMoveAction = { type: 'move' };
    const mockCombatAction = { type: 'combat' };
    const mockPosition = { x: 5, y: 5 };
    const mockEnemyPosition = { x: 8, y: 8 };
    const mockFlagPosition = { x: 10, y: 10 };
    const mockBasePosition = { x: 0, y: 0 };
    const mockAdjacentPosition = { x: 5, y: 6 };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AggressiveVirtualPlayerService,
                {
                    provide: VirtualPlayerUtilitiesService,
                    useValue: {
                        idle: jest.fn().mockReturnValue(mockIdleAction),
                        moveTowards: jest.fn().mockReturnValue(mockMoveAction),
                        createCombatDecision: jest.fn().mockReturnValue(mockCombatAction),
                        findClosestEnemyByCost: jest.fn(),
                        findFlagTile: jest.fn(),
                        findFlagCarrier: jest.fn(),
                        findAdjacentEnemy: jest.fn(),
                        findActiveEnemies: jest.fn(),
                        findEnemyOnPosition: jest.fn(),
                        findClosestEnemyToPosition: jest.fn(),
                        isAdjacent: jest.fn(),
                    },
                },
            ],
        }).compile();

        service = module.get<AggressiveVirtualPlayerService>(AggressiveVirtualPlayerService);
        mockUtilsService = module.get<VirtualPlayerUtilitiesService>(VirtualPlayerUtilitiesService);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('decide', () => {
        it('should delegate to decideCtf for CTF game mode', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = { position: mockPosition } as VirtualPlayer;

            // To spy on internal and private method during testing
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const decideCtfSpy = jest.spyOn(service as any, 'decideCtf').mockReturnValue(mockMoveAction);

            const result = service.decide(mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockMoveAction);
            expect(decideCtfSpy).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockMaxMoves, true);
        });

        it('should delegate to decideClassic for non-CTF game mode', () => {
            const mockGame = { gameMode: GameType.Classic } as Game;
            const mockVirtualPlayer = { position: mockPosition } as VirtualPlayer;

            // To spy on internal and private method during testing
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const decideClassicSpy = jest.spyOn(service as any, 'decideClassic').mockReturnValue(mockMoveAction);

            const result = service.decide(mockGame, mockVirtualPlayer, mockMaxMoves, false);

            expect(result).toEqual(mockMoveAction);
            expect(decideClassicSpy).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockMaxMoves, false);
        });
    });

    describe('decideClassic', () => {
        it('should attack adjacent enemy when found and has action', () => {
            const mockGame = { gameMode: GameType.Classic } as Game;
            const mockVirtualPlayer = { position: mockPosition } as VirtualPlayer;
            const mockAdjacentEnemy = { position: mockAdjacentPosition } as Player;

            (mockUtilsService.findAdjacentEnemy as jest.Mock).mockReturnValue(mockAdjacentEnemy);

            const result = service['decideClassic'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockCombatAction);
            expect(mockUtilsService.findAdjacentEnemy).toHaveBeenCalledWith(mockGame, mockVirtualPlayer);
            expect(mockUtilsService.createCombatDecision).toHaveBeenCalledWith(mockVirtualPlayer, mockAdjacentEnemy);
        });

        it('should not attack adjacent enemy when hasAction is false', () => {
            const mockGame = { gameMode: GameType.Classic } as Game;
            const mockVirtualPlayer = { position: mockPosition } as VirtualPlayer;
            const mockAdjacentEnemy = { position: mockAdjacentPosition } as Player;
            const mockClosestEnemy = { position: mockEnemyPosition };

            (mockUtilsService.findAdjacentEnemy as jest.Mock).mockReturnValue(mockAdjacentEnemy);
            (mockUtilsService.findClosestEnemyByCost as jest.Mock).mockReturnValue(mockClosestEnemy);

            const result = service['decideClassic'](mockGame, mockVirtualPlayer, mockMaxMoves, false);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.createCombatDecision).not.toHaveBeenCalled();
            expect(mockUtilsService.moveTowards).toHaveBeenCalled();
        });

        it('should move towards closest enemy when no adjacent enemy', () => {
            const mockGame = { gameMode: GameType.Classic } as Game;
            const mockVirtualPlayer = { position: mockPosition } as VirtualPlayer;
            const mockEnemy = { position: mockEnemyPosition };

            (mockUtilsService.findAdjacentEnemy as jest.Mock).mockReturnValue(null);
            (mockUtilsService.findClosestEnemyByCost as jest.Mock).mockReturnValue(mockEnemy);

            const result = service['decideClassic'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.findClosestEnemyByCost).toHaveBeenCalledWith(mockGame, mockVirtualPlayer);
            expect(mockUtilsService.moveTowards).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockEnemyPosition, {
                maxMoves: mockMaxMoves,
                hasAction: true,
                wantsFlagPickup: false,
            });
        });

        it('should return idle when no enemy is found', () => {
            const mockGame = { gameMode: GameType.Classic } as Game;
            const mockVirtualPlayer = { position: mockPosition } as VirtualPlayer;

            (mockUtilsService.findAdjacentEnemy as jest.Mock).mockReturnValue(null);
            (mockUtilsService.findClosestEnemyByCost as jest.Mock).mockReturnValue(null);

            const result = service['decideClassic'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockIdleAction);
            expect(mockUtilsService.idle).toHaveBeenCalled();
        });

        it('should return idle when enemy has no position', () => {
            const mockGame = { gameMode: GameType.Classic } as Game;
            const mockVirtualPlayer = { position: mockPosition } as VirtualPlayer;
            const mockEnemy = { position: null };

            (mockUtilsService.findAdjacentEnemy as jest.Mock).mockReturnValue(null);
            (mockUtilsService.findClosestEnemyByCost as jest.Mock).mockReturnValue(mockEnemy);

            const result = service['decideClassic'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockIdleAction);
            expect(mockUtilsService.idle).toHaveBeenCalled();
        });

        it('should return idle when virtual player has no position', () => {
            const mockGame = { gameMode: GameType.Classic } as Game;
            const mockVirtualPlayer = { position: null } as VirtualPlayer;
            const mockEnemy = { position: mockEnemyPosition };

            (mockUtilsService.findAdjacentEnemy as jest.Mock).mockReturnValue(null);
            (mockUtilsService.findClosestEnemyByCost as jest.Mock).mockReturnValue(mockEnemy);

            const result = service['decideClassic'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockIdleAction);
            expect(mockUtilsService.idle).toHaveBeenCalled();
        });
    });

    describe('decideCtf', () => {
        it('should return idle when virtual player has no position', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = { position: null } as VirtualPlayer;

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockIdleAction);
            expect(mockUtilsService.idle).toHaveBeenCalled();
        });

        it('should handle carrying flag scenario', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: true,
                initPosition: mockBasePosition,
            } as VirtualPlayer;

            (mockUtilsService.findEnemyOnPosition as jest.Mock).mockReturnValue(null);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.moveTowards).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockBasePosition, {
                maxMoves: mockMaxMoves,
                hasAction: true,
                wantsFlagPickup: false,
            });
        });

        it('should move to flag when no one is carrying it', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: false,
            } as VirtualPlayer;

            (mockUtilsService.findFlagCarrier as jest.Mock).mockReturnValue(null);
            (mockUtilsService.findFlagTile as jest.Mock).mockReturnValue(mockFlagPosition);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, false);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.moveTowards).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockFlagPosition, {
                maxMoves: mockMaxMoves,
                hasAction: false,
                wantsFlagPickup: true,
            });
        });

        it('should return idle when carrier exists but has no position', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: false,
            } as VirtualPlayer;
            const mockCarrier = { position: null };

            (mockUtilsService.findFlagCarrier as jest.Mock).mockReturnValue(mockCarrier);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, false);

            expect(result).toEqual(mockIdleAction);
            expect(mockUtilsService.idle).toHaveBeenCalled();
        });
    });

    describe('handleCarryingFlag', () => {
        it('should return idle when base position is not defined', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: true,
                initPosition: null,
            } as VirtualPlayer;

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockIdleAction);
            expect(mockUtilsService.idle).toHaveBeenCalled();
        });

        it('should attack enemy on base when adjacent and has action', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: true,
                initPosition: mockBasePosition,
            } as VirtualPlayer;
            const mockEnemyOnBase = { position: mockAdjacentPosition } as Player;

            (mockUtilsService.findEnemyOnPosition as jest.Mock).mockReturnValue(mockEnemyOnBase);
            (mockUtilsService.isAdjacent as jest.Mock).mockReturnValue(true);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockCombatAction);
            expect(mockUtilsService.findEnemyOnPosition).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockBasePosition);
            expect(mockUtilsService.isAdjacent).toHaveBeenCalledWith(mockPosition, mockAdjacentPosition);
            expect(mockUtilsService.createCombatDecision).toHaveBeenCalledWith(mockVirtualPlayer, mockEnemyOnBase);
        });

        it('should move to base when enemy on base is not adjacent', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: true,
                initPosition: mockBasePosition,
            } as VirtualPlayer;
            const mockEnemyOnBase = { position: mockEnemyPosition } as Player;

            (mockUtilsService.findEnemyOnPosition as jest.Mock).mockReturnValue(mockEnemyOnBase);
            (mockUtilsService.isAdjacent as jest.Mock).mockReturnValue(false);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.moveTowards).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockBasePosition, {
                maxMoves: mockMaxMoves,
                hasAction: true,
                wantsFlagPickup: false,
            });
        });

        it('should move to base when enemy on base but has no action', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: true,
                initPosition: mockBasePosition,
            } as VirtualPlayer;
            const mockEnemyOnBase = { position: mockAdjacentPosition } as Player;

            (mockUtilsService.findEnemyOnPosition as jest.Mock).mockReturnValue(mockEnemyOnBase);
            (mockUtilsService.isAdjacent as jest.Mock).mockReturnValue(true);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, false);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.createCombatDecision).not.toHaveBeenCalled();
        });

        it('should move to base when no enemy on base', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: true,
                initPosition: mockBasePosition,
            } as VirtualPlayer;

            (mockUtilsService.findEnemyOnPosition as jest.Mock).mockReturnValue(null);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.moveTowards).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockBasePosition, {
                maxMoves: mockMaxMoves,
                hasAction: true,
                wantsFlagPickup: false,
            });
        });
    });

    describe('handleFlagOnGround', () => {
        it('should return idle when flag position is not found', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: false,
            } as VirtualPlayer;

            (mockUtilsService.findFlagCarrier as jest.Mock).mockReturnValue(null);
            (mockUtilsService.findFlagTile as jest.Mock).mockReturnValue(null);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockIdleAction);
            expect(mockUtilsService.idle).toHaveBeenCalled();
        });
    });

    describe('handleEnemyCarrier', () => {
        it('should attack enemy carrier when adjacent and has action', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: false,
                playerId: 'player1',
            } as VirtualPlayer;
            const mockEnemyCarrier = { position: mockAdjacentPosition, playerId: 'enemy1' } as Player;

            (mockUtilsService.findFlagCarrier as jest.Mock).mockReturnValue(mockEnemyCarrier);
            (mockUtilsService.findActiveEnemies as jest.Mock).mockReturnValue([mockEnemyCarrier]);
            (mockUtilsService.isAdjacent as jest.Mock).mockReturnValue(true);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockCombatAction);
            expect(mockUtilsService.createCombatDecision).toHaveBeenCalledWith(mockVirtualPlayer, mockEnemyCarrier);
        });

        it('should move towards enemy carrier when not adjacent', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: false,
                playerId: 'player1',
            } as VirtualPlayer;
            const mockEnemyCarrier = { position: mockEnemyPosition, playerId: 'enemy1' } as Player;

            (mockUtilsService.findFlagCarrier as jest.Mock).mockReturnValue(mockEnemyCarrier);
            (mockUtilsService.findActiveEnemies as jest.Mock).mockReturnValue([mockEnemyCarrier]);
            (mockUtilsService.isAdjacent as jest.Mock).mockReturnValue(false);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.moveTowards).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockEnemyPosition, {
                maxMoves: mockMaxMoves,
                hasAction: true,
                wantsFlagPickup: false,
            });
        });

        it('should move towards enemy carrier when adjacent but has no action', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: false,
                playerId: 'player1',
            } as VirtualPlayer;
            const mockEnemyCarrier = { position: mockAdjacentPosition, playerId: 'enemy1' } as Player;

            (mockUtilsService.findFlagCarrier as jest.Mock).mockReturnValue(mockEnemyCarrier);
            (mockUtilsService.findActiveEnemies as jest.Mock).mockReturnValue([mockEnemyCarrier]);
            (mockUtilsService.isAdjacent as jest.Mock).mockReturnValue(true);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, false);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.createCombatDecision).not.toHaveBeenCalled();
            expect(mockUtilsService.moveTowards).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockAdjacentPosition, {
                maxMoves: mockMaxMoves,
                hasAction: false,
                wantsFlagPickup: false,
            });
        });
    });

    describe('handleAllyCarrier', () => {
        it('should attack closest enemy to ally when adjacent and has action', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: false,
                playerId: 'player1',
            } as VirtualPlayer;
            const mockAllyCarrier = { position: mockFlagPosition, playerId: 'ally1' } as Player;
            const mockClosestEnemy = { position: mockAdjacentPosition, playerId: 'enemy1' } as Player;

            (mockUtilsService.findFlagCarrier as jest.Mock).mockReturnValue(mockAllyCarrier);
            (mockUtilsService.findActiveEnemies as jest.Mock).mockReturnValue([]);
            (mockUtilsService.findClosestEnemyToPosition as jest.Mock).mockReturnValue(mockClosestEnemy);
            (mockUtilsService.isAdjacent as jest.Mock).mockReturnValue(true);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockCombatAction);
            expect(mockUtilsService.findClosestEnemyToPosition).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockFlagPosition);
            expect(mockUtilsService.createCombatDecision).toHaveBeenCalledWith(mockVirtualPlayer, mockClosestEnemy);
        });

        it('should move towards closest enemy when not adjacent', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: false,
                playerId: 'player1',
            } as VirtualPlayer;
            const mockAllyCarrier = { position: mockFlagPosition, playerId: 'ally1' } as Player;
            const mockClosestEnemy = { position: mockEnemyPosition, playerId: 'enemy1' } as Player;

            (mockUtilsService.findFlagCarrier as jest.Mock).mockReturnValue(mockAllyCarrier);
            (mockUtilsService.findActiveEnemies as jest.Mock).mockReturnValue([]);
            (mockUtilsService.findClosestEnemyToPosition as jest.Mock).mockReturnValue(mockClosestEnemy);
            (mockUtilsService.isAdjacent as jest.Mock).mockReturnValue(false);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.moveTowards).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockEnemyPosition, {
                maxMoves: mockMaxMoves,
                hasAction: true,
                wantsFlagPickup: false,
            });
        });

        it('should move towards closest enemy when adjacent but has no action', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: false,
                playerId: 'player1',
            } as VirtualPlayer;
            const mockAllyCarrier = { position: mockFlagPosition, playerId: 'ally1' } as Player;
            const mockClosestEnemy = { position: mockAdjacentPosition, playerId: 'enemy1' } as Player;

            (mockUtilsService.findFlagCarrier as jest.Mock).mockReturnValue(mockAllyCarrier);
            (mockUtilsService.findActiveEnemies as jest.Mock).mockReturnValue([]);
            (mockUtilsService.findClosestEnemyToPosition as jest.Mock).mockReturnValue(mockClosestEnemy);
            (mockUtilsService.isAdjacent as jest.Mock).mockReturnValue(true);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, false);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.createCombatDecision).not.toHaveBeenCalled();
        });

        it('should move towards ally carrier when no closest enemy found', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: false,
                playerId: 'player1',
            } as VirtualPlayer;
            const mockAllyCarrier = { position: mockFlagPosition, playerId: 'ally1' } as Player;

            (mockUtilsService.findFlagCarrier as jest.Mock).mockReturnValue(mockAllyCarrier);
            (mockUtilsService.findActiveEnemies as jest.Mock).mockReturnValue([]);
            (mockUtilsService.findClosestEnemyToPosition as jest.Mock).mockReturnValue(null);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.moveTowards).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockFlagPosition, {
                maxMoves: mockMaxMoves,
                hasAction: true,
                wantsFlagPickup: false,
            });
        });

        it('should move towards ally carrier when closest enemy has no position', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockVirtualPlayer = {
                position: mockPosition,
                hasFlag: false,
                playerId: 'player1',
            } as VirtualPlayer;
            const mockAllyCarrier = { position: mockFlagPosition, playerId: 'ally1' } as Player;
            const mockClosestEnemy = { position: null, playerId: 'enemy1' } as Player;

            (mockUtilsService.findFlagCarrier as jest.Mock).mockReturnValue(mockAllyCarrier);
            (mockUtilsService.findActiveEnemies as jest.Mock).mockReturnValue([]);
            (mockUtilsService.findClosestEnemyToPosition as jest.Mock).mockReturnValue(mockClosestEnemy);

            const result = service['decideCtf'](mockGame, mockVirtualPlayer, mockMaxMoves, true);

            expect(result).toEqual(mockMoveAction);
            expect(mockUtilsService.moveTowards).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, mockFlagPosition, {
                maxMoves: mockMaxMoves,
                hasAction: true,
                wantsFlagPickup: false,
            });
        });
    });
});