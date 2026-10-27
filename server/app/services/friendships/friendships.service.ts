import { FRIENDS_CHANGED_EVENT } from '@common/constants/friends.const';
import { FriendshipErrorCode } from '@common/enums/friendship-error-code.enum';
import {
    FriendProfileSummary,
    FriendRequestSummary,
    FriendSearchResult,
    FriendsChangedPayload,
    FriendsChangeKind,
    FriendsSnapshot,
} from '@common/interfaces/friends/friends.interface';
import { FriendshipsRepository } from '@app/services/friendships/friendships.repository';
import { SESSION_PRESENCE_CHANGED_EVENT, SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

const MINIMUM_SEARCH_LENGTH = 2;

@Injectable()
export class FriendshipsService {
    constructor(
        private readonly repository: FriendshipsRepository,
        private readonly presence: SessionPresenceService,
    ) {}

    getSnapshot(userId: string): Promise<FriendsSnapshot> {
        return this.repository.getSnapshot(userId);
    }

    searchProfiles(userId: string, rawTerm: string): Promise<FriendSearchResult[]> {
        const term = rawTerm.trim();
        if (term.length < MINIMUM_SEARCH_LENGTH) {
            throw new BadRequestException('La recherche doit contenir au moins deux caractères visibles');
        }
        return this.repository.searchProfiles(userId, term);
    }

    async sendRequest(userId: string, targetUserId: string): Promise<FriendRequestSummary> {
        if (userId === targetUserId) {
            throw new BadRequestException('Vous ne pouvez pas vous envoyer une demande d’amitié');
        }

        const result = await this.repository.createRequest(userId, targetUserId);
        switch (result.kind) {
            case 'created':
                this.presence.emitToUser(targetUserId, FRIENDS_CHANGED_EVENT, {
                    kind: 'requestReceived',
                    requestId: result.request.id,
                } satisfies FriendsChangedPayload);
                return result.request;
            case 'targetNotFound':
                throw new NotFoundException('Ce profil est introuvable');
            case 'requestAlreadySent':
                throw this.conflict(FriendshipErrorCode.RequestAlreadySent, 'Une demande d’amitié a déjà été envoyée à cet utilisateur');
            case 'requestAlreadyReceived':
                throw this.conflict(
                    FriendshipErrorCode.RequestAlreadyReceived,
                    'Cet utilisateur vous a déjà envoyé une demande d’amitié. Acceptez-la ou refusez-la dans Demandes.',
                );
            case 'alreadyFriends':
                throw this.conflict(FriendshipErrorCode.AlreadyFriends, 'Cet utilisateur fait déjà partie de vos amis');
        }
    }

    async acceptRequest(userId: string, requestId: string): Promise<FriendProfileSummary> {
        const result = await this.repository.acceptRequest(userId, requestId);
        if (result.kind === 'notFound') throw new NotFoundException('Cette demande d’amitié est introuvable ou a déjà été traitée');

        this.notifyBoth(userId, result.friend.id, 'requestAccepted');
        return result.friend;
    }

    async rejectRequest(userId: string, requestId: string): Promise<void> {
        const result = await this.repository.rejectRequest(userId, requestId);
        if (result.kind === 'notFound') throw new NotFoundException('Cette demande d’amitié est introuvable ou a déjà été traitée');

        const payload = { kind: 'requestRejected', requestId } satisfies FriendsChangedPayload;
        this.presence.emitToUser(userId, FRIENDS_CHANGED_EVENT, payload);
        this.presence.emitToUser(result.requesterId, FRIENDS_CHANGED_EVENT, payload);
    }

    async cancelRequest(userId: string, requestId: string): Promise<void> {
        const result = await this.repository.cancelRequest(userId, requestId);
        if (result.kind === 'notFound') throw new NotFoundException('Cette demande d’amitié est introuvable ou a déjà été traitée');

        const payload = { kind: 'requestCancelled', requestId } satisfies FriendsChangedPayload;
        this.presence.emitToUser(userId, FRIENDS_CHANGED_EVENT, payload);
        this.presence.emitToUser(result.addresseeId, FRIENDS_CHANGED_EVENT, payload);
    }

    async removeFriend(userId: string, friendId: string): Promise<void> {
        if (userId === friendId) throw new BadRequestException('Un compte ne peut pas être son propre ami');

        const result = await this.repository.removeFriend(userId, friendId);
        if (result.kind === 'notFound') throw new NotFoundException('Cette relation d’amitié est introuvable');

        this.notifyBoth(userId, friendId, 'friendRemoved');
    }

    areFriends(userIdA: string, userIdB: string): Promise<boolean> {
        return this.repository.areFriends(userIdA, userIdB);
    }

    @OnEvent(SESSION_PRESENCE_CHANGED_EVENT)
    async handlePresenceChanged(userId: string): Promise<void> {
        const friendIds = await this.repository.getFriendIds(userId);
        for (const friendId of friendIds) {
            this.presence.emitToUser(friendId, FRIENDS_CHANGED_EVENT, { kind: 'presenceChanged' } satisfies FriendsChangedPayload);
        }
    }

    private notifyBoth(
        userIdA: string,
        userIdB: string,
        kind: Exclude<FriendsChangeKind, 'requestReceived' | 'requestRejected' | 'requestCancelled'>,
    ): void {
        this.notify(userIdA, kind);
        this.notify(userIdB, kind);
    }

    private notify(userId: string, kind: Exclude<FriendsChangeKind, 'requestReceived' | 'requestRejected' | 'requestCancelled'>): void {
        const payload: FriendsChangedPayload = { kind };
        this.presence.emitToUser(userId, FRIENDS_CHANGED_EVENT, payload);
    }

    private conflict(code: FriendshipErrorCode, message: string): ConflictException {
        return new ConflictException({ statusCode: 409, code, message });
    }
}
