import { AuthService } from '@app/services/auth/auth.service';
import { HttpStatus, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Response } from 'express';
import { createStubInstance, SinonStubbedInstance } from 'sinon';
import { AuthController } from './auth.controller';

describe('AuthController', () => {
    let controller: AuthController;
    let authService: SinonStubbedInstance<AuthService>;
    let res: Partial<Response>;

    beforeEach(async () => {
        authService = createStubInstance(AuthService);

        const module: TestingModule = await Test.createTestingModule({
            controllers: [AuthController],
            providers: [{ provide: AuthService, useValue: authService }],
        }).compile();

        controller = module.get<AuthController>(AuthController);

        res = {
            sendStatus: jest.fn().mockReturnThis(),
        };
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });

    describe('deleteAccount', () => {
        it('should call authService with the bearer token and return 204', async () => {
            authService.deleteAccount.resolves();

            await controller.deleteAccount('Bearer abc123', res as Response);

            expect(authService.deleteAccount.calledWith('abc123')).toBe(true);
            expect(res.sendStatus).toHaveBeenCalledWith(HttpStatus.NO_CONTENT);
        });

        it('should throw UnauthorizedException when the authorization header is missing', async () => {
            await expect(controller.deleteAccount(undefined, res as Response)).rejects.toThrow(UnauthorizedException);
            expect(authService.deleteAccount.called).toBe(false);
        });

        it('should throw UnauthorizedException when the header is not a bearer token', async () => {
            await expect(controller.deleteAccount('Basic abc123', res as Response)).rejects.toThrow(UnauthorizedException);
        });
    });

    describe('updateEmail', () => {
        it('should call authService with the caller id and email, and return 204', async () => {
            authService.updateEmail.resolves();

            await controller.updateEmail('user-1', { email: 'new@test.com' }, res as Response);

            expect(authService.updateEmail.calledWith('user-1', 'new@test.com')).toBe(true);
            expect(res.sendStatus).toHaveBeenCalledWith(HttpStatus.NO_CONTENT);
        });
    });
});
