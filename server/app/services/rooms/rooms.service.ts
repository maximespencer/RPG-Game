import { MAX_PLAYERS_PER_BOARD_SIZE } from '@common/constants/max-players-by-board.consts';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { GameAccess } from '@common/enums/game-access.enum';
import { Board } from '@common/interfaces/board.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Player } from '@common/interfaces/player.interface';
import { Injectable } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class RoomsService {
    private games: Game[] = [];
    // roomId -> (account id -> playerId) of the humans who dropped out of a drop-in/drop-out game:
    // coming back hands them their old entry, so their wins and stats (keyed by playerId) carry over.
    private departures = new globalThis.Map<string, globalThis.Map<string, string>>();
    // roomId -> its map's preview image, taken when the game is created: the map may be edited or
    // deleted while the game runs (3.6.1.87-88), the game list still shows what is being played.
    private mapImages = new globalThis.Map<string, string>();
    private readonly deleted = new Subject<string>();

    // The roomId of every game removed, whatever ended it (cancelled, abandoned, won): the game
    // lists listen here, so a game never outlives its card (3.5.1.10).
    readonly deletedRooms: Observable<string> = this.deleted.asObservable();

    // What the game lists show: every waiting room, plus every started drop-in/drop-out game. A full
    // one stays listed, marked full (3.5.1.5), instead of disappearing.
    listedGames() {
        return this.games.filter((game) => !game.hasStarted || !!game.isDropInDropOut);
    }

    // No seat left: in a waiting room every player holds one, in a started game only the active ones.
    isFull(game: Game): boolean {
        const seated = game.hasStarted ? this.countActivePlayers(game) : game.players.length;
        return seated >= game.maxPlayers;
    }

    canDropIn(game: Game): boolean {
        return !!game?.hasStarted && !!game.isDropInDropOut && this.countActivePlayers(game) < game.maxPlayers;
    }

    // Players who left a started game stay in its list (inactive) for the stats: only active ones hold a seat.
    countActivePlayers(game: Game): number {
        return game.players.filter((player) => player.isActive).length;
    }

    findStartedGameBySocketId(socketId: string) {
        return this.games.find((game) => game.hasStarted && game.players.some((player) => player.isActive && player.socketId === socketId));
    }

    recordDeparture(roomId: string, userId: string, playerId: string): void {
        if (!this.departures.has(roomId)) this.departures.set(roomId, new globalThis.Map());
        this.departures.get(roomId).set(userId, playerId);
    }

    // Consumed on the way back in: a second drop-out records it again.
    takeDeparture(roomId: string, userId: string): string | undefined {
        const roomDepartures = this.departures.get(roomId);
        const playerId = roomDepartures?.get(userId);
        roomDepartures?.delete(userId);
        return playerId;
    }

    createGame(map: Map, player: Player, organizerUserId = '', access = GameAccess.Public) {
        const roomId = uuidv4();
        const nMaxPlayers = MAX_PLAYERS_PER_BOARD_SIZE[map.size as BoardSize];
        const avatars = Object.values(AvatarEnum).map((avatar) => ({
            avatar,
            isTaken: false
        }));
        const game: Game = {
            roomId,
            organizerUserId,
            access,
            players: [player],
            mapId: map._id,
            maxPlayers: nMaxPlayers,
            isLocked: false,
            availableAvatars: avatars,
            board: this.boardToGameBoard(map.board),
            boardSize: map.size,
            isDebug: false,
            gameMode: map.mode,
        };

        this.games.push(game);
        if (map.image) this.mapImages.set(roomId, map.image);

        return game;
    }

    mapImageOf(roomId: string): string | null {
        return this.mapImages.get(roomId) ?? null;
    }

    boardToGameBoard(board: Board): GameBoard {
        const gameTiles: GameTile[] = board.tiles.map(tile => {
            const items: ObjectItem[] = tile.item ? [tile.item] : [];

            return {
                type: tile.type,
                position: tile.position,
                player: tile.player ?? null,
                teleportationData: tile.teleportationData ?? undefined,

                items,
            };
        });

        return {
            ...board,
            tiles: gameTiles,
        };
    }
    findGameByRoomId(roomId: string) {
        return this.games.find((game) => game.roomId === roomId);
    }

    // A game still in its waiting room has no current player: TurnService sets one once it starts.
    findWaitingGameBySocketId(socketId: string) {
        return this.games.find((game) => !game.currPlayer && game.players.some((player) => player.socketId === socketId));
    }

    deleteGame(roomId: string) {
        this.games = this.games.filter((game) => game.roomId !== roomId);
        this.departures.delete(roomId);
        this.mapImages.delete(roomId);
        this.deleted.next(roomId);
    }

    joinGame<T extends Player>(roomId: string, player: T) {
        const game = this.findGameByRoomId(roomId);

        if (!game || game.isLocked) {
            return null;

        }
        this.setPlayerName(player, game);

        if (game.players.length >= game.maxPlayers) {
            game.isLocked = true;
        }

        game.players.push(player);

        return game;
    }

    // TO EVENTUALLY USE PLAYER ID INSTEAD OF SOCKET ID (ASK TEAM FOR CONSENSUS)
    removePlayer(roomId: string, targetSocketId: string) {
        const game = this.findGameByRoomId(roomId);
        if (!game) return null;
        const removedPlayer = game.players.find(player => player.socketId === targetSocketId);
        game.players = game.players.filter((player) => player.socketId !== targetSocketId);
        const avatar = removedPlayer?.character?.avatarSelected;
        if (avatar) {
            const avatarPath = removedPlayer.character.avatarSelected.avatar;
            this.updateAvatarStatus(game, avatarPath, false);
        }

        if (game.isLocked && game.players.length < game.maxPlayers) {
            game.isLocked = false;
        }
        return game;
    }

    removeBot(roomId: string, botPlayerId: string) {
        const game = this.findGameByRoomId(roomId);
        if (!game) return null;

        const bot = game.players.find(player => player.playerId === botPlayerId);
        if (!bot) return null;

        game.players = game.players.filter(player => player !== bot);

        const avatar = bot.character?.avatarSelected;
        if (avatar) this.updateAvatarStatus(game, avatar.avatar, false);

        if (game.isLocked && game.players.length < game.maxPlayers) {
            game.isLocked = false;
        }

        return bot;
    }

    updateAvatarStatus(game: Game, avatarToUpdate: AvatarEnum, taken: boolean): void {
        const avatarObj = game.availableAvatars?.find(avatar => avatar.avatar === avatarToUpdate);
        if (avatarObj) avatarObj.isTaken = taken;
    }

    // [exclude]: a returning player's own old entry, whose name must not count as taken.
    setPlayerName(player: Player, game: Game, exclude?: Player) {
        const baseName = player.character.characterName;
        const takenNames = game.players.filter(foundPlayer => foundPlayer !== exclude).map(foundPlayer => foundPlayer.character.characterName);
        if (!takenNames.includes(baseName)) {
            player.character.characterName = baseName;
            return;
        }
        const suffixes = takenNames
            .map(name => {
                const match = name.match(new RegExp(`^${baseName}-(\\d+)$`));
                return match ? parseInt(match[1], 10) : null;
            })
            .filter((filtrednumber): filtrednumber is number => filtrednumber !== null)
            .sort((a, b) => a - b);
        let nextNumber = 2;
        for (const num of suffixes) {
            if (num === nextNumber) nextNumber++;
            else if (num > nextNumber) break;
        }

        player.character.characterName = `${baseName}-${nextNumber}`;
    }

    getTeamOfPlayer(game: Game, playerName: string) {
        for (const team of game.teams) {
            if (team.members.some(player => player.character.characterName === playerName)) {
                return team.name;
            }
        }
        return undefined;
    }

    findPlayer(game: Game, playerName: string): Player | null {
       const player = game.players.find(
            playerFound => playerFound.character.characterName === playerName
        );
        return player ?? null; 
    }

    getPlayersForAction(game: Game, currPlayerName: string, targetPlayerName) {
        const currPlayer = this.findPlayer(game, currPlayerName);
        const targetPlayer = this.findPlayer(game, targetPlayerName);
        return { currPlayer, targetPlayer };
    }

    canStartGame(game: Game): boolean {
        if (!game || !game.players) return false;

        if (game.gameMode === GameType.Ctf) {
            return game.players.length >= 2 && game.players.length % 2 === 0;
        }

        return game.players.length >= 2;
    }

}
