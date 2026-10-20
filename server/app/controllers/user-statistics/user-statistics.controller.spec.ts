import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { AuthService } from '@app/services/auth/auth.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { HttpStatus, INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { UserStatisticsController } from './user-statistics.controller';

describe('UserStatisticsController', () => {
    const verifyAccessToken = jest.fn();
    const getStatistics = jest.fn();
    let app: INestApplication;

    beforeEach(async () => {

        jest.resetAllMocks();
        verifyAccessToken.mockImplementation(async (accessToken: string | null) => {
            if (!accessToken) throw new UnauthorizedException('Jeton de session manquant');
            return 'verified-user';
        });

        const module: TestingModule = await Test.createTestingModule({
            controllers: [UserStatisticsController],
            providers: [
                SupabaseAuthGuard,
                { provide: AuthService, useValue: { verifyAccessToken } },
                { provide: UserStatisticsService, useValue: { getStatistics } },
            ],
        }).compile();

        app = module.createNestApplication();
        app.setGlobalPrefix('api');
        await app.init();
    });

    afterEach(async () => {
        await app.close();
    });

    it('returns both game modes for the account resolved from the access token', async () => {
        const statistics = [
            { mode: 'classic', gamesPlayed: 2, gamesWon: 1, averageGameLengthSeconds: 15 },
            { mode: 'ctf', gamesPlayed: 0, gamesWon: 0, averageGameLengthSeconds: 0 },
        ];
        verifyAccessToken.mockResolvedValue('verified-user');
        getStatistics.mockResolvedValue(statistics);

        await request(app.getHttpServer())
            .get('/api/user-statistics')
            .set('Authorization', 'Bearer valid-token')
            .expect(HttpStatus.OK)
            .expect(statistics);

        expect(verifyAccessToken).toHaveBeenCalledWith('valid-token');
        expect(getStatistics).toHaveBeenCalledWith('verified-user');
    });

    it('rejects a request without a bearer token', async () => {
        // The guard leaves the missing-token check to verifyAccessToken, which throws for it like the real one.
        verifyAccessToken.mockRejectedValue(new UnauthorizedException('Jeton de session manquant'));

        await request(app.getHttpServer()).get('/api/user-statistics').expect(HttpStatus.UNAUTHORIZED);

        expect(verifyAccessToken).toHaveBeenCalledWith(null);
        expect(getStatistics).not.toHaveBeenCalled();
    });

    it('rejects an invalid access token', async () => {
        verifyAccessToken.mockRejectedValue(new UnauthorizedException('Jeton de session invalide'));

        await request(app.getHttpServer()).get('/api/user-statistics').set('Authorization', 'Bearer invalid-token').expect(HttpStatus.UNAUTHORIZED);

        expect(getStatistics).not.toHaveBeenCalled();
    });
});
