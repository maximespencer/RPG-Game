import { AccountIdentity } from '@app/services/auth/auth.service';
import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { makeGameBoard } from '@app/test-utils/make-board.function.test-utils';
import { BONUS_VALUE, DEFAULT_VALUE } from '@common/constants/combat.consts';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { Team } from '@common/enums/team.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Character } from '@common/interfaces/character.interface';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Test, TestingModule } from '@nestjs/testing';
import { DropInDropOutService } from './drop-in-drop-out.service';

const IDENTITY: AccountIdentity = { username: 'Carl', avatar: 'assets/profile-avatars/profile1.webp', nameColor: 'name-color-gold' };

const AVATARS = Object.values(AvatarEnum);

const makePlayer = (playerId: string, name: string, avatar: AvatarEnum, overrides: Partial<Player> = {}): Player => ({
    playerId,
    socketId: `socket-${playerId}`,
    isOrganizer: false,
    isActive: true,
    nWins: 0,
    nLifePoints: DEFAULT_VALUE,
    character: {
        characterName: name,
        avatarSelected: { avatar, isTaken: false },
        bonusPlus2: AttributeEnum.Speed,
        diceBonus: AttributeEnum.Attack,
    } as Character,
    ...overrides,
});

describe('DropInDropOutService', () => {
    let service: DropInDropOutService;
    let roomsService: RoomsService;
    let game: Game;
    let organizer: Player;
    let other: Player;

    const tileAt = (position: Vec2) => game.board.tiles.find((tile) => tile.position.x === position.x && tile.position.y === position.y);

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [DropInDropOutService, RoomsService, GameService],
        }).compile();

        service = module.get(DropInDropOutService);
        roomsService = module.get(RoomsService);

        organizer = makePlayer('p1', 'Alice', AVATARS[0], { isOrganizer: true, position: { x: 0, y: 0 }, initPosition: { x: 0, y: 0 } });
        other = makePlayer('p2', 'Bob', AVATARS[1], { position: { x: 9, y: 9 }, initPosition: { x: 9, y: 9 } });
        const map = { _id: 'map', size: BoardSize.Small, mode: GameType.Classic, board: { tiles: [] } } as unknown as Map;
        game = roomsService.createGame(map, organizer);
        game.players.push(other);
        game.board = makeGameBoard(BoardSize.Small, TileType.Moon);
        tileAt(organizer.position).player = organizer;
        tileAt(other.position).player = other;
        roomsService.updateAvatarStatus(game, AVATARS[0], true);
        roomsService.updateAvatarStatus(game, AVATARS[1], true);
        Object.assign(game, { maxPlayers: 4, hasStarted: true, isLocked: true, isDropInDropOut: true, freeStartingPoints: [{ x: 0, y: 9 }] });
    });

    describe('dropIn', () => {
        it('should seat a newcomer on a free starting point with 0 wins and full life points', () => {
            const incoming = makePlayer('p3', 'Carl', AVATARS[2], { nWins: 4, nLifePoints: 1 });
            incoming.character.bonusPlus2 = AttributeEnum.Life;

            const { player, isReturning, error } = service.dropIn(game, incoming, 'socket-new', 'user3', IDENTITY);

            expect(error).toBeUndefined();
            expect(isReturning).toBe(false);
            expect(player).toBe(incoming);
            expect(game.players).toContain(incoming);
            expect(player).toEqual(
                expect.objectContaining({ socketId: 'socket-new', isActive: true, isOrganizer: false, nWins: 0, nLifePoints: BONUS_VALUE }),
            );
            expect(player.position).toEqual({ x: 0, y: 9 });
            expect(player.initPosition).toEqual({ x: 0, y: 9 });
            expect(tileAt({ x: 0, y: 9 }).player).toBe(player);
            expect(tileAt({ x: 0, y: 9 }).items).toContainEqual({ type: ObjectType.StartingPoint });
            expect(game.freeStartingPoints).toEqual([]);
            expect(game.availableAvatars.find((avatar) => avatar.avatar === AVATARS[2]).isTaken).toBe(true);
        });

        it('should keep the starting point but use the nearest free tile when someone stands on it', () => {
            game.freeStartingPoints = [{ x: 9, y: 9 }];

            const { player } = service.dropIn(game, makePlayer('p3', 'Carl', AVATARS[2]), 'socket-new', 'user3', IDENTITY);

            expect(player.initPosition).toEqual({ x: 9, y: 9 });
            expect(player.position).not.toEqual({ x: 9, y: 9 });
            expect(tileAt(player.position).player).toBe(player);
            expect(tileAt({ x: 9, y: 9 }).player).toBe(other);
        });

        it('should give a returning account its old entry back exactly as it was, whatever it sends', () => {
            const character = other.character;
            other.nWins = 2;
            other.nLifePoints = 1;
            service.dropOut(game, other, 'user2');
            other.isActive = false;

            const { player, isReturning } = service.dropIn(game, makePlayer('fresh-id', 'Bobby', AVATARS[3]), 'socket-back', 'user2', IDENTITY);

            expect(isReturning).toBe(true);
            expect(player).toBe(other);
            expect(player.playerId).toBe('p2');
            expect(player.character).toBe(character);
            expect(player.character.characterName).toBe('Bob');
            expect(player.nWins).toBe(2);
            expect(player.nLifePoints).toBe(DEFAULT_VALUE);
            expect(player.isActive).toBe(true);
            expect(player.socketId).toBe('socket-back');
            expect(game.players.length).toBe(2);
            expect(game.availableAvatars.find((avatar) => avatar.avatar === AVATARS[3]).isTaken).toBe(false);
        });

        it('should seat a returning account without asking for a character', () => {
            other.isActive = false;
            roomsService.recordDeparture(game.roomId, 'user2', other.playerId);

            const { player, needsCharacter } = service.dropIn(game, null, 'socket-back', 'user2', IDENTITY);

            expect(needsCharacter).toBeUndefined();
            expect(player).toBe(other);
        });

        it('should ask a newcomer for a character first, without spending anything', () => {
            const { player, needsCharacter } = service.dropIn(game, null, 'socket-new', 'user3', IDENTITY);

            expect(needsCharacter).toBe(true);
            expect(player).toBeUndefined();
            expect(game.players.length).toBe(2);
            expect(game.freeStartingPoints.length).toBe(1);
        });

        it('should let a returning player drop out and back in again', () => {
            service.dropOut(game, other, 'user2');
            other.isActive = false;
            service.dropIn(game, null, 'socket-back', 'user2', IDENTITY);

            service.dropOut(game, other, 'user2');
            other.isActive = false;
            const { player } = service.dropIn(game, null, 'socket-again', 'user2', IDENTITY);

            expect(player).toBe(other);
            expect(player.socketId).toBe('socket-again');
        });

        it('should give the seat of a player who is away to someone else', () => {
            game.maxPlayers = 2;
            service.dropOut(game, other, 'user2');
            other.isActive = false;

            const { player, error } = service.dropIn(game, makePlayer('p3', 'Carl', AVATARS[2]), 'socket-new', 'user3', IDENTITY);

            expect(error).toBeUndefined();
            expect(player.character.characterName).toBe('Carl');
            expect(service.dropIn(game, null, 'socket-back', 'user2', IDENTITY).error?.code).toBe(SocketErrorCode.GAME_LOCKED);
            expect(roomsService.takeDeparture(game.roomId, 'user2')).toBe('p2');
        });

        it('should rename a newcomer whose account name is taken', () => {
            const { player } = service.dropIn(game, makePlayer('p3', 'Alice', AVATARS[2]), 'socket-new', 'user3', { ...IDENTITY, username: 'Alice' });
            expect(player.character.characterName).toBe('Alice-2');
        });

        it('should put a CTF newcomer in the team with fewer active players', () => {
            game.gameMode = GameType.Ctf;
            game.teams = [
                { name: Team.TeamA, members: [organizer] },
                { name: Team.TeamB, members: [other] },
            ];
            other.isActive = false;

            const { player } = service.dropIn(game, makePlayer('p3', 'Carl', AVATARS[2]), 'socket-new', 'user3', IDENTITY);

            expect(game.teams[1].members).toContain(player);
            expect(game.teams[0].members).not.toContain(player);
        });

        it('should refuse when the option is off', () => {
            game.isDropInDropOut = false;
            const { error } = service.dropIn(game, makePlayer('p3', 'Carl', AVATARS[2]), 'socket-new', 'user3', IDENTITY);
            expect(error).toEqual({ code: SocketErrorCode.GAME_LOCKED, message: Messages.DropInUnavailable });
        });

        it('should refuse when every seat is taken', () => {
            game.maxPlayers = 2;
            const { error } = service.dropIn(game, makePlayer('p3', 'Carl', AVATARS[2]), 'socket-new', 'user3', IDENTITY);
            expect(error).toEqual({ code: SocketErrorCode.GAME_LOCKED, message: Messages.GameLocked });
        });

        it('should refuse a taken avatar', () => {
            const { error } = service.dropIn(game, makePlayer('p3', 'Carl', AVATARS[0]), 'socket-new', 'user3', IDENTITY);
            expect(error?.message).toBe(Messages.AvatarNotFound);
        });

        it('should refuse a playerId already in the game', () => {
            const { error } = service.dropIn(game, makePlayer('p2', 'Carl', AVATARS[2]), 'socket-new', 'user3', IDENTITY);
            expect(error?.message).toBe(Messages.DuplicatePlayer);
        });

        it('should refuse a player without an id', () => {
            const { error } = service.dropIn(game, makePlayer('  ', 'Carl', AVATARS[2]), 'socket-new', 'user3', IDENTITY);
            expect(error?.code).toBe(SocketErrorCode.INVALID_DATA);
        });
    });

    describe('dropOut', () => {
        it('should free the starting point, remember the player and keep their avatar for them', () => {
            game.freeStartingPoints = [];

            service.dropOut(game, other, 'user2');

            expect(game.freeStartingPoints).toEqual([{ x: 9, y: 9 }]);
            expect(game.availableAvatars.find((avatar) => avatar.avatar === AVATARS[1]).isTaken).toBe(true);
            expect(roomsService.takeDeparture(game.roomId, 'user2')).toBe('p2');
        });

        it('should not remember anyone, and free the avatar, when the option is off', () => {
            game.isDropInDropOut = false;
            service.dropOut(game, other, 'user2');
            expect(roomsService.takeDeparture(game.roomId, 'user2')).toBeUndefined();
            expect(game.availableAvatars.find((avatar) => avatar.avatar === AVATARS[1]).isTaken).toBe(false);
        });

        it('should not remember a virtual player', () => {
            other.isVirtual = true;
            service.dropOut(game, other, 'user2');
            expect(roomsService.takeDeparture(game.roomId, 'user2')).toBeUndefined();
        });

        it('should not free the same starting point twice', () => {
            game.freeStartingPoints = [{ x: 9, y: 9 }];
            service.dropOut(game, other, undefined);
            expect(game.freeStartingPoints).toEqual([{ x: 9, y: 9 }]);
        });
    });
});
