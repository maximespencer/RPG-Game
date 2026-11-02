import { PasswordResetService } from '@app/services/password-reset/password-reset.service';
import { Test, TestingModule } from '@nestjs/testing';
import { createStubInstance, SinonStubbedInstance } from 'sinon';
import { PasswordResetController } from './password-reset.controller';

describe('PasswordResetController', () => {
    let controller: PasswordResetController;
    let passwordResetService: SinonStubbedInstance<PasswordResetService>;

    beforeEach(async () => {
        passwordResetService = createStubInstance(PasswordResetService);

        const module: TestingModule = await Test.createTestingModule({
            controllers: [PasswordResetController],
            providers: [{ provide: PasswordResetService, useValue: passwordResetService }],
        }).compile();

        controller = module.get(PasswordResetController);
    });

    it('requests a code for the email', async () => {
        passwordResetService.requestCode.resolves();

        await controller.requestCode({ email: 'player@test.com' });

        expect(passwordResetService.requestCode.calledWith('player@test.com')).toBe(true);
    });

    it('returns the reset token of a verified code', async () => {
        passwordResetService.verifyCode.resolves('token-1');

        await expect(controller.verifyCode({ email: 'player@test.com', code: '123456' })).resolves.toEqual({ resetToken: 'token-1' });
        expect(passwordResetService.verifyCode.calledWith('player@test.com', '123456')).toBe(true);
    });

    it('resets the password with the token', async () => {
        passwordResetService.resetPassword.resolves();

        await controller.resetPassword({ resetToken: 'token-1', password: 'NewPass1!' });

        expect(passwordResetService.resetPassword.calledWith('token-1', 'NewPass1!')).toBe(true);
    });
});
