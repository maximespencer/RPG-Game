import { VirtualPlayerGateway } from '@app/gateway/virtual-player/virtual-player.gateway';
import { AggressiveVirtualPlayerService } from '@app/services/aggressive-virtual-player/aggressive-virtual-player.service';
import { DefensiveVirtualPlayerService } from '@app/services/defensive-virtual-player/defensive-virtual-player.service';
import { GameAiService } from '@app/services/game-ai/game-ai.service';
import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { VirtualPlayerMovementService } from '@app/services/virtual-player-movement/virtual-player-movement.service';
import { MovementHelperService } from '@app/services/virtual-player-services/movement-helper/movement-helper.service';
import { MovementSimulationService } from '@app/services/virtual-player-services/movement-simulation/movement-simulation.service';
import { PathFinderService } from '@app/services/virtual-player-services/path-finder/path-finder.service';
import { VirtualPlayerTurnService } from '@app/services/virtual-player-turn/virtual-player-turn.service';
import { VirtualPlayerUtilitiesService } from '@app/services/virtual-player-utilities/virtual-player-utilities.service';
import { mockGameSinglePlayer } from '@app/test-utils/game-mocks.test-utils';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { ProfileType } from '@common/enums/profile-type.enum';
import { Team } from '@common/enums/team.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Server } from 'socket.io';

/** Real AI, pathfinding, simulation, movement and turn execution; only I/O and delays are mocked. */
export const createVirtualPlayerHarness = () => {
    const flagX = 3;
    const bot = {
        playerId: 'bot', isVirtual: true, isActive: true, profile: ProfileType.Aggressive,
        character: { characterName: 'Bot', bonusPlus2: AttributeEnum.Life },
        position: { x: 0, y: 0 }, initPosition: { x: 0, y: 0 },
        movesLeft: 0, hasAction: true, hasFlag: false,
    } as VirtualPlayer;
    const nextPlayer = {
        playerId: 'human', isActive: true, position: { x: 3, y: 1 }, character: { characterName: 'Human' },
    } as Player;
    const game: Game = {
        ...mockGameSinglePlayer(),
        gameMode: GameType.Ctf, currPlayer: bot, players: [bot, nextPlayer],
        teams: [{ name: Team.TeamA, members: [bot] }, { name: Team.TeamB, members: [nextPlayer] }],
        board: {
            tiles: Array.from({ length: 4 }, (_, x) => ({
                position: { x, y: 0 }, type: x === flagX ? TileType.Moon : TileType.Ice,
                items: x === flagX ? [{ type: ObjectType.Flag }] : [], player: x === 0 ? bot : undefined,
            })),
        },
    };
    const findGame = jest.fn().mockReturnValue(game);
    const rooms = {
        findGameByRoomId: findGame,
        findPlayer: jest.fn((currentGame: Game, name: string) =>
            currentGame.players.find(player => player.character?.characterName === name)),
        deleteGame: jest.fn(() => findGame.mockReturnValue(undefined)),
    } as unknown as RoomsService;
    const helper = new MovementHelperService();
    const movement = new VirtualPlayerMovementService(new PathFinderService(helper), new MovementSimulationService(helper), helper);
    const utils = new VirtualPlayerUtilitiesService(movement);
    const ai = new GameAiService(utils, new AggressiveVirtualPlayerService(utils), new DefensiveVirtualPlayerService(utils));
    const events = new EventEmitter2();
    jest.spyOn(events, 'emit');
    const turn = new VirtualPlayerTurnService(new GameService(rooms), ai, events);
    jest.spyOn(turn, 'applyDecisionDelay').mockResolvedValue(undefined);
    jest.spyOn(turn, 'applyMoveStepDelay').mockResolvedValue(undefined);
    jest.spyOn(turn, 'applyAfterActionDelay').mockResolvedValue(undefined);
    jest.spyOn(turn, 'applyDoorDelay').mockResolvedValue(undefined);
    jest.spyOn(turn, 'applyPostCombatDelay').mockResolvedValue(undefined);
    jest.spyOn(turn, 'initializeTurn').mockReturnValue(0);
    const gateway = new VirtualPlayerGateway(rooms, turn, events, {
        completeGame: jest.fn().mockResolvedValue(undefined),
    } as unknown as UserStatisticsService);
    const emit = jest.fn();
    gateway.server = { to: jest.fn().mockReturnValue({ emit }) } as unknown as Server;
    const runTurn = () => gateway.handleVirtualPlayerTurn({ roomId: game.roomId, game, virtualPlayer: bot });
    return { gateway, turn, ai, game, bot, nextPlayer, events, emit, findGame, runTurn };
};
