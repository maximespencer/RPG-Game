import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';

// STARTTLS submission port, used when SMTP_PORT is not set.
const DEFAULT_SMTP_PORT = 587;

export interface Mail {
    to: string;
    subject: string;
    text: string;
}

// SMTP settings come from .env. In development they point at a sandbox inbox (e.g. Mailtrap), which
// catches every message whatever its address - the test accounts' emails are not real mailboxes.
@Injectable()
export class MailerService {
    private readonly transporter: Transporter | null;
    private readonly from: string;

    constructor(config: ConfigService) {
        const host = config.get<string>('SMTP_HOST');
        this.from = config.get<string>('MAIL_FROM') ?? 'no-reply@invasion.local';
        this.transporter = host
            ? createTransport({
                  host,
                  port: Number(config.get<string>('SMTP_PORT') ?? DEFAULT_SMTP_PORT),
                  auth: { user: config.get<string>('SMTP_USER'), pass: config.get<string>('SMTP_PASS') },
              })
            : null;
    }

    async send(mail: Mail): Promise<void> {
        if (!this.transporter) {
            throw new ServiceUnavailableException('Envoi de courriels non configuré');
        }

        try {
            await this.transporter.sendMail({ from: this.from, ...mail });
        } catch {
            throw new ServiceUnavailableException('Impossible d’envoyer le courriel');
        }
    }
}
