import { Messages } from '@common/enums/waiting-room-message.enum';
import { ServerMessagePipe, serverMessageKey } from './server-message.pipe';

describe('ServerMessagePipe', () => {
    const pipe = new ServerMessagePipe();

    it('should turn each sentence the server sends into its i18n key (3.8.1.6)', () => {
        expect(pipe.transform(Messages.PlayerKicked)).toBe('serverMessages.playerKicked');
        expect(pipe.transform(Messages.OrganizerLeft)).toBe('serverMessages.organizerLeft');
        expect(serverMessageKey(Messages.LastPlayerRemaining)).toBe('serverMessages.lastPlayerRemaining');
    });

    it('should give every server sentence a key', () => {
        for (const message of Object.values(Messages)) {
            expect(serverMessageKey(message)).toMatch(/^serverMessages\./);
        }
    });

    it('should leave anything else as is', () => {
        expect(pipe.transform('join.friendsOnlyDenied')).toBe('join.friendsOnlyDenied');
        expect(pipe.transform(null)).toBe('');
    });
});
