import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { AuthService } from '@app/services/auth/auth.service';
import { BlocksService } from '@app/services/blocks/blocks.service';
import { HttpStatus, INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { BlocksController } from './blocks.controller';

const CALLER = '00000000-0000-4000-8000-000000000001';
const TARGET = '00000000-0000-4000-8000-000000000002';

describe('BlocksController', () => {
    let app: INestApplication;
    const blocks = {
        list: jest.fn().mockResolvedValue([]),
        block: jest.fn().mockResolvedValue(undefined),
        unblock: jest.fn().mockResolvedValue(undefined),
    };
    beforeEach(async () => {
        jest.clearAllMocks();
        const module = await Test.createTestingModule({
            controllers: [BlocksController],
            providers: [
                SupabaseAuthGuard,
                { provide: BlocksService, useValue: blocks },
                {
                    provide: AuthService,
                    useValue: {
                        verifyAccessToken: (token: string) => {
                            if (!token) throw new UnauthorizedException();
                            return Promise.resolve(CALLER);
                        },
                    },
                },
            ],
        }).compile();
        app = module.createNestApplication();
        app.setGlobalPrefix('api');
        await app.init();
    });
    afterEach(async () => app.close());

    it('rejects unauthenticated reads and writes', async () => {
        await request(app.getHttpServer()).get('/api/friends/blocks').expect(HttpStatus.UNAUTHORIZED);
        await request(app.getHttpServer()).put(`/api/friends/blocks/${TARGET}`).expect(HttpStatus.UNAUTHORIZED);
        expect(blocks.block).not.toHaveBeenCalled();
    });
    it('uses the token account even when a body supplies a different caller', async () => {
        await request(app.getHttpServer())
            .put(`/api/friends/blocks/${TARGET}`)
            .set('Authorization', 'Bearer valid')
            .send({ userId: TARGET })
            .expect(HttpStatus.NO_CONTENT);
        expect(blocks.block).toHaveBeenCalledWith(CALLER, TARGET);
    });
    it('rejects malformed targets', async () => {
        await request(app.getHttpServer()).put('/api/friends/blocks/invalid').set('Authorization', 'Bearer valid').expect(HttpStatus.BAD_REQUEST);
        expect(blocks.block).not.toHaveBeenCalled();
    });
    it('unblocks only on behalf of the token account', async () => {
        await request(app.getHttpServer()).delete(`/api/friends/blocks/${TARGET}`).set('Authorization', 'Bearer valid').expect(HttpStatus.NO_CONTENT);
        expect(blocks.unblock).toHaveBeenCalledWith(CALLER, TARGET);
    });
});
