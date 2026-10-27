import { VIRTUAL_PLAYER_CONSTS } from '@app/constants/virtual-player.consts';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { AGGRESSIVE_BOT_NAMES, DEFENSIVE_BOT_NAMES } from '@app/utils/bot-names.utils';
import { EXCLUSIVE_GAME_AVATARS } from '@common/constants/boutique.const';
import { BONUS_VALUE, DEFAULT_VALUE } from '@common/constants/combat.consts';
import { AttributeEnum, BonusPlus2, DiceBonus } from '@common/enums/attribute.enum';
import { ProfileType } from '@common/enums/profile-type.enum';
import { Avatar } from '@common/interfaces/avatar.interface';
import { Character } from '@common/interfaces/character.interface';
import { Game } from '@common/interfaces/game.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Injectable } from '@nestjs/common';

const EXCLUSIVE_AVATARS = new Set(Object.values(EXCLUSIVE_GAME_AVATARS));

@Injectable()
export class VirtualPlayerService {
    constructor(private roomsService: RoomsService) {}

    createVirtualPlayer(gameId: string, profile: ProfileType) {
        const game = this.roomsService.findGameByRoomId(gameId);
        if (!game) return;

        const avatar = this.selectAvailableAvatar(game);
        if (!avatar) return;

        const name = this.generateUniqueName(game, profile);
        const character = this.generateCharacter(name, avatar, profile);

        const virtualPlayer: VirtualPlayer = this.buildVirtualPlayer(character, profile);

        this.addPlayerToGame(game, virtualPlayer);

        return virtualPlayer;
    }

    private selectAvailableAvatar(game: Game) {
        // Exclusive avatars stay free for the players who bought them.
        const available = game.availableAvatars.filter(avatar => !avatar.isTaken && !EXCLUSIVE_AVATARS.has(avatar.avatar));
        if (available.length === 0) return null;
        const selected = available[Math.floor(Math.random() * available.length)];
        this.roomsService.updateAvatarStatus(game, selected.avatar, true);
        return selected;
    }

    private generateUniqueName(game: Game, profile: ProfileType) {
        const names = profile === ProfileType.Aggressive ? AGGRESSIVE_BOT_NAMES : DEFENSIVE_BOT_NAMES;
        const taken = game.players.map(player => player.character.characterName);

        const availableNames = names.filter(name => !taken.includes(name));

        let uniqueName: string;
        do {
            uniqueName = availableNames[Math.floor(Math.random() * availableNames.length)];
        } while (taken.includes(uniqueName));

        return uniqueName;
    }

    private generateCharacter(name: string, avatar: Avatar, profile: ProfileType) {
        return {
            characterName: name,
            avatarSelected: avatar,
            bonusPlus2: (Math.random() < VIRTUAL_PLAYER_CONSTS.randomTieBreakProbability ? AttributeEnum.Life : AttributeEnum.Speed) as BonusPlus2,
            diceBonus: (profile === ProfileType.Aggressive ? AttributeEnum.Attack : AttributeEnum.Defense) as DiceBonus,
        };
    }

    private buildVirtualPlayer(character: Character, profile: ProfileType): VirtualPlayer {
        const nLifePoints = character.bonusPlus2 === AttributeEnum.Life ? BONUS_VALUE : DEFAULT_VALUE;

        return {
            character,
            isOrganizer: false,
            isActive: true,
            socketId: '',
            position: undefined,
            initPosition: undefined,
            playerId: `bot-${Date.now()}-${Math.floor(Math.random() * VIRTUAL_PLAYER_CONSTS.idRandomMax)}`,
            nWins: 0,
            nLifePoints,
            profile,
            isVirtual: true,
        };
    }

    private addPlayerToGame(game: Game, player: VirtualPlayer) {
        game.players.push(player);
        if (game.players.length >= game.maxPlayers) game.isLocked = true;
    }
}
