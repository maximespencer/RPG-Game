import { AccountIdentity } from '@app/services/auth/auth.service';
import { canPlay } from '@app/services/map/map-access';
import { MapService } from '@app/services/map/map.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { GameAccess } from '@common/enums/game-access.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { Player } from '@common/interfaces/player.interface';
import { SocketError } from '@common/interfaces/socket-error.interface';
import { Injectable } from '@nestjs/common';
import { Socket } from 'socket.io';

@Injectable()
export class CharacterFormService {
    constructor(
        private readonly roomsService: RoomsService,
        private readonly mapService: MapService,
    ) {}

    // The client's copy of a map decides the player limit and the board: only the stored one the caller
    // may play (3.6.2.7 / 10 / 14) is trusted.
    async findPlayableMap(mapId: string | undefined, userId: string): Promise<Map | null> {
        if (typeof mapId !== 'string') return null;
        try {
            const map = await this.mapService.getMap(mapId);
            return canPlay(map, userId) ? (map as Map) : null;
        } catch {
            // Unknown id, or one that is not even a valid ObjectId.
            return null;
        }
    }

    createGame(
        client: Socket,
        map: Map,
        player: Player,
        identity: AccountIdentity,
        access = GameAccess.Public,
    ): { game?: Game, error?: SocketError } {
        if (!map || !CharacterFormService.isValidPlayer(player)) {
            return { error: { code: SocketErrorCode.INVALID_DATA, message: Messages.InvalidData } };
        }
        CharacterFormService.applyIdentity(player, identity);
        player.isOrganizer = true;
        const game = this.roomsService.createGame(map, player, client.data?.userId, access);

        player.socketId = client.id;

        if (player.character.avatarSelected) {
            const selectedAvatar = player.character.avatarSelected.avatar;
            this.roomsService.updateAvatarStatus(game, selectedAvatar, true);
        }

        return { game };
    }

    joinGame(client: Socket, roomId: string, player: Player, game: Game, identity: AccountIdentity): { updatedGame?: Game, error?: SocketError } {
        if (!CharacterFormService.isValidPlayer(player)) {
            return { error: { code: SocketErrorCode.INVALID_DATA, message: Messages.InvalidData } };
        }
        // Kicks target a playerId: two players sharing one would let the organizer kick the wrong one.
        if (game.players.some((existing) => existing.playerId === player.playerId)) {
            return { error: { code: SocketErrorCode.INVALID_DATA, message: Messages.DuplicatePlayer } };
        }
        CharacterFormService.applyIdentity(player, identity);
        player.isOrganizer = false;

        const requested = player.character?.avatarSelected;
        if (requested) {
            const avatarObj = game.availableAvatars.find(availableAvatar => availableAvatar.avatar === requested.avatar);
            if (!avatarObj || avatarObj.isTaken) return { error: { code: SocketErrorCode.INVALID_DATA, message: Messages.AvatarNotFound } };
            avatarObj.isTaken = true;
        }

        const updatedGame = this.roomsService.joinGame(roomId, player);
        if (!updatedGame) return { error: { code: SocketErrorCode.GAME_NOT_FOUND, message: Messages.GameNotFound } };

        player.socketId = client.id;

        return { updatedGame };
    }

    private static isValidPlayer(player: Player): boolean {
        return !!player?.character && typeof player.playerId === 'string' && player.playerId.trim().length > 0;
    }

    // A player is the account that joined (3.5.1.9): whatever name or avatar the client sent is replaced.
    private static applyIdentity(player: Player, identity: AccountIdentity): void {
        player.character.characterName = identity.username;
        player.accountAvatar = identity.avatar;
        player.accountNameColor = identity.nameColor;
    }
}
