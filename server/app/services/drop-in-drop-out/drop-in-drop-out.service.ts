import { AccountIdentity } from '@app/services/auth/auth.service';
import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { BONUS_VALUE, DEFAULT_VALUE } from '@common/constants/combat.consts';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { SocketError } from '@common/interfaces/socket-error.interface';
import { Injectable } from '@nestjs/common';

export interface DropInResult {
    player?: Player;
    isReturning?: boolean;
    // No character yet and nothing to come back to: the client has to make one first.
    needsCharacter?: boolean;
    error?: SocketError;
}

/**
 * Seats players joining a started game and frees the seat of those leaving it.
 */
@Injectable()
export class DropInDropOutService {
    constructor(
        private readonly roomsService: RoomsService,
        private readonly gameService: GameService,
    ) {}

    /**
     * Seats a player in a started [game], with full life points. An account that dropped out of this
     * game before gets its very own entry back (name, avatar, attributes, wins and stats) whatever
     * [incoming] says; anyone else joins as [incoming] with 0 wins, or is told to make a character
     * first when [incoming] is missing. Either way the player wears the account's current [identity]
     * (profile avatar and username color), as on create/join.
     */
    dropIn(game: Game, incoming: Player | null, socketId: string, userId: string, identity: AccountIdentity): DropInResult {
        if (!this.roomsService.canDropIn(game)) {
            const message = game.isDropInDropOut ? Messages.GameLocked : Messages.DropInUnavailable;
            return { error: { code: SocketErrorCode.GAME_LOCKED, message } };
        }

        const returningId = this.roomsService.takeDeparture(game.roomId, userId);
        const previous = game.players.find((existing) => !existing.isActive && existing.playerId === returningId);
        if (previous) {
            // Only what may have been equipped meanwhile: the name stays the one the others knew.
            previous.accountAvatar = identity.avatar;
            previous.accountNameColor = identity.nameColor;
            const comeback = this.seat(game, previous, socketId, true);
            // Still away: the record stays for the next try.
            if (comeback.error) this.roomsService.recordDeparture(game.roomId, userId, previous.playerId);
            return comeback;
        }

        if (!incoming) return { needsCharacter: true };
        if (!DropInDropOutService.isValidPlayer(incoming)) return { error: { code: SocketErrorCode.INVALID_DATA, message: Messages.InvalidData } };

        const avatar = game.availableAvatars?.find((available) => available.avatar === incoming.character.avatarSelected?.avatar);
        if (!avatar || avatar.isTaken) return { error: { code: SocketErrorCode.INVALID_DATA, message: Messages.AvatarNotFound } };
        if (game.players.some((existing) => existing.playerId === incoming.playerId)) {
            return { error: { code: SocketErrorCode.INVALID_DATA, message: Messages.DuplicatePlayer } };
        }

        // A player is the account that joined (3.5.1.9): whatever name or avatar the client sent is replaced.
        incoming.character.characterName = identity.username;
        this.roomsService.setPlayerName(incoming, game);
        Object.assign(incoming, {
            isOrganizer: false,
            isVirtual: false,
            nWins: 0,
            accountAvatar: identity.avatar,
            accountNameColor: identity.nameColor,
        });
        const result = this.seat(game, incoming, socketId, false);
        if (result.error) return result;

        avatar.isTaken = true;
        game.players.push(incoming);
        this.gameService.assignTeam(game, incoming);
        return result;
    }

    /**
     * Frees what [player] held: their seat and starting point. In a drop-in/drop-out game a human is
     * remembered, and keeps their avatar reserved, so they can come back as they were.
     */
    dropOut(game: Game, player: Player, userId: string | undefined): void {
        this.gameService.releaseStartingPoint(game, player);

        const canComeBack = game.isDropInDropOut && !player.isVirtual && !!userId;
        if (canComeBack) {
            this.roomsService.recordDeparture(game.roomId, userId, player.playerId);
            return;
        }

        const avatar = player.character?.avatarSelected?.avatar;
        if (avatar) this.roomsService.updateAvatarStatus(game, avatar, false);
    }

    // Reused in place for a returning player: team lists and the stats hold this very object or its playerId.
    private seat(game: Game, player: Player, socketId: string, isReturning: boolean): DropInResult {
        Object.assign(player, {
            socketId,
            isActive: true,
            isFrozen: false,
            hasFlag: false,
            nLifePoints: DropInDropOutService.maxLifePoints(player),
        });

        if (!this.gameService.placeDroppedInPlayer(game, player)) {
            player.isActive = false;
            return { error: { code: SocketErrorCode.GAME_LOCKED, message: Messages.GameLocked } };
        }
        return { player, isReturning };
    }

    private static maxLifePoints(player: Player): number {
        return player.character.bonusPlus2 === AttributeEnum.Life ? BONUS_VALUE : DEFAULT_VALUE;
    }

    private static isValidPlayer(player: Player): boolean {
        return !!player?.character && typeof player.playerId === 'string' && player.playerId.trim().length > 0;
    }
}
