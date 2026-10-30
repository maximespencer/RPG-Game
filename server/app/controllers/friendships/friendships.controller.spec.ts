import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { AuthService } from '@app/services/auth/auth.service';
import { FriendshipsService } from '@app/services/friendships/friendships.service';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { HttpStatus, INestApplication, NotFoundException, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { FriendshipsController } from './friendships.controller';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_ID = '00000000-0000-4000-8000-000000000002';
const REQUEST_ID = '10000000-0000-4000-8000-000000000001';

describe('FriendshipsController', () => {
    const verifyAccessToken = jest.fn();
    const friendshipsService = {
        getSnapshot: jest.fn(),
        searchProfiles: jest.fn(),
        sendRequest: jest.fn(),
        acceptRequest: jest.fn(),
        rejectRequest: jest.fn(),
        cancelRequest: jest.fn(),
        removeFriend: jest.fn(),
    };
    let app: INestApplication;

    beforeEach(async () => {
        jest.clearAllMocks();
        verifyAccessToken.mockImplementation((token: string | null) => {
            if (!token) return Promise.reject(new UnauthorizedException('Jeton de session manquant'));
            return Promise.resolve(USER_ID);
        });

        const module: TestingModule = await Test.createTestingModule({
            controllers: [FriendshipsController],
            providers: [
                SupabaseAuthGuard,
                { provide: AuthService, useValue: { verifyAccessToken } },
                { provide: FriendshipsService, useValue: friendshipsService },
            ],
        }).compile();

        app = module.createNestApplication();
        app.setGlobalPrefix('api');
        app.useGlobalPipes(new ValidationPipe());
        await app.init();
    });

    afterEach(async () => app.close());

    it('rejects unauthenticated friendship reads', async () => {
        await request(app.getHttpServer()).get('/api/friends').expect(HttpStatus.UNAUTHORIZED);

        expect(verifyAccessToken).toHaveBeenCalledWith(null);
        expect(friendshipsService.getSnapshot).not.toHaveBeenCalled();
    });

    it('uses only the guard-resolved account for a snapshot', async () => {
        const snapshot = { friends: [], incomingRequests: [], outgoingRequests: [] };
        friendshipsService.getSnapshot.mockResolvedValue(snapshot);

        await request(app.getHttpServer()).get('/api/friends').set('Authorization', 'Bearer valid-token').expect(HttpStatus.OK).expect(snapshot);

        expect(friendshipsService.getSnapshot).toHaveBeenCalledWith(USER_ID);
    });

    it('creates a request with the validated target UUID and returns 201', async () => {
        const result = {
            id: REQUEST_ID,
            profile: { id: OTHER_ID, username: 'Alice', avatar: AvatarEnum.Avatar1, customAvatarPath: null, isOnline: true },
            createdAt: '2026-10-18T15:00:00.000Z',
        };
        friendshipsService.sendRequest.mockResolvedValue(result);

        await request(app.getHttpServer())
            .post('/api/friends/requests')
            .set('Authorization', 'Bearer valid-token')
            .send({ targetUserId: OTHER_ID })
            .expect(HttpStatus.CREATED)
            .expect(result);

        expect(friendshipsService.sendRequest).toHaveBeenCalledWith(USER_ID, OTHER_ID);
    });

    it('rejects malformed mutation UUIDs before calling the service', async () => {
        await request(app.getHttpServer())
            .patch('/api/friends/requests/not-a-uuid/accept')
            .set('Authorization', 'Bearer valid-token')
            .expect(HttpStatus.BAD_REQUEST);

        expect(friendshipsService.acceptRequest).not.toHaveBeenCalled();
    });

    it('cancels a request using the guard-resolved sender and returns an empty 204', async () => {
        friendshipsService.cancelRequest.mockResolvedValue(undefined);

        await request(app.getHttpServer())
            .delete(`/api/friends/requests/${REQUEST_ID}`)
            .set('Authorization', 'Bearer valid-token')
            .expect(HttpStatus.NO_CONTENT)
            .expect('');

        expect(friendshipsService.cancelRequest).toHaveBeenCalledWith(USER_ID, REQUEST_ID);
        expect(friendshipsService.removeFriend).not.toHaveBeenCalled();
    });

    it('rejects unauthenticated cancellations', async () => {
        await request(app.getHttpServer()).delete(`/api/friends/requests/${REQUEST_ID}`).expect(HttpStatus.UNAUTHORIZED);
        expect(friendshipsService.cancelRequest).not.toHaveBeenCalled();
    });

    it('rejects malformed cancellation request UUIDs', async () => {
        await request(app.getHttpServer())
            .delete('/api/friends/requests/not-a-uuid')
            .set('Authorization', 'Bearer valid-token')
            .expect(HttpStatus.BAD_REQUEST);
        expect(friendshipsService.cancelRequest).not.toHaveBeenCalled();
    });

    it('returns 404 for a cancellation that cannot affect a pending request', async () => {
        friendshipsService.cancelRequest.mockRejectedValue(new NotFoundException());
        await request(app.getHttpServer())
            .delete(`/api/friends/requests/${REQUEST_ID}`)
            .set('Authorization', 'Bearer valid-token')
            .expect(HttpStatus.NOT_FOUND);
    });

    it('keeps removal of accepted friends on its own route', async () => {
        friendshipsService.removeFriend.mockResolvedValue(undefined);
        await request(app.getHttpServer())
            .delete(`/api/friends/${OTHER_ID}`)
            .set('Authorization', 'Bearer valid-token')
            .expect(HttpStatus.NO_CONTENT);
        expect(friendshipsService.removeFriend).toHaveBeenCalledWith(USER_ID, OTHER_ID);
        expect(friendshipsService.cancelRequest).not.toHaveBeenCalled();
    });

    it('returns 204 after rejecting a request', async () => {
        friendshipsService.rejectRequest.mockResolvedValue(undefined);

        await request(app.getHttpServer())
            .patch(`/api/friends/requests/${REQUEST_ID}/reject`)
            .set('Authorization', 'Bearer valid-token')
            .expect(HttpStatus.NO_CONTENT)
            .expect('');

        expect(friendshipsService.rejectRequest).toHaveBeenCalledWith(USER_ID, REQUEST_ID);
    });
});
