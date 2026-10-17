/* eslint-disable max-lines */
import { VIRTUAL_PLAYER_CONSTS } from '@app/constants/virtual-player.consts';
import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { CombatCoordinatorService } from '@app/services/combat-coordinator/combat-coordinator.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { makeGameBoard } from '@app/test-utils/make-board.function.test-utils';
import { CombatModifiers } from '@common/constants/combat-modifiers.const';
import { BoardSize } from '@common/enums/board-size.enum';
import { CombatChoice } from '@common/enums/combat-choice.enum';
import { LogType } from '@common/enums/journal-log-type.enum';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { CombatRoundReport } from '@common/interfaces/combat/combat-round-report.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { Game } from '@common/interfaces/game.interface';
import { mockPlayers } from '@common/mocks/player-mocks';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { Server } from 'socket.io';
import { CombatGateway } from './combat.gateway';

const POINTS = 5;

describe('CombatGateway', () => {
    let gateway: CombatGateway;
    let mockServer: Partial<Server>;
    let mockCombatCoordinator: jest.Mocked<Partial<CombatCoordinatorService>>;
    let mockRoomsService: jest.Mocked<RoomsService>;
    let mockEventEmitter: jest.Mocked<Partial<EventEmitter2>>;
    let mockUserStatisticsService: jest.Mocked<Partial<UserStatisticsService>>;

    const mockPlayer1 = { ...mockPlayers[0] };
    const mockPlayer2 = { ...mockPlayers[2] };
    const noop = () => undefined;

    const mockCombatPlayer1 = (lifePoints?: number, wins?: number, isVirtual = false, isOnIce = false, choice?: CombatChoice): CombatPlayer => ({
        player: { ...mockPlayer1, nLifePoints: lifePoints, nWins: wins, isVirtual },
        isOnIce,
        choice,
    });

    const mockCombatPlayer2 = (lifePoints?: number, wins?: number, isVirtual = false, isOnIce = false, choice?: CombatChoice): CombatPlayer => ({
        player: { ...mockPlayer2, nLifePoints: lifePoints, nWins: wins, isVirtual },
        isOnIce,
        choice,
    });

    const makeMockCombat = (attacker: CombatPlayer, defender: CombatPlayer, isFinished = false, winner = null): Combat => ({
        roomId: 'room1',
        combatRoomId: 'combatRoom1',
        attacker,
        defender,
        isFinished,
        winner,
    });

    const mockBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

    beforeEach(async () => {
        mockCombatCoordinator = {
            startCombat: jest.fn(),
            getBoard: jest.fn(),
            makeChoice: jest.fn(),
            closePopup: jest.fn(),
            afterInit: jest.fn(),
            handleCombatRoundEnd: jest.fn(),
            cleanupAfterGameEnd: jest.fn(),
            startNewRound: jest.fn(),
            handleCombatEnd: jest.fn(),
            deleteCombatBoard: jest.fn(),
            handleVirtualPlayerCombatEnd: jest.fn(),
            getCombatPlayerData: jest.fn(),
        };

        mockServer = { to: jest.fn().mockReturnThis(), emit: jest.fn() };

        mockRoomsService = {
            findGameByRoomId: jest.fn(),

            findPlayer: jest.fn((game, name) =>
                game.players.find(player => player.character.characterName === name)
            ),
        } as unknown as jest.Mocked<RoomsService>;

        /* lint disabled as it is used to mock a function for testing only */
        /* eslint-disable @typescript-eslint/no-unused-vars */
        mockRoomsService.findGameByRoomId.mockImplementation((roomId: string) => {
            return {
                roomId: 'room1',
                mapId: 'map1',
                maxPlayers: 4,
                isLocked: false,
                isStarted: true,
                players: [
                    { isActive: true, character: { characterName: 'Alice' }, playerId: 'p1' },
                    { isActive: true, character: { characterName: 'Bob' }, playerId: 'p2' },
                    { isActive: false, character: { characterName: 'Charlie' }, playerId: 'p3' },
                ],
            } as unknown as Game;
        });

        mockEventEmitter = {
            emit: jest.fn(),
        } as unknown as jest.Mocked<EventEmitter2>;

        mockUserStatisticsService = {
            completeGame: jest.fn().mockResolvedValue(undefined),
        };

        mockCombatCoordinator.getCombatPlayerData = jest.fn().mockImplementation(
            (_roomId: string, role: 'attacker' | 'defender') => {
                if (role === 'attacker') {
                    return mockCombatPlayer1(POINTS, 0);
                }
                return mockCombatPlayer2(POINTS, 0);
            }
        );

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                CombatGateway,
                { provide: EventEmitter2, useValue: mockEventEmitter },
                { provide: CombatCoordinatorService, useValue: mockCombatCoordinator },
                { provide: RoomsService, useValue: mockRoomsService },
                { provide: UserStatisticsService, useValue: mockUserStatisticsService },
            ],
        }).compile();

        gateway = module.get<CombatGateway>(CombatGateway);
        gateway.server = mockServer as Server;
    });


    it('should be defined', () => {
        expect(gateway).toBeDefined();
    });

    describe('afterInit', () => {
        it('should register callback and emit CombatTimerTick events', () => {
            const callback = jest.fn();
            mockCombatCoordinator.afterInit = jest.fn().mockImplementation((combatCoordinator) => callback.mockImplementation(combatCoordinator));

            gateway.afterInit();

            expect(mockCombatCoordinator.afterInit).toHaveBeenCalled();

            callback('room1', POINTS);

            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(
                CombatEvents.CombatTimerTick,
                { remaining: 5 }
            );
        });
    });

    describe('handleStartCombat', () => {
        const attacker = mockCombatPlayer1(POINTS, 0);
        const defender = mockCombatPlayer2(POINTS, 0);
        const board = mockBoard;

        it('should do nothing if startCombat returns undefined', () => {
            mockCombatCoordinator.startCombat = jest.fn().mockReturnValue(undefined);

            gateway.handleStartCombat({ roomId: 'room1', combatRoomId: 'c1', attacker, defender, board });

            expect(mockServer.emit).not.toHaveBeenCalled();
            expect(mockEventEmitter.emit).not.toHaveBeenCalled();
        });

        it('should ignore when result.type === IGNORED_SAME_TEAM', () => {
            mockCombatCoordinator.startCombat = jest.fn().mockReturnValue({ type: 'IGNORED_SAME_TEAM' });

            gateway.handleStartCombat({ roomId: 'room1', combatRoomId: 'c1', attacker, defender, board });

            expect(mockServer.emit).not.toHaveBeenCalled();
            expect(mockEventEmitter.emit).not.toHaveBeenCalled();
        });

        it('should emit CombatStarted, GameStatsEvents.NewCombat and ChatEvents.SendLog when combat is valid', () => {
            const combat = makeMockCombat(attacker, defender);
            mockCombatCoordinator.startCombat = jest
                .fn()
                .mockReturnValue({ combat, type: 'OK' });

            gateway.handleStartCombat({ roomId: 'room1', combatRoomId: 'c1', attacker, defender, board });


            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(
                CombatEvents.CombatStarted,
                combat
            );

            expect(mockEventEmitter.emit).toHaveBeenCalledWith(
                GameStatsEvents.NewCombat,
                'room1',
                attacker.player.playerId,
                defender.player.playerId
            );

            expect(mockServer.emit).toHaveBeenCalledWith(
                ChatEvents.SendLog,
                expect.objectContaining({
                    mentionedPlayers: [
                        attacker.player.character.characterName,
                        defender.player.character.characterName
                    ],
                    type: LogType.CombatStart,
                    globalType: LogType.CombatLog
                })
            );
        });

        it('should pass a callback to startCombat that triggers handleCombatRoundEnd', () => {
            const gameAttacker = mockCombatPlayer1(POINTS, 0);
            const gameDefender = mockCombatPlayer2(POINTS, 0);
            const gameBoard = mockBoard;

            const combat = makeMockCombat(gameAttacker, gameDefender);
            mockCombatCoordinator.startCombat = jest.fn().mockImplementation(() => {
                return { combat, type: 'OK' };
            });

            const spy = jest.spyOn(
                gateway as unknown as { handleCombatRoundEnd: (combat: Combat, board: Board, report: CombatRoundReport) => void },
                'handleCombatRoundEnd'
            );

            const report: CombatRoundReport = {
                attackerName: 'A',
                defenderName: 'B',
                damageToAttacker: 1,
                damageToDefender: 1,
                attackerAttackRoll: 0,
                attackerDefenseRoll: 0,
                defenderAttackRoll: 0,
                defenderDefenseRoll: 0,
            };

            gateway.handleStartCombat({ roomId: 'room1', combatRoomId: 'c1', attacker, defender, board });

            const passedCallback = mockCombatCoordinator.startCombat.mock.calls[0][1];

            passedCallback(combat, report);

            expect(spy).toHaveBeenCalledWith(combat, gameBoard, report);
        });

    });

    describe('handleMakeChoice', () => {
        it('should do nothing if board does not exist', () => {
            mockCombatCoordinator.getBoard = jest.fn().mockReturnValue(undefined);

            gateway.handleMakeChoice({ combatRoomId: 'c1', playerName: 'Bob', choice: CombatChoice.Attack });

            expect(mockCombatCoordinator.makeChoice).not.toHaveBeenCalled();
        });

        it('should call makeChoice when board exists', () => {
            const board = mockBoard;
            mockCombatCoordinator.getBoard = jest.fn().mockReturnValue(board);
            mockCombatCoordinator.makeChoice = jest.fn();

            gateway.handleMakeChoice({ combatRoomId: 'c1', playerName: 'Bob', choice: CombatChoice.Attack });

            expect(mockCombatCoordinator.makeChoice).toHaveBeenCalled();
            expect(mockCombatCoordinator.makeChoice).toHaveBeenCalledWith(
                { combatRoomId: 'c1', playerName: 'Bob', choice: CombatChoice.Attack },
                expect.any(Function)
            );
        });
    });

    describe('handlePopupClose', () => {
        it('should call closePopup with roomId', () => {
            mockCombatCoordinator.closePopup = jest.fn();

            gateway.handlePopupClose('room1');

            expect(mockCombatCoordinator.closePopup).toHaveBeenCalledWith('room1');
        });
    });

    describe('handleCombatRoundEnd', () => {
        const combat = makeMockCombat(
            mockCombatPlayer1(POINTS, 0),
            mockCombatPlayer2(POINTS, 0)
        );

        const report: CombatRoundReport = {
            attackerName: 'A',
            defenderName: 'B',
            damageToAttacker: 1,
            damageToDefender: 1,
            attackerAttackRoll: 0,
            attackerDefenseRoll: 0,
            defenderAttackRoll: 0,
            defenderDefenseRoll: 0,
        };


        beforeEach(() => {
            mockCombatCoordinator.handleCombatRoundEnd = jest.fn();
            mockCombatCoordinator.cleanupAfterGameEnd = jest.fn();
            combat.isFinished = false; // Reset for most tests
        });

        it('should emit CombatRoundReport, GameStatsEvents.CombatRoundDamage and ChatEvents.SendLog always', () => {
            mockCombatCoordinator.handleCombatRoundEnd = jest.fn().mockReturnValue(null);


            const mockDate = new Date('2024-01-01');
            jest.spyOn(global, 'Date').mockImplementation(() => mockDate);

            gateway.handleCombatRoundEnd(combat, mockBoard, report);

            expect(mockServer.to).toHaveBeenCalledWith(combat.roomId);
            expect(mockServer.emit).toHaveBeenCalledWith(
                CombatEvents.CombatRoundReport,
                { combat, report }
            );

            expect(mockEventEmitter.emit).toHaveBeenCalledWith(
                GameStatsEvents.CombatRoundDamage,
                combat.roomId,
                report,
                combat.attacker.player.playerId,
                combat.defender.player.playerId
            );

            expect(mockServer.emit).toHaveBeenCalledWith(
                ChatEvents.SendLog,
                expect.objectContaining({
                    mentionedPlayers: [
                        combat.attacker.player.character.characterName,
                        combat.defender.player.character.characterName
                    ],
                    type: LogType.CombatResult,
                    globalType: LogType.CombatLog,
                    combatReport: report
                })
            );
        });

        it('should persist the winner before emitting GameOver and cleaning up when GAME_OVER', async () => {
            mockCombatCoordinator.handleCombatRoundEnd = jest.fn().mockReturnValue({
                type: 'GAME_OVER',
                payload: 'Alice'
            });
            const mockDate = new Date();
            jest.spyOn(global, 'Date').mockImplementation(() => mockDate);

            await gateway.handleCombatRoundEnd(combat, mockBoard, report);

            expect(mockUserStatisticsService.completeGame).toHaveBeenCalledWith(expect.objectContaining({ roomId: combat.roomId }), ['p1']);

            expect(mockServer.emit).toHaveBeenCalledWith(
                CombatEvents.GameOver,
                { winner: 'Alice', roomId: combat.roomId, board: mockBoard }
            );

            expect(mockEventEmitter.emit).toHaveBeenCalledWith(
                GameStatsEvents.GameWinner,
                combat.roomId,
                'Alice',
                combat.attacker.player.playerId,
                combat.defender.player.playerId
            );

            expect(mockRoomsService.findGameByRoomId).toHaveBeenCalledWith(combat.roomId);
            expect(mockServer.emit).toHaveBeenCalledWith(
                ChatEvents.SendLog,
                expect.objectContaining({
                    mentionedPlayers: ['all'],
                    type: LogType.GameEnd,
                    globalType: LogType.GameLog,
                })
            );
            expect(mockEventEmitter.emit).toHaveBeenCalledWith(GameStatsEvents.GameEndedTime, combat.roomId, mockDate);
            expect(mockCombatCoordinator.cleanupAfterGameEnd).toHaveBeenCalledWith(combat);
            expect(mockUserStatisticsService.completeGame.mock.invocationCallOrder[0]).toBeLessThan(
                mockCombatCoordinator.cleanupAfterGameEnd.mock.invocationCallOrder[0],
            );
        });

        it('should call handleCombatEnd when combat.isFinished === true', () => {
            combat.isFinished = true;
            const spy = jest
                .spyOn(gateway as unknown as { handleCombatEnd: (c: Combat, b: Board) => void }, 'handleCombatEnd')
                .mockImplementation(noop);


            mockCombatCoordinator.handleCombatRoundEnd = jest.fn().mockReturnValue(null);

            gateway.handleCombatRoundEnd(combat, mockBoard, report);

            expect(spy).toHaveBeenCalledWith(combat, mockBoard);
        });

        it('should call handleStartNewRound when combat not finished and not game over', () => {
            combat.isFinished = false;

            const spy = jest
                .spyOn(gateway as unknown as { handleStartNewRound: (c: Combat, b: Board) => void }, 'handleStartNewRound')
                .mockImplementation(noop);

            mockCombatCoordinator.handleCombatRoundEnd = jest.fn().mockReturnValue(null);

            gateway.handleCombatRoundEnd(combat, mockBoard, report);

            expect(spy).toHaveBeenCalledWith(combat, mockBoard);
        });
    });

    describe('handleStartNewRound', () => {
        it('should emit NewRound event and pass correct callback', () => {
            const combat = makeMockCombat(
                mockCombatPlayer1(POINTS, 0),
                mockCombatPlayer2(POINTS, 0)
            );

            const newCombat = { ...combat, round: 2 };

            const report: CombatRoundReport = {
                attackerName: 'A',
                defenderName: 'B',
                damageToAttacker: 1,
                damageToDefender: 1,
                attackerAttackRoll: 0,
                attackerDefenseRoll: 0,
                defenderAttackRoll: 0,
                defenderDefenseRoll: 0,
            };

            mockCombatCoordinator.startNewRound = jest.fn().mockImplementation((_c, _b, callback) => {
                callback(newCombat, report);
                return newCombat;
            });

            const spy = jest.spyOn(
                gateway as unknown as { handleCombatRoundEnd: (c: Combat, b: Board, r: CombatRoundReport) => void },
                'handleCombatRoundEnd'
            ).mockImplementation(noop);


            gateway['handleStartNewRound'](combat, mockBoard);

            expect(mockCombatCoordinator.startNewRound).toHaveBeenCalledWith(combat, mockBoard, expect.any(Function));
            expect(mockServer.to).toHaveBeenCalledWith(combat.roomId);
            expect(mockServer.emit).toHaveBeenCalledWith(
                CombatEvents.NewRound,
                newCombat
            );
            expect(spy).toHaveBeenCalledWith(newCombat, mockBoard, report);
        });

    });

    describe('handleCombatEnd', () => {
        // eslint-disable-next-line max-len
        it('should emit CombatEnded, GameStatsEvents.CombatDone, ChatEvents.SendLog (CombatWin) and call deleteCombatBoard/handleVirtualPlayerCombatEnd when winner exists', () => {
            const winnerPlayer = mockCombatPlayer1(POINTS, 0);
            const loserPlayer = mockCombatPlayer2(POINTS, 0);
            const combat = makeMockCombat(winnerPlayer, loserPlayer, true, winnerPlayer.player);

            const updatedBoard = { cells: [] };
            const updatedPlayers = [];
            mockCombatCoordinator.handleCombatEnd = jest.fn().mockReturnValue({
                originalAttackerHP: POINTS + 1, // Simulate HP restoration
                originalDefenderHP: POINTS - 1,
                updatedBoard,
                updatedPlayers
            });

            mockCombatCoordinator.deleteCombatBoard = jest.fn();
            mockCombatCoordinator.handleVirtualPlayerCombatEnd = jest.fn();


            gateway['handleCombatEnd'](combat, mockBoard);

            expect(mockCombatCoordinator.handleCombatEnd).toHaveBeenCalledWith(combat, mockBoard);
            expect(mockServer.emit).toHaveBeenCalledWith(
                CombatEvents.CombatEnded,
                expect.objectContaining({
                    combat: expect.objectContaining({
                        winner: combat.winner,
                        attacker: expect.objectContaining({ player: expect.objectContaining({ nLifePoints: POINTS + 1 }) }),
                        defender: expect.objectContaining({ player: expect.objectContaining({ nLifePoints: POINTS - 1 }) }),
                    }),
                    winner: combat.winner,
                    board: updatedBoard,
                    players: updatedPlayers,
                    roomId: combat.roomId,
                })
            );

            expect(mockEventEmitter.emit).toHaveBeenCalledWith(
                GameStatsEvents.CombatDone,
                combat.roomId,
                combat.winner.character.characterName,
                combat.attacker.player.playerId,
                combat.defender.player.playerId
            );

            expect(mockServer.emit).toHaveBeenCalledWith(
                ChatEvents.SendLog,
                expect.objectContaining({
                    mentionedPlayers: [winnerPlayer.player.character.characterName, loserPlayer.player.character.characterName],
                    type: LogType.CombatWin,
                    globalType: LogType.CombatLog
                })
            );

            expect(mockCombatCoordinator.deleteCombatBoard).toHaveBeenCalledWith(combat);
            expect(mockCombatCoordinator.handleVirtualPlayerCombatEnd).toHaveBeenCalledWith(combat);
        });

        it('should emit ChatEvents.SendLog (CombatDraw) when no winner', () => {
            const combat = makeMockCombat(
                mockCombatPlayer1(POINTS, 0),
                mockCombatPlayer2(POINTS, 0),
                true,
                null
            );

            const updatedBoard = { cells: [] };
            const updatedPlayers = [];
            mockCombatCoordinator.handleCombatEnd = jest.fn().mockReturnValue({
                originalAttackerHP: POINTS,
                originalDefenderHP: POINTS,
                updatedBoard,
                updatedPlayers
            });

            mockCombatCoordinator.deleteCombatBoard = jest.fn();
            mockCombatCoordinator.handleVirtualPlayerCombatEnd = jest.fn();

            gateway['handleCombatEnd'](combat, mockBoard);

            expect(mockServer.emit).toHaveBeenCalledWith(
                ChatEvents.SendLog,
                expect.objectContaining({
                    mentionedPlayers: [combat.attacker.player.character.characterName, combat.defender.player.character.characterName],
                    type: LogType.CombatDraw,
                    globalType: LogType.CombatLog
                })
            );
        });
    });

    describe('handleStartCombat - bot vs bot', () => {
        const attackerBot = mockCombatPlayer1(POINTS, 0, true);
        const defenderBot = mockCombatPlayer2(POINTS, 0, true);

        it('should emit CombatStarted, GameStatsEvents.NewCombat, and call handleCombatRoundEnd after timeout for bot vs bot', async () => {
            jest.useFakeTimers();

            const combat = makeMockCombat(attackerBot, defenderBot);
            const report: CombatRoundReport = {
                attackerName: 'A', defenderName: 'B', damageToAttacker: 0, damageToDefender: 0,
                attackerAttackRoll: 0, attackerDefenseRoll: 0, defenderAttackRoll: 0, defenderDefenseRoll: 0
            };

            mockCombatCoordinator.startCombat = jest.fn().mockImplementation((_data, callback) => {
                callback(combat, report);
                return { combat, type: 'OK' };
            });

            const spyHandleCombatRoundEnd = jest.spyOn(
                gateway as unknown as { handleCombatRoundEnd: (c: Combat, b: Board, r: CombatRoundReport) => void },
                'handleCombatRoundEnd'
            ).mockImplementation(noop);


            gateway.handleStartCombat({
                roomId: 'room1',
                combatRoomId: 'c1',
                attacker: attackerBot,
                defender: defenderBot,
                board: mockBoard
            });

            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(CombatEvents.CombatStarted, combat);
            expect(mockEventEmitter.emit).toHaveBeenCalledWith(
                GameStatsEvents.NewCombat,
                'room1',
                attackerBot.player.playerId,
                defenderBot.player.playerId
            );
            expect(spyHandleCombatRoundEnd).not.toHaveBeenCalled();

            jest.advanceTimersByTime(VIRTUAL_PLAYER_CONSTS.handleCombatEndTimeout);

            expect(spyHandleCombatRoundEnd).toHaveBeenCalledWith(combat, mockBoard, report);
            jest.useRealTimers();
        });

        it('should ignore bot vs bot when result.type === IGNORED_SAME_TEAM', () => {
            mockCombatCoordinator.startCombat = jest.fn().mockReturnValue({
                type: 'IGNORED_SAME_TEAM'
            });

            gateway.handleStartCombat({
                roomId: 'room1',
                combatRoomId: 'c1',
                attacker: attackerBot,
                defender: defenderBot,
                board: mockBoard
            });

            expect(mockServer.emit).not.toHaveBeenCalled();
            expect(mockEventEmitter.emit).not.toHaveBeenCalled();
        });
    });

    describe('handleStartCombatFromSocket', () => {
        it('should delegate to handleStartCombat with the received data', () => {
            const data = {
                roomId: 'room1',
                combatRoomId: 'c1',
                attacker: mockCombatPlayer1(POINTS, 0),
                defender: mockCombatPlayer2(POINTS, 0),
                board: mockBoard,
            };

            const spy = jest.spyOn(gateway, 'handleStartCombat');

            gateway.handleStartCombatFromSocket(data);

            expect(spy).toHaveBeenCalledWith(data);
            expect(spy).toHaveBeenCalledTimes(1);
        });
    });

    describe('handleStartCombatFromEvent', () => {
        it('should delegate to handleStartCombat with the event payload', () => {
            const data = {
                roomId: 'room1',
                combatRoomId: 'c1',
                attacker: mockCombatPlayer1(POINTS, 0),
                defender: mockCombatPlayer2(POINTS, 0),
                board: mockBoard,
            };

            const spy = jest.spyOn(gateway, 'handleStartCombat');

            gateway.handleStartCombatFromEvent(data);

            expect(spy).toHaveBeenCalledWith(data);
            expect(spy).toHaveBeenCalledTimes(1);
        });
    });

    describe('private methods', () => {
        describe('computeFinalStats', () => {
            const BASE = CombatModifiers.Base;
            const ICE_PENALTY = CombatModifiers.IcePenalty;
            const ATTACK_BONUS = CombatModifiers.AttackBonus;
            const DEFENSE_BONUS = CombatModifiers.DefenseBonus;

            it('should return base stats when no choice and not on ice', () => {
                const player = mockCombatPlayer1(POINTS, 0, false, false, undefined);
                expect(gateway['computeFinalStats'](player)).toEqual({ atk: BASE, def: BASE });
            });

            it('should apply ice penalty when on ice', () => {
                const player = mockCombatPlayer1(POINTS, 0, false, true, undefined);
                expect(gateway['computeFinalStats'](player)).toEqual({ atk: BASE + ICE_PENALTY, def: BASE + ICE_PENALTY });
            });

            it('should apply attack bonus when choice is Attack', () => {
                const player = mockCombatPlayer1(POINTS, 0, false, false, CombatChoice.Attack);
                expect(gateway['computeFinalStats'](player)).toEqual({ atk: BASE + ATTACK_BONUS, def: BASE });
            });

            it('should apply defense bonus when choice is Defense', () => {
                const player = mockCombatPlayer1(POINTS, 0, false, false, CombatChoice.Defense);
                expect(gateway['computeFinalStats'](player)).toEqual({ atk: BASE, def: BASE + DEFENSE_BONUS });
            });

            it('should apply no bonus when choice is Idle', () => {
                const player = mockCombatPlayer1(POINTS, 0, false, false, CombatChoice.None);
                expect(gateway['computeFinalStats'](player)).toEqual({ atk: BASE, def: BASE });
            });

            it('should combine ice penalty and attack bonus', () => {
                const player = mockCombatPlayer1(POINTS, 0, false, true, CombatChoice.Attack);
                expect(gateway['computeFinalStats'](player)).toEqual({ atk: BASE + ICE_PENALTY + ATTACK_BONUS, def: BASE + ICE_PENALTY });
            });

            it('should combine ice penalty and defense bonus', () => {
                const player = mockCombatPlayer1(POINTS, 0, false, true, CombatChoice.Defense);
                expect(gateway['computeFinalStats'](player)).toEqual({ atk: BASE + ICE_PENALTY, def: BASE + ICE_PENALTY + DEFENSE_BONUS });
            });

            it('should combine ice penalty and idle choice (default)', () => {
                const player = mockCombatPlayer1(POINTS, 0, false, true, CombatChoice.None);
                expect(gateway['computeFinalStats'](player)).toEqual({ atk: BASE + ICE_PENALTY, def: BASE + ICE_PENALTY });
            });
        });

        describe('getCombatData', () => {
            it('should return string array of attacker/defender atk/def stats', () => {
                const attacker = mockCombatPlayer1(POINTS, 0, false, false, CombatChoice.Attack);
                const defender = mockCombatPlayer2(POINTS, 0, false, true, CombatChoice.Defense);

                mockCombatCoordinator.getCombatPlayerData = jest.fn().mockImplementation(
                    (_roomId: string, role: 'attacker' | 'defender') => {
                        if (role === 'attacker') return attacker;
                        return defender;
                    }
                );

                const atkStats = gateway['computeFinalStats'](attacker);
                const defStats = gateway['computeFinalStats'](defender);

                const expected = [
                    atkStats.atk.toString(),
                    atkStats.def.toString(),
                    defStats.atk.toString(),
                    defStats.def.toString()
                ];

                expect(gateway['getCombatData']('c1')).toEqual(expected);
            });
        });

        describe('getActivePlayersName', () => {
            it('should return comma separated list of active player names', () => {
                expect(gateway['getActivePlayersName']('room1')).toBe('Alice, Bob');
                expect(mockRoomsService.findGameByRoomId).toHaveBeenCalledWith('room1');
            });

            it('should handle no active players (though unlikely)', () => {
                mockRoomsService.findGameByRoomId.mockReturnValue({
                    players: [{ isActive: false, character: { characterName: 'Charlie' } }],
                } as unknown as Game);

                expect(gateway['getActivePlayersName']('room1')).toBe('');
            });
        });
    });
});
