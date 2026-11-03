import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import { MailerService } from './mailer.service';

const sendMail = jest.fn();

jest.mock('nodemailer', () => ({
    createTransport: jest.fn(() => ({ sendMail })),
}));

const configWith = (values: Record<string, string>): ConfigService => ({ get: (key: string) => values[key] }) as unknown as ConfigService;

/* eslint-disable @typescript-eslint/naming-convention -- environment variable names */
const FULL_CONFIG = { SMTP_HOST: 'smtp.test', SMTP_PORT: '2525', SMTP_USER: 'user', SMTP_PASS: 'pass', MAIL_FROM: 'from@test.com' };
const HOST_ONLY_CONFIG = { SMTP_HOST: 'smtp.test' };
/* eslint-enable @typescript-eslint/naming-convention */

const MAIL = { to: 'player@test.com', subject: 'Sujet', text: 'Texte' };

describe('MailerService', () => {
    beforeEach(() => {
        sendMail.mockReset().mockResolvedValue({});
        (createTransport as jest.Mock).mockClear();
    });

    it('sends through the SMTP server from the configuration', async () => {
        const mailer = new MailerService(configWith(FULL_CONFIG));

        await mailer.send(MAIL);

        expect(createTransport).toHaveBeenCalledWith({ host: 'smtp.test', port: 2525, auth: { user: 'user', pass: 'pass' } });
        expect(sendMail).toHaveBeenCalledWith({ from: 'from@test.com', ...MAIL });
    });

    it('connects without logging in when no SMTP user is configured', async () => {
        const mailer = new MailerService(configWith(HOST_ONLY_CONFIG));

        await mailer.send(MAIL);

        expect(createTransport).toHaveBeenCalledWith({ host: 'smtp.test', port: 587 });
    });

    it('refuses to send when no SMTP server is configured', async () => {
        const mailer = new MailerService(configWith({}));

        await expect(mailer.send(MAIL)).rejects.toThrow(ServiceUnavailableException);
        expect(createTransport).not.toHaveBeenCalled();
    });

    it('reports a failed delivery as unavailable', async () => {
        sendMail.mockRejectedValueOnce(new Error('connection refused'));
        const mailer = new MailerService(configWith(HOST_ONLY_CONFIG));

        await expect(mailer.send(MAIL)).rejects.toThrow(ServiceUnavailableException);
    });
});
