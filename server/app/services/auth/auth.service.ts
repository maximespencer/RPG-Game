import { Injectable, InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class AuthService {
    private readonly supabaseAdmin: SupabaseClient;

    constructor(private readonly config: ConfigService) {
        this.supabaseAdmin = createClient(this.config.get<string>('SUPABASE_URL'), this.config.get<string>('SUPABASE_SERVICE_ROLE_KEY'));
    }

    // Requires the service_role key to permanently delete the auth.users row and free the email; must never run client-side.
    async deleteAccount(accessToken: string): Promise<void> {
        const {
            data: { user },
            error: getUserError,
        } = await this.supabaseAdmin.auth.getUser(accessToken);

        if (getUserError || !user) {
            throw new UnauthorizedException('Jeton de session invalide');
        }

        const { error: deleteError } = await this.supabaseAdmin.auth.admin.deleteUser(user.id);

        if (deleteError) {
            throw new InternalServerErrorException('Impossible de supprimer le compte');
        }
    }
}
