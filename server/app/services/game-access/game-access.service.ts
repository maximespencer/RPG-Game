import { FriendshipsService } from '@app/services/friendships/friendships.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { GameAccess } from '@common/enums/game-access.enum';
import { Game } from '@common/interfaces/game.interface';
import { JoinableGame } from '@common/interfaces/joinable-game.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class GameAccessService {
    constructor(
        private readonly roomsService: RoomsService,
        private readonly friendshipsService: FriendshipsService,
    ) {}

    async canAccess(game: Game, userId: string): Promise<boolean> {
        if (!game || !userId) return false;
        if (game.access !== GameAccess.FriendsOnly) return true;
        if (!game.organizerUserId) return false;
        if (game.organizerUserId === userId) return true;
        return this.friendshipsService.areFriends(game.organizerUserId, userId);
    }

    async getVisibleJoinableGames(userId: string): Promise<JoinableGame[]> {
        const candidates = this.roomsService.listedGames();
        const visibility = await Promise.all(candidates.map((game) => this.canAccess(game, userId)));
        return candidates
            .filter((_, index) => visibility[index])
            .map((game) => ({
                ...game,
                mapImage: this.roomsService.mapImageOf(game.roomId),
                isFull: this.roomsService.isFull(game),
            }));
    }
}
