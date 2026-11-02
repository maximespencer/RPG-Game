import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { InternalServerErrorException } from '@nestjs/common';
import { FriendshipsRepository } from './friendships.repository';

/* eslint-disable @typescript-eslint/naming-convention -- tests model Supabase's snake_case database rows */

type QueryResponse = { data: unknown; error: unknown };

interface MockQuery {
    select: jest.Mock;
    or: jest.Mock;
    eq: jest.Mock;
    is: jest.Mock;
    not: jest.Mock;
    ilike: jest.Mock;
    order: jest.Mock;
    limit: jest.Mock;
    insert: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
    single: jest.Mock;
    maybeSingle: jest.Mock;
    then: Promise<QueryResponse>['then'];
}

const USER_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_ID = '00000000-0000-4000-8000-000000000002';
const THIRD_ID = '00000000-0000-4000-8000-000000000003';
const REQUEST_ID = '10000000-0000-4000-8000-000000000001';
const CREATED_AT = '2026-10-18T15:00:00.000Z';

const profile = (id: string, username: string, isDeleted = false) => ({
    id,
    username,
    avatar: AvatarEnum.Avatar1,
    custom_avatar_path: null,
    is_online: true,
    is_deleted: isDeleted,
});

const makeQuery = (response: QueryResponse): MockQuery => {
    const query = {} as MockQuery;
    const chain = () => query;
    query.select = jest.fn(chain);
    query.or = jest.fn(chain);
    query.eq = jest.fn(chain);
    query.is = jest.fn(chain);
    query.not = jest.fn(chain);
    query.ilike = jest.fn(chain);
    query.order = jest.fn(chain);
    query.limit = jest.fn(chain);
    query.insert = jest.fn(chain);
    query.update = jest.fn(chain);
    query.delete = jest.fn(chain);
    query.single = jest.fn().mockResolvedValue(response);
    query.maybeSingle = jest.fn().mockResolvedValue(response);
    query.then = Promise.resolve(response).then.bind(Promise.resolve(response));
    return query;
};

