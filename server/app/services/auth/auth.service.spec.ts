import { InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';

const getUser = jest.fn();
const deleteUser = jest.fn();
const update = jest.fn();
const updateEq = jest.fn();

jest.mock('@supabase/supabase-js', () => ({
    createClient: jest.fn(() => ({
        auth: {
            getUser,
            admin: { deleteUser },
        },
        from: jest.fn(() => ({
            update,
        })),
    })),
}));

describe('AuthService', () => {
    let service: AuthService;

    beforeEach(async () => {
        getUser.mockReset();
        deleteUser.mockReset();
        update.mockReset();
        updateEq.mockReset();
        update.mockReturnValue({ eq: updateEq });

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AuthService,
                {
                    provide: ConfigService,
                    useValue: { get: jest.fn().mockReturnValue('test-value') },
                },
            ],
        }).compile();

        service = module.get<AuthService>(AuthService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    it('should delete the auth.users row for a valid access token', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
        deleteUser.mockResolvedValue({ error: null });

        await service.deleteAccount('valid-token');

        expect(getUser).toHaveBeenCalledWith('valid-token');
        expect(deleteUser).toHaveBeenCalledWith('user-1');
    });

    it('should throw UnauthorizedException when the token cannot be resolved to a user', async () => {
        getUser.mockResolvedValue({ data: { user: null }, error: { message: 'invalid' } });

        await expect(service.deleteAccount('bad-token')).rejects.toThrow(UnauthorizedException);
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it('should throw InternalServerErrorException when admin.deleteUser fails', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
        deleteUser.mockResolvedValue({ error: { message: 'failed' } });

        await expect(service.deleteAccount('valid-token')).rejects.toThrow(InternalServerErrorException);
    });

    describe('verifyAccessToken', () => {
        it('should return the user id for a valid access token', async () => {
            getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });

            await expect(service.verifyAccessToken('valid-token')).resolves.toBe('user-1');
            expect(getUser).toHaveBeenCalledWith('valid-token');
        });

        it('should throw UnauthorizedException when the token cannot be resolved to a user', async () => {
            getUser.mockResolvedValue({ data: { user: null }, error: { message: 'invalid' } });

            await expect(service.verifyAccessToken('bad-token')).rejects.toThrow(UnauthorizedException);
        });

        it('should throw UnauthorizedException when no token is provided', async () => {
            await expect(service.verifyAccessToken('')).rejects.toThrow(UnauthorizedException);
            expect(getUser).not.toHaveBeenCalled();
        });
    });

    describe('releaseSessionForUser', () => {
        it('should reset is_online for the given user', async () => {
            updateEq.mockResolvedValue({ error: null });

            await service.releaseSessionForUser('user-1');

            // eslint-disable-next-line @typescript-eslint/naming-convention -- is_online is the Supabase column name
            expect(update).toHaveBeenCalledWith({ is_online: false });
            expect(updateEq).toHaveBeenCalledWith('id', 'user-1');
        });

        it('should throw InternalServerErrorException when the update fails', async () => {
            updateEq.mockResolvedValue({ error: { message: 'boom' } });

            await expect(service.releaseSessionForUser('user-1')).rejects.toThrow(InternalServerErrorException);
        });
    });
});
