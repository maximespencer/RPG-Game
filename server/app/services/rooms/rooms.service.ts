import { MAX_PLAYERS_PER_BOARD_SIZE } from '@common/constants/max-players-by-board.consts';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Player } from '@common/interfaces/player.interface';
import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class RoomsService {
    private games: Game[] = [];

    sendUnlockedGames() {
        return this.games.filter((game) => !game.isLocked);
    }

    createGame(map: Map, player: Player) {
        const roomId = uuidv4();
        const nMaxPlayers = MAX_PLAYERS_PER_BOARD_SIZE[map.size as BoardSize];
        const avatars = Object.values(AvatarEnum).map((avatar) => ({
            avatar,
            isTaken: false
        }));
        const game: Game = {
            roomId,
            players: [player],
            mapId: map._id,
            maxPlayers: nMaxPlayers,
            isLocked: false,
            availableAvatars: avatars,
            board: this.boardToGameBoard(map.board),
            boardSize: map.size,
            isDebug: false,
            gameMode: map.mode,
            sanctuaryStates: {},
        };

        this.games.push(game);

        return game;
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

    private setPlayerName(player: Player, game: Game) {
        const baseName = player.character.characterName;
        const takenNames = game.players.map(foundPlayer => foundPlayer.character.characterName);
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