describe('FriendshipsRepository', () => {
    const from = jest.fn();
    const supabaseAdmin = { client: { from } } as unknown as SupabaseAdminService;
    let repository: FriendshipsRepository;

    beforeEach(() => {
        jest.clearAllMocks();
        repository = new FriendshipsRepository(supabaseAdmin);
    });

    it('maps a coherent snapshot from both relationship directions and omits deleted profiles', async () => {
        const query = makeQuery({
            data: [
                {
                    id: 'friend-1',
                    requester_id: USER_ID,
                    addressee_id: OTHER_ID,
                    status: 'accepted',
                    created_at: CREATED_AT,
                    requester: profile(USER_ID, 'Caller'),
                    addressee: profile(OTHER_ID, 'Zoë'),
                },
                {
                    id: REQUEST_ID,
                    requester_id: THIRD_ID,
                    addressee_id: USER_ID,
                    status: 'pending',
                    created_at: CREATED_AT,
                    requester: profile(THIRD_ID, 'Alice'),
                    addressee: profile(USER_ID, 'Caller'),
                },
                {
                    id: 'deleted-friend',
                    requester_id: 'deleted-id',
                    addressee_id: USER_ID,
                    status: 'accepted',
                    created_at: CREATED_AT,
                    requester: profile('deleted-id', '[supprimé]', true),
                    addressee: profile(USER_ID, 'Caller'),
                },
            ],
            error: null,
        });
        from.mockReturnValue(query);

        await expect(repository.getSnapshot(USER_ID)).resolves.toEqual({
            friends: [
                {
                    id: OTHER_ID,
                    username: 'Zoë',
                    avatar: AvatarEnum.Avatar1,
                    customAvatarPath: null,
                    isOnline: true,
                    nameColor: null,
                },
            ],
            incomingRequests: [
                {
                    id: REQUEST_ID,
                    profile: {
                        id: THIRD_ID,
                        username: 'Alice',
                        avatar: AvatarEnum.Avatar1,
                        customAvatarPath: null,
                        isOnline: true,
                        nameColor: null,
                    },
                    createdAt: CREATED_AT,
                },
            ],
            outgoingRequests: [],
        });
        expect(query.or).toHaveBeenCalledWith(`requester_id.eq.${USER_ID},addressee_id.eq.${USER_ID}`);
    });

    it('includes accepted friends and maps incoming/outgoing pending search state', async () => {
        const relationships = makeQuery({
            data: [
                {
                    id: 'accepted-id',
                    requester_id: USER_ID,
                    addressee_id: THIRD_ID,
                    status: 'accepted',
                    created_at: CREATED_AT,
                },
                {
                    id: REQUEST_ID,
                    requester_id: OTHER_ID,
                    addressee_id: USER_ID,
                    status: 'pending',
                    created_at: CREATED_AT,
                },
            ],
            error: null,
        });
        const exact = makeQuery({ data: [], error: null });
        const prefix = makeQuery({ data: [profile(OTHER_ID, 'Alice')], error: null });
        const partial = makeQuery({ data: [profile(OTHER_ID, 'Alice')], error: null });
        from.mockReturnValueOnce(relationships).mockReturnValueOnce(makeQuery({ data: [], error: null })).mockReturnValueOnce(exact).mockReturnValueOnce(prefix).mockReturnValueOnce(partial);

        await expect(repository.searchProfiles(USER_ID, '  ali  ')).resolves.toEqual([
            {
                id: OTHER_ID,
                username: 'Alice',
                avatar: AvatarEnum.Avatar1,
                customAvatarPath: null,
                isOnline: true,
                nameColor: null,
                isFriend: false,
                isBlocked: false,
                pendingRelationship: 'incoming',
                requestId: REQUEST_ID,
            },
        ]);
        expect(prefix.not).toHaveBeenCalledWith('id', 'in', `(${USER_ID})`);
        expect(exact.ilike).toHaveBeenCalledWith('username', 'ali');
        expect(prefix.ilike).toHaveBeenCalledWith('username', 'ali%');
        expect(partial.ilike).toHaveBeenCalledWith('username', '%ali%');
    });

    it('returns a direction-specific result for an existing reverse request', async () => {
        from.mockReturnValueOnce(makeQuery({ data: profile(OTHER_ID, 'Alice'), error: null })).mockReturnValueOnce(
            makeQuery({
                data: {
                    id: REQUEST_ID,
                    requester_id: OTHER_ID,
                    addressee_id: USER_ID,
                    status: 'pending',
                    created_at: CREATED_AT,
                },
                error: null,
            }),
        );

        await expect(repository.createRequest(USER_ID, OTHER_ID)).resolves.toEqual({
            kind: 'requestAlreadyReceived',
            requestId: REQUEST_ID,
        });
        expect(from).toHaveBeenCalledTimes(2);
    });

    it('creates a request using the immutable target id and returns its profile', async () => {
        const insert = makeQuery({ data: { id: REQUEST_ID, created_at: CREATED_AT }, error: null });
        from.mockReturnValueOnce(makeQuery({ data: profile(OTHER_ID, 'Alice'), error: null }))
            .mockReturnValueOnce(makeQuery({ data: null, error: null }))
            .mockReturnValueOnce(insert);

        await expect(repository.createRequest(USER_ID, OTHER_ID)).resolves.toEqual({
            kind: 'created',
            request: {
                id: REQUEST_ID,
                profile: {
                    id: OTHER_ID,
                    username: 'Alice',
                    avatar: AvatarEnum.Avatar1,
                    customAvatarPath: null,
                    isOnline: true,
                    nameColor: null,
                },
                createdAt: CREATED_AT,
            },
        });
        expect(insert.insert).toHaveBeenCalledWith({ requester_id: USER_ID, addressee_id: OTHER_ID });
    });

    it('accepts only a pending request addressed to the caller', async () => {
        const query = makeQuery({ data: { requester: profile(OTHER_ID, 'Alice') }, error: null });
        from.mockReturnValue(query);

        await expect(repository.acceptRequest(USER_ID, REQUEST_ID)).resolves.toEqual({
            kind: 'accepted',
            friend: {
                id: OTHER_ID,
                username: 'Alice',
                avatar: AvatarEnum.Avatar1,
                customAvatarPath: null,
                isOnline: true,
                nameColor: null,
            },
        });
        expect(query.eq.mock.calls).toEqual([
            ['id', REQUEST_ID],
            ['addressee_id', USER_ID],
            ['status', 'pending'],
        ]);
    });

    it('returns notFound when a conditional reject affects no row', async () => {
        const query = makeQuery({ data: null, error: null });
        from.mockReturnValue(query);

        await expect(repository.rejectRequest(USER_ID, REQUEST_ID)).resolves.toEqual({ kind: 'notFound' });
        expect(query.delete).toHaveBeenCalledTimes(1);
    });

    it('cancels only a pending request sent by the caller in one conditional delete', async () => {
        const query = makeQuery({ data: { addressee_id: OTHER_ID }, error: null });
        from.mockReturnValue(query);

        await expect(repository.cancelRequest(USER_ID, REQUEST_ID)).resolves.toEqual({ kind: 'cancelled', addresseeId: OTHER_ID });
        expect(from).toHaveBeenCalledTimes(1);
        expect(from).toHaveBeenCalledWith('friendships');
        expect(query.delete).toHaveBeenCalledTimes(1);
        expect(query.eq.mock.calls).toEqual([
            ['id', REQUEST_ID],
            ['requester_id', USER_ID],
            ['status', 'pending'],
        ]);
        expect(query.select).toHaveBeenCalledWith('addressee_id');
    });

    it('returns notFound when cancellation affects no pending row owned by the caller', async () => {
        from.mockReturnValue(makeQuery({ data: null, error: null }));
        await expect(repository.cancelRequest(USER_ID, REQUEST_ID)).resolves.toEqual({ kind: 'notFound' });
    });

    it('propagates cancellation database failures', async () => {
        from.mockReturnValue(makeQuery({ data: null, error: { message: 'database unavailable' } }));
        await expect(repository.cancelRequest(USER_ID, REQUEST_ID)).rejects.toThrow(InternalServerErrorException);
    });

    it('checks accepted friendship as an unordered pair and rejects self-pairs locally', async () => {
        expect(await repository.areFriends(USER_ID, USER_ID)).toBe(false);
        const query = makeQuery({ data: { id: 'friendship-id' }, error: null });
        from.mockReturnValue(query);

        await expect(repository.areFriends(USER_ID, OTHER_ID)).resolves.toBe(true);
        expect(query.eq).toHaveBeenCalledWith('status', 'accepted');
        expect(query.or).toHaveBeenCalledWith(
            `and(requester_id.eq.${USER_ID},addressee_id.eq.${OTHER_ID}),and(requester_id.eq.${OTHER_ID},addressee_id.eq.${USER_ID})`,
        );
    });

    it('returns accepted friend ids from both relationship directions', async () => {
        const query = makeQuery({
            data: [
                { requester_id: USER_ID, addressee_id: OTHER_ID },
                { requester_id: THIRD_ID, addressee_id: USER_ID },
            ],
            error: null,
        });
        from.mockReturnValue(query);

        await expect(repository.getFriendIds(USER_ID)).resolves.toEqual([OTHER_ID, THIRD_ID]);
        expect(query.eq).toHaveBeenCalledWith('status', 'accepted');
        expect(query.or).toHaveBeenCalledWith(`requester_id.eq.${USER_ID},addressee_id.eq.${USER_ID}`);
    });

    it('does not hide Supabase read failures', async () => {
        from.mockReturnValue(makeQuery({ data: null, error: { message: 'database unavailable' } }));

        await expect(repository.getSnapshot(USER_ID)).rejects.toThrow(InternalServerErrorException);
    });
    it('marks accepted search results as friends instead of offering another request', async () => {
        const relationships = makeQuery({ data: [{ id: REQUEST_ID, requester_id: OTHER_ID, addressee_id: USER_ID, status: 'accepted' }], error: null });
        const match = makeQuery({ data: [profile(OTHER_ID, 'Alice')], error: null });
        from.mockReturnValueOnce(relationships)
            .mockReturnValueOnce(makeQuery({ data: [], error: null }))
            .mockReturnValueOnce(match).mockReturnValueOnce(match).mockReturnValueOnce(match);
        const results = await repository.searchProfiles(USER_ID, 'Alice');
        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({ id: OTHER_ID, isFriend: true, pendingRelationship: 'none' });
        expect(match.not).toHaveBeenCalledWith('id', 'in', `(${USER_ID})`);
    });

    it('includes outgoing blocks with Unblock metadata but excludes incoming blockers', async () => {
        const blocks = makeQuery({ data: [
            { blocker_id: USER_ID, blocked_id: OTHER_ID },
            { blocker_id: THIRD_ID, blocked_id: USER_ID },
        ], error: null });
        const match = makeQuery({ data: [profile(OTHER_ID, 'Alice')], error: null });
        from.mockReturnValueOnce(makeQuery({ data: [], error: null }))
            .mockReturnValueOnce(blocks).mockReturnValueOnce(match).mockReturnValueOnce(match).mockReturnValueOnce(match);
        const results = await repository.searchProfiles(USER_ID, 'ali');
        expect(results[0]).toMatchObject({ id: OTHER_ID, isBlocked: true, isFriend: false });
        expect(match.not).toHaveBeenCalledWith('id', 'in', `(${USER_ID},${THIRD_ID})`);
    });

});
