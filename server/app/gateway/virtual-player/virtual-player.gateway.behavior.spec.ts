import { createVirtualPlayerHarness } from '@app/test-utils/virtual-player-harness.test-utils';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { ProfileType } from '@common/enums/profile-type.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Player } from '@common/interfaces/player.interface';

describe('Virtual player behavior through complete turns', () => {
    const movePoints = 4;
    const maxDecisions = 20;
    const farX = 3;
    const profiles = [ProfileType.Aggressive, ProfileType.Defensive];
    let h: ReturnType<typeof createVirtualPlayerHarness>;

    beforeEach(() => {
        h = createVirtualPlayerHarness();
        jest.mocked(h.turn.initializeTurn).mockReturnValue(movePoints);
        const decide = h.turn.decideNextAction.bind(h.turn);
        let decisions = 0;
        jest.spyOn(h.turn, 'decideNextAction').mockImplementation((...args) => {
            if (++decisions > maxDecisions) throw new Error('Bot did not finish its turn');
            return decide(...args);
        });
    });

    const line = (types: TileType[]) => {
        h.game.board.tiles = types.map((type, x) => ({
            position: { x, y: 0 }, type, items: [],
            player: h.game.players.find(player => player.position?.x === x && player.position.y === 0),
        }));
    };
    const place = (player: Player, x: number, y = 0) => {
        for (const current of h.game.board.tiles) if (current.player === player) current.player = undefined;
        player.position = { x, y };
        const tile = h.game.board.tiles.find(current => current.position.x === x && current.position.y === y);
        if (tile) tile.player = player;
    };
    const expectEndTurn = () => expect(h.events.emit).toHaveBeenCalledWith(
        TurnEvents.EndTurn, { roomId: h.game.roomId, playerId: h.bot.playerId },
    );
    const expectCombat = (enemy: Player) => {
        expect(h.events.emit).toHaveBeenCalledWith(CombatEvents.StartVirtualPlayerCombat, expect.objectContaining({
            attacker: expect.objectContaining({ player: h.bot }), defender: expect.objectContaining({ player: enemy }),
        }));
        expect(h.events.emit).not.toHaveBeenCalledWith(TurnEvents.EndTurn, expect.anything());
    };
    const expectNoCombat = () => expect(h.events.emit).not.toHaveBeenCalledWith(
        CombatEvents.StartVirtualPlayerCombat, expect.anything(),
    );

    it('pursues an enemy in classic mode and starts combat after moving into range', async () => {
        h.game.gameMode = GameType.Classic;
        line(Array.from({ length: 6 }, () => TileType.Moon));
        const enemyX = 5;
        place(h.nextPlayer, enemyX);
        await h.runTurn();

        expect(h.bot.position).toEqual({ x: 4, y: 0 });
        expect(h.bot.movesLeft).toBe(0);
        expectCombat(h.nextPlayer);
    });

    it('can still attack an adjacent enemy with zero movement points', async () => {
        h.game.gameMode = GameType.Classic;
        jest.mocked(h.turn.initializeTurn).mockReturnValue(0);
        place(h.nextPlayer, 1);
        await h.runTurn();

        expect(h.bot.position).toEqual({ x: 0, y: 0 });
        expectCombat(h.nextPlayer);
    });

    it('flees to safety instead of attacking in classic defensive mode', async () => {
        h.game.gameMode = GameType.Classic;
        h.bot.profile = ProfileType.Defensive;
        line(Array.from({ length: 5 }, () => TileType.Moon));
        place(h.bot, 2);
        place(h.nextPlayer, 1);
        jest.mocked(h.turn.initializeTurn).mockReturnValue(2);
        await h.runTurn();

        expect(h.bot.position).toEqual({ x: 4, y: 0 });
        expectNoCombat();
        expectEndTurn();
    });

    it('can close the starting door while fleeing without receiving a second action', async () => {
        h.game.gameMode = GameType.Classic;
        h.bot.profile = ProfileType.Defensive;
        line([TileType.Moon, TileType.OpenedDoor, TileType.Moon, TileType.Moon]);
        place(h.bot, 1);
        place(h.nextPlayer, 0);
        jest.mocked(h.turn.initializeTurn).mockReturnValue(2);
        await h.runTurn();

        expect(h.bot.position).toEqual({ x: 3, y: 0 });
        expect(h.game.board.tiles[1].type).toBe(TileType.ClosedDoor);
        expect(h.bot.hasAction).toBe(false);
        expectNoCombat();
        expectEndTurn();
    });

    it.each([
        { mode: GameType.Classic, profile: ProfileType.Aggressive },
        { mode: GameType.Classic, profile: ProfileType.Defensive },
        { mode: GameType.Ctf, profile: ProfileType.Aggressive },
        { mode: GameType.Ctf, profile: ProfileType.Defensive },
    ])('ends normally when a wall makes the objective unreachable ($mode, $profile)', async ({ mode, profile }) => {
        h.game.gameMode = mode;
        h.bot.profile = profile;
        line([TileType.Ice, TileType.Wall, TileType.Ice, TileType.Moon]);
        if (mode === GameType.Ctf) h.game.board.tiles[3].items = [{ type: ObjectType.Flag }];
        place(h.nextPlayer, farX);
        await h.runTurn();

        expect(h.bot.position).toEqual({ x: 0, y: 0 });
        expectNoCombat();
        expectEndTurn();
    });

    it.each(profiles)('attacks an enemy blocking the base while carrying the flag (%s)', async profile => {
        h.bot.profile = profile;
        h.bot.hasFlag = true;
        place(h.bot, 1);
        place(h.nextPlayer, 0);
        await h.runTurn();

        expect(h.bot.hasFlag).toBe(true);
        expectCombat(h.nextPlayer);
    });

    it.each(profiles)('protects an allied flag carrier by attacking the adjacent enemy (%s)', async profile => {
        h.bot.profile = profile;
        const ally = {
            playerId: 'ally', isActive: true, hasFlag: true, position: { x: 3, y: 0 }, character: { characterName: 'Ally' },
        } as Player;
        h.game.players.push(ally);
        h.game.teams[0].members.push(ally);
        place(ally, farX);
        place(h.nextPlayer, 1);
        await h.runTurn();

        expectCombat(h.nextPlayer);
    });

    it.each(profiles)('does not attack an ally blocking its route to the objective (%s)', async profile => {
        h.bot.profile = profile;
        const ally = {
            playerId: 'ally', isActive: true, hasFlag: true, position: { x: 1, y: 0 }, character: { characterName: 'Ally' },
        } as Player;
        h.game.players.push(ally);
        h.game.teams[0].members.push(ally);
        place(ally, 1);
        place(h.nextPlayer, farX);
        await h.runTurn();

        expectNoCombat();
        expect(ally.position).toEqual({ x: 1, y: 0 });
        expectEndTurn();
    });

    it('attacks an adjacent enemy flag carrier with an aggressive profile', async () => {
        h.nextPlayer.hasFlag = true;
        h.nextPlayer.initPosition = { x: 3, y: 0 };
        place(h.nextPlayer, 1);
        await h.runTurn();

        expectCombat(h.nextPlayer);
    });

    it('intercepts an enemy carrier at their base with a defensive profile', async () => {
        h.bot.profile = ProfileType.Defensive;
        h.nextPlayer.hasFlag = true;
        h.nextPlayer.initPosition = { x: 3, y: 0 };
        await h.runTurn();

        expect(h.bot.position).toEqual(h.nextPlayer.initPosition);
        expectNoCombat();
        expectEndTurn();
    });

    it.each(profiles)('can use a teleporter in both directions to bring the flag home (%s)', async profile => {
        const destinationX = 5;
        const targetX = 6;
        h.bot.profile = profile;
        h.game.board.tiles = [0, 1, destinationX, targetX].map(x => {
            const base = { position: { x, y: 0 }, type: TileType.Ice, items: [] };
            return {
                ...base, type: x === 1 || x === destinationX ? TileType.Teleportation : TileType.Ice,
                items: x === targetX ? [{ type: ObjectType.Flag }] : [], player: x === 0 ? h.bot : undefined,
                teleportationData: x === 1 || x === destinationX ? { sharedId: 'pair', pairIndex: 1, overWrittenTile: base } : undefined,
            };
        });
        jest.mocked(h.turn.initializeTurn).mockReturnValue(0);
        await h.runTurn();

        expect(h.bot.position).toEqual(h.bot.initPosition);
        expect(h.bot.hasFlag).toBe(true);
        expect(h.emit).toHaveBeenCalledWith('gameOverCTF', h.bot);
    });

    it.each(profiles)('can board and move a shuttle without restoring the action needed to leave it (%s)', async profile => {
        h.bot.profile = profile;
        line([TileType.Moon, TileType.Sky, TileType.Sky, TileType.Moon]);
        h.game.board.tiles[1].items = [{ type: ObjectType.Shuttle }];
        h.game.board.tiles[3].items = [{ type: ObjectType.Flag }];
        await h.runTurn();

        expect(h.bot.position).toEqual({ x: 2, y: 0 });
        expect(h.bot.isOnShuttle).toBe(true);
        expect(h.bot.hasAction).toBe(false);
        expect(h.bot.movesLeft).toBe(2);
        expect(h.game.board.tiles[2].items).toContainEqual({ type: ObjectType.Shuttle });
        expectEndTurn();
    });
});
