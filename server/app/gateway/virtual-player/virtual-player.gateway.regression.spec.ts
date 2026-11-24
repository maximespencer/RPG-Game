import { VirtualPlayerDecisionType } from '@app/enums/virtual-player-decision-type.enum';
import { GameAiService } from '@app/services/game-ai/game-ai.service';
import { VirtualPlayerTurnService } from '@app/services/virtual-player-turn/virtual-player-turn.service';
import { createVirtualPlayerHarness } from '@app/test-utils/virtual-player-harness.test-utils';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { ProfileType } from '@common/enums/profile-type.enum';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { VirtualPlayerGateway } from './virtual-player.gateway';

describe('Virtual player ice movement and turn ownership', () => {
    const movePoints = 4;
    const maxDecisions = 4;
    let gateway: VirtualPlayerGateway;
    let turn: VirtualPlayerTurnService;
    let ai: GameAiService;
    let game: Game;
    let bot: VirtualPlayer;
    let nextPlayer: Player;
    let events: EventEmitter2;
    let emit: jest.Mock;
    let findGame: jest.Mock;

    beforeEach(() => {
        ({ gateway, turn, ai, game, bot, nextPlayer, events, emit, findGame } = createVirtualPlayerHarness());
    });

    const runTurn = () => gateway.handleVirtualPlayerTurn({ roomId: game.roomId, game, virtualPlayer: bot });
    const expectNoEndTurn = () => expect(events.emit).not.toHaveBeenCalledWith(TurnEvents.EndTurn, expect.anything());

    it.each([ProfileType.Aggressive, ProfileType.Defensive])('keeps free ice moves but stops before an unaffordable flag (%s)', async profile => {
        bot.profile = profile;
        await runTurn();

        expect(bot.position).toEqual({ x: 2, y: 0 });
        expect(bot.movesLeft).toBe(0);
        expect(bot.hasFlag).toBe(false);
        expect(events.emit).toHaveBeenCalledWith(TurnEvents.EndTurn, { roomId: game.roomId, playerId: bot.playerId });
        expect(nextPlayer.position).toEqual({ x: 3, y: 1 });
    });

    const repeatIceDecisions = () => {
        let decisions = 0;
        return jest.spyOn(ai, 'decideVirtualPlayerNextAction').mockImplementation(() => {
            // Bound a broken implementation so this regression fails instead of hanging Jest.
            if (++decisions > maxDecisions) throw new Error('Repeated free movement did not terminate');
            return {
                type: VirtualPlayerDecisionType.Move,
                path: [{ x: bot.position.x === 0 ? 1 : 0, y: 0 }],
                usedAction: false, remainingMoves: bot.movesLeft,
            };
        });
    };

    it('spends the last move point normally and then stops on ice before the unreachable flag', async () => {
        const types = [TileType.Ice, TileType.Moon, TileType.Ice, TileType.Ice, TileType.Moon];
        game.board.tiles = types.map((type, x) => ({
            position: { x, y: 0 }, type,
            items: x === types.length - 1 ? [{ type: ObjectType.Flag }] : [], player: x === 0 ? bot : undefined,
        }));
        jest.spyOn(turn, 'initializeTurn').mockReturnValue(1);
        await runTurn();

        expect(bot.movesLeft).toBe(0);
        expect(bot.position).toEqual({ x: 3, y: 0 });
        expect(bot.hasFlag).toBe(false);
        expect(events.emit).toHaveBeenCalledWith(TurnEvents.EndTurn, { roomId: game.roomId, playerId: bot.playerId });
    });

    it.each([
        [GameType.Classic, ProfileType.Aggressive], [GameType.Classic, ProfileType.Defensive],
        [GameType.Ctf, ProfileType.Aggressive], [GameType.Ctf, ProfileType.Defensive],
    ])('ends an oscillating turn on ice with zero moves left (%s, %s)', async (mode, profile) => {
        game.gameMode = mode as GameType;
        bot.profile = profile as ProfileType;
        const decide = repeatIceDecisions();
        await runTurn();

        expect(decide).toHaveBeenCalledTimes(2);
        expect(bot.movesLeft).toBe(0);
        expect(events.emit).toHaveBeenCalledWith(TurnEvents.EndTurn, { roomId: game.roomId, playerId: bot.playerId });
    });

    it('also stops free movement cycles after combat without restoring the action', async () => {
        bot.movesLeft = 1;
        bot.hasAction = false;
        const decide = repeatIceDecisions();
        await gateway.handleVirtualPlayerCombatEnded({ roomId: game.roomId, playerId: bot.playerId });

        expect(decide).toHaveBeenCalledTimes(2);
        expect(bot.hasAction).toBe(false);
        expect(bot.movesLeft).toBe(1);
    });

    it('resets cycle detection for the next turn instead of permanently blocking the same cells', async () => {
        const decide = repeatIceDecisions();
        await runTurn();
        await runTurn();

        expect(decide).toHaveBeenCalledTimes(maxDecisions);
        const endedTurns = jest.mocked(events.emit).mock.calls.filter(([event]) => event === TurnEvents.EndTurn);
        expect(endedTurns).toHaveLength(2);
    });

    it.each([ProfileType.Aggressive, ProfileType.Defensive])('collects a reachable flag and retraces the path to win (%s)', async profile => {
        bot.profile = profile;
        game.board.tiles[3].items = [];
        game.board.tiles[2].items = [{ type: ObjectType.Flag }];
        await runTurn();

        expect(bot.hasFlag).toBe(true);
        expect(bot.position).toEqual(bot.initPosition);
        expect(emit).toHaveBeenCalledWith('gameOverCTF', bot);
        expectNoEndTurn();
    });

    it.each([ProfileType.Aggressive, ProfileType.Defensive])('opens a door and returns the flag without restoring its action (%s)', async profile => {
        bot.profile = profile;
        game.board.tiles[1].type = TileType.ClosedDoor;
        jest.spyOn(turn, 'initializeTurn').mockReturnValue(movePoints);
        await runTurn();

        expect(bot.hasFlag).toBe(true);
        expect(bot.hasAction).toBe(false);
        expect(bot.position).toEqual(bot.initPosition);
        expect(emit).toHaveBeenCalledWith('gameOverCTF', bot);
    });

    it('does not move the next player or pick up the flag when a step delay outlives the turn', async () => {
        jest.spyOn(turn, 'initializeTurn').mockReturnValue(movePoints);
        const execute = jest.spyOn(turn, 'executeStep');
        const pickUp = jest.spyOn(turn, 'pickUpFlag');
        jest.mocked(turn.applyMoveStepDelay).mockImplementationOnce(async () => { game.currPlayer = nextPlayer; });
        await runTurn();

        expect(execute).toHaveBeenCalledTimes(1);
        expect(bot.position).toEqual({ x: 1, y: 0 });
        expect(nextPlayer.position).toEqual({ x: 3, y: 1 });
        expect(pickUp).not.toHaveBeenCalled();
        expectNoEndTurn();
    });

    it('rechecks the turn after opening a door before moving', async () => {
        game.board.tiles[1].type = TileType.ClosedDoor;
        jest.spyOn(turn, 'initializeTurn').mockReturnValue(movePoints);
        const execute = jest.spyOn(turn, 'executeStep');
        jest.mocked(turn.applyDoorDelay).mockImplementationOnce(async () => { game.currPlayer = nextPlayer; });
        await runTurn();

        expect(game.board.tiles[1].type).toBe(TileType.OpenedDoor);
        expect(execute).not.toHaveBeenCalled();
        expect(nextPlayer.position).toEqual({ x: 3, y: 1 });
        expectNoEndTurn();
    });

    it('ignores a turn that expires during the initial decision delay', async () => {
        jest.mocked(turn.applyDecisionDelay).mockImplementationOnce(async () => { game.currPlayer = nextPlayer; });
        await runTurn();

        expect(turn.initializeTurn).not.toHaveBeenCalled();
        expectNoEndTurn();
    });

    it('ignores post-combat movement after the turn has changed', async () => {
        bot.movesLeft = 4;
        const decide = jest.spyOn(turn, 'decideNextAction');
        jest.mocked(turn.applyPostCombatDelay).mockImplementationOnce(async () => { game.currPlayer = nextPlayer; });
        await gateway.handleVirtualPlayerCombatEnded({ roomId: game.roomId, playerId: bot.playerId });

        expect(decide).not.toHaveBeenCalled();
        expectNoEndTurn();
    });

    it('stops if the room is deleted during movement', async () => {
        jest.spyOn(turn, 'initializeTurn').mockReturnValue(movePoints);
        const execute = jest.spyOn(turn, 'executeStep');
        jest.mocked(turn.applyMoveStepDelay).mockImplementationOnce(async () => { findGame.mockReturnValue(undefined); });
        await runTurn();

        expect(execute).toHaveBeenCalledTimes(1);
        expectNoEndTurn();
    });
});
