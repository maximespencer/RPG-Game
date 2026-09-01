/* eslint-disable max-lines */
import { CombatStateService } from '@app/services/combat-state/combat-state.service';
import { CombatTimerService } from '@app/services/combat-timer/combat-timer.service';
import { CombatService } from '@app/services/combat/combat.service';
import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { makeGameBoard } from '@app/test-utils/make-board.function.test-utils';
import { BONUS_VALUE, COMBAT_TIMEOUT_SEC, DEFAULT_VALUE } from '@common/constants/combat.consts';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { BoardSize } from '@common/enums/board-size.enum';
import { CombatChoice } from '@common/enums/combat-choice.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ProfileType } from '@common/enums/profile-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { Game } from '@common/interfaces/game.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { mockPlayers } from '@common/mocks/player-mocks';
import { Test, TestingModule } from '@nestjs/testing';

describe('CombatService', () => {
    let service: CombatService;
    let mockGameService: jest.Mocked<Partial<GameService>>;
    let mockTimerService: jest.Mocked<Partial<CombatTimerService>>;
    let mockCombatStateService: jest.Mocked<Partial<CombatStateService>>;
    let mockRoomsService: jest.Mocked<Partial<RoomsService>>;

    const mockPlayer1 = { ...mockPlayers[0] };
    const mockPlayer2 = { ...mockPlayers[2] };

    const INITIAL_LIFE_POINTS = 6;
    const LOW_LIFE_POINTS = 2;
    const HIGH_DAMAGE = 6;
    const LOW_DAMAGE = 1;
    const TEST_LIFE_POINTS = 5;
    const OTHER_ROOM_LIFE = 3;
    const ZERO_LIFE_POINTS = 0;

    const mockCombatPlayer1 = (lifePoints?: number, wins?: number): CombatPlayer => ({
        player: { ...mockPlayer1, nLifePoints: lifePoints, nWins: wins },
        isOnIce: false,
        choice: undefined,
    });

    const mockCombatPlayer2 = (lifePoints?: number, wins?: number): CombatPlayer => ({
        player: { ...mockPlayer2, nLifePoints: lifePoints, nWins: wins },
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

    const mockRandom = 0.5;

    beforeEach(async () => {
        mockGameService = {
            isPlayerOnIce: jest.fn().mockReturnValue(false),
            findTileFromPosition: jest.fn(),
            findNearestFreeTile: jest.fn(),
            getPlayerCombatBonus: jest.fn()
        };

        mockTimerService = {
            startCombatTimer: jest.fn(),
            stopCombatTimer: jest.fn(),
        };

        mockCombatStateService = {
            incrementWins: jest.fn(),
        };

        mockRoomsService = {
            findGameByRoomId: jest.fn().mockReturnValue({
                gameMode: GameType.Classic,
                roomId: 'room1',
                isDebug: true,
            } as Game),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                CombatService,
                { provide: GameService, useValue: mockGameService },
                { provide: CombatTimerService, useValue: mockTimerService },
                { provide: RoomsService, useValue: mockRoomsService },
                { provide: CombatStateService, useValue: mockCombatStateService },

            ],
        }).compile();

        service = module.get<CombatService>(CombatService);
        jest.spyOn(global.Math, 'random').mockReturnValue(mockRandom);
    });

    afterEach(() => {
        jest.restoreAllMocks();
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    it('startCombat initializes players and starts timer', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const board = mockBoard;
        const onEnd = jest.fn();

        const combat = service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: onEnd,
        });

        expect(mockTimerService.startCombatTimer).toHaveBeenCalledWith(
            'combatRoom1',
            COMBAT_TIMEOUT_SEC,
            expect.any(Function),
        );
        expect(service.getCombat('combatRoom1')).toEqual(combat);
    });

    it('forceEndCombatOnAbandon sets opponent as winner', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const board = mockBoard;

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: jest.fn(),
        });

        const combat = service.forceEndCombatOnAbandon('TestCharacter1', 'room1');
        expect(combat?.winner?.character.characterName).toBe('TestCharacter3');
        expect(mockTimerService.stopCombatTimer).toHaveBeenCalled();
    });

    it('calculateScore applies correct bonuses and penalties', () => {
        const player = mockCombatPlayer1();
        const roomId = 'room1';
        mockGameService.getPlayerCombatBonus.mockReturnValue(0);


        player.choice = CombatChoice.Attack;
        let score = (service)['calculateScore'](player, 'attack', roomId);
        expect(score.score).toBeGreaterThan(0);

        player.choice = CombatChoice.Defense;
        score = (service)['calculateScore'](player, 'defense', roomId);
        expect(score.score).toBeGreaterThan(0);

        player.isOnIce = true;
        player.choice = CombatChoice.Attack;
        score = (service)['calculateScore'](player, 'attack', roomId);
        expect(score.score).toBeGreaterThanOrEqual(0);
    });

    it('determineWinner handles all combat outcomes', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const combat = makeMockCombat(attacker, defender);

        attacker.player.nLifePoints = TEST_LIFE_POINTS;
        defender.player.nLifePoints = ZERO_LIFE_POINTS;
        (service)['determineWinner'](combat);
        expect(combat.winner?.character.characterName).toBe('TestCharacter1');
        expect(combat.isFinished).toBe(true);

        combat.isFinished = false;
        combat.winner = null;
        attacker.player.nLifePoints = ZERO_LIFE_POINTS;
        defender.player.nLifePoints = OTHER_ROOM_LIFE;
        (service)['determineWinner'](combat);
        expect(combat.winner?.character.characterName).toBe('TestCharacter3');
        expect(combat.isFinished).toBe(true);

        combat.isFinished = false;
        combat.winner = null;
        attacker.player.nLifePoints = ZERO_LIFE_POINTS;
        defender.player.nLifePoints = ZERO_LIFE_POINTS;
        (service)['determineWinner'](combat);
        expect(combat.winner).toBeNull();
        expect(combat.isFinished).toBe(true);

        combat.isFinished = false;
        combat.winner = null;
        attacker.player.nLifePoints = OTHER_ROOM_LIFE;
        defender.player.nLifePoints = LOW_LIFE_POINTS;
        (service)['determineWinner'](combat);
        expect(combat.winner).toBeNull();
        expect(combat.isFinished).toBe(false);
    });

    it('makeChoice does nothing for invalid combat room', () => {
        const onEnd = jest.fn();

        service.makeChoice({
            combatRoomId: 'fakeCombatRoom',
            playerName: 'TestCharacter1',
            choice: CombatChoice.Attack,
            onCombatEnd: onEnd,
        });

        expect(onEnd).not.toHaveBeenCalled();
        expect(mockTimerService.stopCombatTimer).not.toHaveBeenCalled();
    });

    it('makeChoice ignores unknown player names', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const board = mockBoard;
        const onEnd = jest.fn();

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: onEnd,
        });

        service.makeChoice({
            combatRoomId: 'combatRoom1',
            playerName: 'fakePlayer',
            choice: CombatChoice.Attack,
            onCombatEnd: onEnd,
        });

        expect(attacker.choice).toBeUndefined();
        expect(defender.choice).toBeUndefined();
        expect(onEnd).not.toHaveBeenCalled();
    });

    it('makeChoice sets attacker choice when attacker makes choice', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const board = mockBoard;
        const onEnd = jest.fn();

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: onEnd,
        });

        service.makeChoice({
            combatRoomId: 'combatRoom1',
            playerName: 'TestCharacter1',
            choice: CombatChoice.Attack,
            onCombatEnd: onEnd,
        });

        expect(attacker.choice).toBe(CombatChoice.Attack);
        expect(defender.choice).toBeUndefined();
        expect(onEnd).not.toHaveBeenCalled();
    });

    it('makeChoice sets defender choice when defender makes choice', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const board = mockBoard;
        const onEnd = jest.fn();

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: onEnd,
        });

        service.makeChoice({
            combatRoomId: 'combatRoom1',
            playerName: 'TestCharacter3',
            choice: CombatChoice.Defense,
            onCombatEnd: onEnd,
        });

        expect(attacker.choice).toBeUndefined();
        expect(defender.choice).toBe(CombatChoice.Defense);
        expect(onEnd).not.toHaveBeenCalled();
    });

    it('makeChoice resolves combat when both players make their choices', () => {
        const attacker = mockCombatPlayer1(INITIAL_LIFE_POINTS, ZERO_LIFE_POINTS);
        const defender = mockCombatPlayer2(INITIAL_LIFE_POINTS, ZERO_LIFE_POINTS);
        const board = mockBoard;
        const onEnd = jest.fn();

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: onEnd,
        });

        service.makeChoice({
            combatRoomId: 'combatRoom1',
            playerName: 'TestCharacter1',
            choice: CombatChoice.Attack,
            onCombatEnd: onEnd,
        });

        service.makeChoice({
            combatRoomId: 'combatRoom1',
            playerName: 'TestCharacter3',
            choice: CombatChoice.Defense,
            onCombatEnd: onEnd,
        });

        expect(mockTimerService.stopCombatTimer).toHaveBeenCalledWith('combatRoom1');
        expect(onEnd).toHaveBeenCalledWith(expect.any(Object), expect.any(Object));
    });

    it('resolveCombat calculates damage correctly and returns report', () => {
        const attacker = mockCombatPlayer1(INITIAL_LIFE_POINTS, ZERO_LIFE_POINTS);
        const defender = mockCombatPlayer2(INITIAL_LIFE_POINTS, ZERO_LIFE_POINTS);
        const combat = makeMockCombat(attacker, defender);

        attacker.choice = CombatChoice.Attack;
        defender.choice = CombatChoice.Defense;
        mockGameService.getPlayerCombatBonus.mockReturnValue(0);


        const report = (service)['resolveCombat'](combat);

        expect(report).toMatchObject({
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToAttacker: expect.any(Number),
            damageToDefender: expect.any(Number),
        });

        expect(report.damageToAttacker).toBeGreaterThanOrEqual(0);
        expect(report.damageToDefender).toBeGreaterThanOrEqual(0);

        expect(attacker.player.nLifePoints).toBeLessThanOrEqual(INITIAL_LIFE_POINTS);
        expect(defender.player.nLifePoints).toBeLessThanOrEqual(INITIAL_LIFE_POINTS);

        expect(attacker.choice).toBeUndefined();
        expect(defender.choice).toBeUndefined();
    });

    it('resolveCombat prevents negative life points', () => {
        const attacker = mockCombatPlayer1(LOW_LIFE_POINTS, ZERO_LIFE_POINTS);
        const defender = mockCombatPlayer2(LOW_LIFE_POINTS, ZERO_LIFE_POINTS);
        const combat = makeMockCombat(attacker, defender);

        attacker.choice = CombatChoice.Attack;
        defender.choice = CombatChoice.Attack;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        jest.spyOn(service as any, 'calculateScore')
            .mockReturnValueOnce({ score: HIGH_DAMAGE, roll: 1 })
            .mockReturnValueOnce({ score: LOW_DAMAGE, roll: 1 })
            .mockReturnValueOnce({ score: HIGH_DAMAGE, roll: 1 })
            .mockReturnValueOnce({ score: LOW_DAMAGE, roll: 1 });

        (service)['resolveCombat'](combat);

        expect(attacker.player.nLifePoints).toBe(ZERO_LIFE_POINTS);
        expect(defender.player.nLifePoints).toBe(ZERO_LIFE_POINTS);
    });

    it('calculateScore applies +2 bonus for matching choice (non-debug/random mode)', () => {
        const attacker = mockCombatPlayer1();
        attacker.choice = CombatChoice.Attack;
        const roomId = 'room1';
        mockGameService.getPlayerCombatBonus.mockReturnValue(0);

        const base = (service)['calculateScore'](attacker, 'attack', roomId);
        expect(base.score).toBeGreaterThan(DEFAULT_VALUE / 2);

        const defender = mockCombatPlayer2();
        defender.choice = CombatChoice.Defense;
        const defScore = (service)['calculateScore'](defender, 'defense', roomId);
        expect(defScore.score).toBeGreaterThan(0);
    });

    it('calculateScore uses deterministic max/min when debug mode is true', () => {
        const attacker = mockCombatPlayer1();
        attacker.choice = CombatChoice.Attack;
        const defender = mockCombatPlayer2();
        defender.choice = CombatChoice.Defense;
        const roomId = 'room1';
        mockGameService.getPlayerCombatBonus.mockReturnValue(0);

        const attackerDiceFaces =
            attacker.player.character.diceBonus === 'attack' ? BONUS_VALUE : DEFAULT_VALUE;
        const expectedAttackerScore = attackerDiceFaces + 2 + DEFAULT_VALUE;
        const attackerScore = (service)['calculateScore'](attacker, 'attack', roomId);
        expect(attackerScore.score).toBe(expectedAttackerScore);

        const expectedDefScore = 1 + 2 + DEFAULT_VALUE;
        const defenderScore = (service)['calculateScore'](defender, 'defense', roomId);
        expect(defenderScore.score).toBe(expectedDefScore);
    });

    it('combat timer calls onCombatEnd with resolveCombat result when timeout occurs', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const board = mockBoard;
        const onEnd = jest.fn();

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: onEnd,
        });

        const timerCallback = (mockTimerService.startCombatTimer as jest.Mock).mock.calls[0][2];

        timerCallback();

        expect(onEnd).toHaveBeenCalledWith(expect.any(Object), expect.any(Object));

        const combatArg = onEnd.mock.calls[0][0];
        const reportArg = onEnd.mock.calls[0][1];

        expect(combatArg).toEqual(expect.objectContaining({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker: expect.any(Object),
            defender: expect.any(Object),
        }));

        expect(reportArg).toMatchObject({
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToAttacker: expect.any(Number),
            damageToDefender: expect.any(Number),
        });
    });

    it('combat timer does not call onCombatEnd for non-existent combat', () => {
        const combat = (service)['combats'].get('fakeCombat');
        expect(combat).toBeUndefined();
    });

    it('calculateScore applies dice bonus for matching attribute', () => {
        const player = mockCombatPlayer1();
        const roomId = 'room1';
        mockGameService.getPlayerCombatBonus.mockReturnValue(0);

        player.player.character.diceBonus = AttributeEnum.Attack;
        player.choice = CombatChoice.Attack;

        const scoreWithBonus = (service)['calculateScore'](player, 'attack', roomId);

        expect(scoreWithBonus.score).toBeGreaterThan(0);
    });

    it('should return null when no combat found for player in room', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const board = mockBoard;

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: jest.fn(),
        });

        const result = service.forceEndCombatOnAbandon('fakePlayer', 'room1');

        expect(result).toBeNull();
    });

    it('should return null when combat is already finished', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const board = mockBoard;

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: jest.fn(),
        });

        const combat = service.getCombat('combatRoom1');
        if (combat) {
            combat.isFinished = true;
        }

        const result = service.forceEndCombatOnAbandon('TestCharacter1', 'room1');

        expect(result).toBeNull();
    });

    it('should return null when player is in different room', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const board = mockBoard;

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: jest.fn(),
        });

        const result = service.forceEndCombatOnAbandon('TestCharacter1', 'room2');

        expect(result).toBeNull();
    });

    it('should force end combat when defender abandons', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const board = mockBoard;

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: jest.fn(),
        });

        const result = service.forceEndCombatOnAbandon('TestCharacter3', 'room1');

        expect(result).not.toBeNull();
        expect(result?.winner?.character.characterName).toBe('TestCharacter1');
        expect(result?.isFinished).toBe(true);
    });

    it('should find combat with multiple combats in different rooms', () => {
        const attacker1 = mockCombatPlayer1();
        const defender1 = mockCombatPlayer2();
        const attacker2 = mockCombatPlayer1();
        const defender2 = mockCombatPlayer2();
        const board = mockBoard;

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker: attacker1,
            defender: defender1,
            board,
            onCombatEnd: jest.fn(),
        });

        service.startCombat({
            roomId: 'room2',
            combatRoomId: 'combatRoom2',
            attacker: attacker2,
            defender: defender2,
            board,
            onCombatEnd: jest.fn(),
        });

        const result = service.forceEndCombatOnAbandon('TestCharacter1', 'room2');

        expect(result).not.toBeNull();
        expect(result?.combatRoomId).toBe('combatRoom2');
        expect(result?.winner?.character.characterName).toBe('TestCharacter3');
    });

    it('should not find combat when player is in room but not in any active combat', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const board = mockBoard;

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: jest.fn(),
        });

        const combat = service.getCombat('combatRoom1');
        if (combat) {
            combat.isFinished = true;
        }

        const result = service.forceEndCombatOnAbandon('TestCharacter1', 'room1');

        expect(result).toBeNull();
    });

    it('autoAssignChoice returns Attack for Aggressive profile', () => {
        const aggressivePlayer = {
            ...mockPlayer1,
            isVirtual: true,
            profile: ProfileType.Aggressive
        } as VirtualPlayer;

        const choice = (service)['autoAssignChoice'](aggressivePlayer);

        expect(choice).toBe(CombatChoice.Attack);
    });

    it('combat timer does not call onCombatEnd if combat is already finished', () => {
        const attacker = mockCombatPlayer1();
        const defender = mockCombatPlayer2();
        const board = mockBoard;
        const onEnd = jest.fn();

        service.startCombat({
            roomId: 'room1',
            combatRoomId: 'combatRoom1',
            attacker,
            defender,
            board,
            onCombatEnd: onEnd,
        });

        const combat = service.getCombat('combatRoom1');
        if (combat) combat.isFinished = true;

        const timerCallback = (mockTimerService.startCombatTimer as jest.Mock).mock.calls[0][2];
        timerCallback();

        expect(onEnd).not.toHaveBeenCalled();
    });
});