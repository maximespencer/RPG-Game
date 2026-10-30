import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { AuthService } from '@app/services/auth/auth.service';
import { WalletService } from '@app/services/wallet/wallet.service';
import { WalletErrorCode } from '@common/enums/wallet-error-code.enum';
import { ConflictException, HttpStatus, INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { WalletController } from './wallet.controller';

describe('WalletController', () => {
    const verifyAccessToken = jest.fn();
    const getWallet = jest.fn();
    const purchase = jest.fn();
    let app: INestApplication;

    beforeEach(async () => {
        jest.resetAllMocks();
        verifyAccessToken.mockResolvedValue('verified-user');

        const module: TestingModule = await Test.createTestingModule({
            controllers: [WalletController],
            providers: [
                SupabaseAuthGuard,
                { provide: AuthService, useValue: { verifyAccessToken } },
                { provide: WalletService, useValue: { getWallet, purchase } },
            ],
        }).compile();

        app = module.createNestApplication();
        app.setGlobalPrefix('api');
        app.useGlobalPipes(new ValidationPipe());
        await app.init();
    });

    afterEach(async () => {
        await app.close();
    });

    it('returns the wallet of the account resolved from the access token', async () => {
        const wallet = { balance: 100, ownedItemIds: [] };
        getWallet.mockResolvedValue(wallet);

        await request(app.getHttpServer()).get('/api/wallet').set('Authorization', 'Bearer valid-token').expect(HttpStatus.OK).expect(wallet);

        expect(getWallet).toHaveBeenCalledWith('verified-user');
    });

    it('buys an item for the account', async () => {
        const wallet = { balance: 50, ownedItemIds: ['name-color-gold'] };
        purchase.mockResolvedValue(wallet);

        await request(app.getHttpServer())
            .post('/api/wallet/purchases')
            .set('Authorization', 'Bearer valid-token')
            .send({ itemId: 'name-color-gold' })
            .expect(HttpStatus.CREATED)
            .expect(wallet);

        expect(purchase).toHaveBeenCalledWith('verified-user', 'name-color-gold');
    });

    it('passes on the refusal code of a purchase', async () => {
        purchase.mockRejectedValue(new ConflictException({ statusCode: 409, code: WalletErrorCode.InsufficientFunds, message: 'Solde insuffisant' }));

        const response = await request(app.getHttpServer())
            .post('/api/wallet/purchases')
            .set('Authorization', 'Bearer valid-token')
            .send({ itemId: 'game-avatar-phantom' })
            .expect(HttpStatus.CONFLICT);

        expect(response.body.code).toBe(WalletErrorCode.InsufficientFunds);
    });

    it('rejects a purchase without an item id', async () => {
        await request(app.getHttpServer())
            .post('/api/wallet/purchases')
            .set('Authorization', 'Bearer valid-token')
            .send({})
            .expect(HttpStatus.BAD_REQUEST);

        expect(purchase).not.toHaveBeenCalled();
    });

    it('rejects an invalid access token', async () => {
        verifyAccessToken.mockRejectedValue(new UnauthorizedException('Jeton de session invalide'));

        await request(app.getHttpServer()).get('/api/wallet').set('Authorization', 'Bearer invalid-token').expect(HttpStatus.UNAUTHORIZED);

        expect(getWallet).not.toHaveBeenCalled();
    });
});
