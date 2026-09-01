import { RoomsService } from '@app/services/rooms/rooms.service';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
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
    ) {}

    createGame(client: Socket, map: Map, player: Player): { game?: Game, error?: SocketError } {
        if (!map || !player) {
            return { error: { code: SocketErrorCode.INVALID_DATA, message: Messages.InvalidData } };
        }
        const game = this.roomsService.createGame(map, player);

        player.socketId = client.id;

        if (player.character.avatarSelected) {
            const selectedAvatar = player.character.avatarSelected.avatar;
            this.roomsService.updateAvatarStatus(game, selectedAvatar, true);
        }

        return { game };
    }

    joinGame(client: Socket, roomId: string, player: Player, game: Game): { updatedGame?: Game, error?: SocketError } {
        if (!player) return { error: { code: SocketErrorCode.INVALID_DATA, message: Messages.InvalidData } };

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
}
