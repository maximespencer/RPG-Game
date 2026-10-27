import { FriendshipsRepository } from '@app/services/friendships/friendships.repository';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { FRIENDS_CHANGED_EVENT } from '@common/constants/friends.const';
import { FriendshipErrorCode } from '@common/enums/friendship-error-code.enum';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { BadRequestException, ConflictException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { FriendshipsService } from './friendships.service';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_ID = '00000000-0000-4000-8000-000000000002';
const REQUEST_ID = '10000000-0000-4000-8000-000000000001';

const friend = {
    id: OTHER_ID,
    username: 'Alice',
    avatar: AvatarEnum.Avatar1,
    customAvatarPath: null,
    isOnline: true,
};

describe('FriendshipsService', () => {
    const repository = {
        getSnapshot: jest.fn(),
        searchProfiles: jest.fn(),
        createRequest: jest.fn(),
        acceptRequest: jest.fn(),
        rejectRequest: jest.fn(),
        cancelRequest: jest.fn(),
        removeFriend: jest.fn(),
        areFriends: jest.fn(),
        getFriendIds: jest.fn(),
    } as unknown as jest.Mocked<FriendshipsRepository>;
    const presence = { emitToUser: jest.fn() } as unknown as jest.Mocked<SessionPresenceService>;
    let service: FriendshipsService;

    beforeEach(() => {
        jest.clearAllMocks();
        service = new FriendshipsService(repository, presence);
    });

    it('delegates snapshots and trimmed valid searches', async () => {
        const snapshot = { friends: [], incomingRequests: [], outgoingRequests: [] };
        repository.getSnapshot.mockResolvedValue(snapshot);
        repository.searchProfiles.mockResolvedValue([]);

        await expect(service.getSnapshot(USER_ID)).resolves.toBe(snapshot);
        await expect(service.searchProfiles(USER_ID, '  al  ')).resolves.toEqual([]);
        expect(repository.getSnapshot).toHaveBeenCalledWith(USER_ID);
        expect(repository.searchProfiles).toHaveBeenCalledWith(USER_ID, 'al');
    });

    it('rejects an unbounded search before reaching the repository', () => {
        expect(() => service.searchProfiles(USER_ID, '  a ')).toThrow(BadRequestException);
        expect(repository.searchProfiles).not.toHaveBeenCalled();
    });

    it('rejects self-requests before reaching persistence', async () => {
        await expect(service.sendRequest(USER_ID, USER_ID)).rejects.toThrow(BadRequestException);
        expect(repository.createRequest).not.toHaveBeenCalled();
        expect(presence.emitToUser).not.toHaveBeenCalled();
    });

    it('returns a created request and invalidates only the recipient account', async () => {
        const request = { id: REQUEST_ID, profile: friend, createdAt: '2026-10-18T15:00:00.000Z' };
        repository.createRequest.mockResolvedValue({ kind: 'created', request });

        await expect(service.sendRequest(USER_ID, OTHER_ID)).resolves.toBe(request);
        expect(repository.createRequest).toHaveBeenCalledTimes(1);
        expect(repository.createRequest).toHaveBeenCalledWith(USER_ID, OTHER_ID);
        expect(presence.emitToUser).toHaveBeenCalledTimes(1);
        expect(presence.emitToUser).toHaveBeenCalledWith(OTHER_ID, FRIENDS_CHANGED_EVENT, {
            kind: 'requestReceived',
            requestId: REQUEST_ID,
        });
    });

    it.each([
        ['requestAlreadySent', FriendshipErrorCode.RequestAlreadySent],
        ['requestAlreadyReceived', FriendshipErrorCode.RequestAlreadyReceived],
        ['alreadyFriends', FriendshipErrorCode.AlreadyFriends],
    ] as const)('maps %s to a stable conflict response', async (kind, code) => {
        repository.createRequest.mockResolvedValue(kind === 'alreadyFriends' ? { kind } : { kind, requestId: REQUEST_ID });

        const promise = service.sendRequest(USER_ID, OTHER_ID);
        await expect(promise).rejects.toBeInstanceOf(ConflictException);
        await expect(promise).rejects.toMatchObject({ response: { statusCode: 409, code } });
        expect(presence.emitToUser).not.toHaveBeenCalled();
    });

    it('maps an unavailable target to not found', async () => {
        repository.createRequest.mockResolvedValue({ kind: 'targetNotFound' });

        await expect(service.sendRequest(USER_ID, OTHER_ID)).rejects.toThrow(NotFoundException);
        expect(presence.emitToUser).not.toHaveBeenCalled();
    });

    it('does not notify when persistence fails', async () => {
        repository.createRequest.mockRejectedValue(new InternalServerErrorException());

        await expect(service.sendRequest(USER_ID, OTHER_ID)).rejects.toThrow(InternalServerErrorException);
        expect(presence.emitToUser).not.toHaveBeenCalled();
    });

    it('accepts a request and invalidates both affected accounts', async () => {
        repository.acceptRequest.mockResolvedValue({ kind: 'accepted', friend });

        await expect(service.acceptRequest(USER_ID, REQUEST_ID)).resolves.toBe(friend);
        expect(repository.acceptRequest).toHaveBeenCalledWith(USER_ID, REQUEST_ID);
        expect(presence.emitToUser.mock.calls).toEqual([
            [USER_ID, FRIENDS_CHANGED_EVENT, { kind: 'requestAccepted' }],
            [OTHER_ID, FRIENDS_CHANGED_EVENT, { kind: 'requestAccepted' }],
        ]);
    });

    it('rejects a request and invalidates both affected accounts', async () => {
        repository.rejectRequest.mockResolvedValue({ kind: 'rejected', requesterId: OTHER_ID });

        await expect(service.rejectRequest(USER_ID, REQUEST_ID)).resolves.toBeUndefined();
        expect(presence.emitToUser.mock.calls).toEqual([
            [USER_ID, FRIENDS_CHANGED_EVENT, { kind: 'requestRejected', requestId: REQUEST_ID }],
            [OTHER_ID, FRIENDS_CHANGED_EVENT, { kind: 'requestRejected', requestId: REQUEST_ID }],
        ]);
    });

    it('cancels a request and invalidates both accounts after persistence succeeds', async () => {
        repository.cancelRequest.mockResolvedValue({ kind: 'cancelled', addresseeId: OTHER_ID });

        await expect(service.cancelRequest(USER_ID, REQUEST_ID)).resolves.toBeUndefined();
        expect(repository.cancelRequest).toHaveBeenCalledTimes(1);
        expect(repository.cancelRequest).toHaveBeenCalledWith(USER_ID, REQUEST_ID);
        expect(presence.emitToUser.mock.calls).toEqual([
            [USER_ID, FRIENDS_CHANGED_EVENT, { kind: 'requestCancelled', requestId: REQUEST_ID }],
            [OTHER_ID, FRIENDS_CHANGED_EVENT, { kind: 'requestCancelled', requestId: REQUEST_ID }],
        ]);
    });

    it('does not notify when cancellation is stale or unauthorized', async () => {
        repository.cancelRequest.mockResolvedValue({ kind: 'notFound' });
        await expect(service.cancelRequest(USER_ID, REQUEST_ID)).rejects.toThrow(NotFoundException);
        expect(presence.emitToUser).not.toHaveBeenCalled();
    });

    it('does not notify when cancellation persistence fails', async () => {
        repository.cancelRequest.mockRejectedValue(new InternalServerErrorException());
        await expect(service.cancelRequest(USER_ID, REQUEST_ID)).rejects.toThrow(InternalServerErrorException);
        expect(presence.emitToUser).not.toHaveBeenCalled();
    });

    it('removes a friend and invalidates both affected accounts', async () => {
        repository.removeFriend.mockResolvedValue({ kind: 'removed' });

        await expect(service.removeFriend(USER_ID, OTHER_ID)).resolves.toBeUndefined();
        expect(presence.emitToUser.mock.calls).toEqual([
            [USER_ID, FRIENDS_CHANGED_EVENT, { kind: 'friendRemoved' }],
            [OTHER_ID, FRIENDS_CHANGED_EVENT, { kind: 'friendRemoved' }],
        ]);
    });

    it('does not notify when a stale request or friendship no longer exists', async () => {
        repository.acceptRequest.mockResolvedValue({ kind: 'notFound' });
        repository.rejectRequest.mockResolvedValue({ kind: 'notFound' });
        repository.removeFriend.mockResolvedValue({ kind: 'notFound' });

        await expect(service.acceptRequest(USER_ID, REQUEST_ID)).rejects.toThrow(NotFoundException);
        await expect(service.rejectRequest(USER_ID, REQUEST_ID)).rejects.toThrow(NotFoundException);
        await expect(service.removeFriend(USER_ID, OTHER_ID)).rejects.toThrow(NotFoundException);
        expect(presence.emitToUser).not.toHaveBeenCalled();
    });

    it('exposes the indexed friendship authorization lookup', async () => {
        repository.areFriends.mockResolvedValue(true);

        await expect(service.areFriends(USER_ID, OTHER_ID)).resolves.toBe(true);
        expect(repository.areFriends).toHaveBeenCalledWith(USER_ID, OTHER_ID);
    });

    it('invalidates only accepted friends when presence changes', async () => {
        repository.getFriendIds.mockResolvedValue([OTHER_ID]);

        await service.handlePresenceChanged(USER_ID);

        expect(repository.getFriendIds).toHaveBeenCalledWith(USER_ID);
        expect(presence.emitToUser).toHaveBeenCalledWith(OTHER_ID, FRIENDS_CHANGED_EVENT, { kind: 'presenceChanged' });
    });
});
