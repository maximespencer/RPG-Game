// SEC-1, DI-1 : authentification, session unique, récupération du mot de passe.
import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import { TestUser, api, connectSocket, expectSilence, logoutAll, missingConfig, rpc, supabaseSignIn, waitFor, liveTests } from './lib.mjs';

const skip = missingConfig(['A']);
const it = liveTests(skip);

// Toutes les routes protégées par SupabaseAuthGuard (SRS 3.3.1.3 : rien n'est accessible avant la connexion).
const GUARDED_ROUTES = [
    ['GET', '/wallet'],
    ['POST', '/wallet/purchases'],
    ['GET', '/friends'],
    ['GET', '/friends/search?q=test'],
    ['GET', '/friends/blocks'],
    ['GET', '/maps/manageable'],
    ['GET', '/maps/playable'],
    ['GET', '/user-statistics'],
    ['PATCH', '/auth/email'],
    ['DELETE', '/auth/delete-account'],
];

describe('Authentification', () => {
    let users = {};

    before(async () => {
        if (skip) return;
        users.A = await new TestUser('A').login();
    });
    after(() => logoutAll(users));

    it('[SEC-1] les routes protégées refusent une requête sans jeton (3.3.1.3)', async () => {
        for (const [method, path] of GUARDED_ROUTES) {
            const { status } = await api(path, { method, body: method === 'GET' ? undefined : {} });
            assert.equal(status, 401, `${method} ${path} sans jeton → ${status}`);
        }
    });

    it('[SEC-1] les routes protégées refusent un jeton invalide ou falsifié', async () => {
        const [header, , signature] = users.A.token.split('.');
        const forgedPayload = Buffer.from(JSON.stringify({ sub: '00000000-0000-0000-0000-000000000000', role: 'authenticated' })).toString('base64url');
        for (const token of ['nimporte-quoi', `${header}.${forgedPayload}.${signature}`]) {
            for (const [method, path] of GUARDED_ROUTES) {
                const { status } = await api(path, { method, token, body: method === 'GET' ? undefined : {} });
                assert.equal(status, 401, `${method} ${path} avec un jeton invalide → ${status}`);
            }
        }
    });

    it('[SEC-1] un mauvais mot de passe est refusé (3.3.1.8)', async () => {
        const { status, body } = await supabaseSignIn(users.A.email, `${users.A.password}-faux`);
        assert.equal(status, 400);
        assert.ok(!body.access_token, 'aucun jeton ne doit être émis');
    });

    it('[SEC-1] une seule session active par compte (3.3.1.9)', async () => {
        const second = await supabaseSignIn(users.A.email, users.A.password);
        assert.equal(second.status, 200);
        const claim = await rpc(second.body.access_token, 'claim_session');
        assert.equal(claim.ok, false, 'une deuxième session ne doit pas pouvoir réserver le compte');
        assert.match(JSON.stringify(claim.body), /ACCOUNT_ALREADY_ONLINE/);
    });

    it('[SEC-1] une socket avec un jeton invalide ne rejoint pas le clavardage', async () => {
        const socket = await connectSocket();
        try {
            socket.emit('joinGeneralChannel', { accessToken: 'jeton-invalide' });
            await waitFor(socket, 'generalChannelJoinRejected', { timeout: 3000 });
        } finally {
            socket.disconnect();
        }
    });

    it('[SEC-1] une socket non authentifiée ne peut ni lire ni envoyer de messages', async () => {
        const intruder = await connectSocket();
        const listener = await users.A.connect();
        try {
            intruder.emit('getChatHistory', { roomId: 'general' });
            await waitFor(intruder, 'chatHistoryRejected', { timeout: 3000 });

            const content = `intrus-${Date.now()}`;
            intruder.emit('sendMessage', { roomId: 'general', message: { sender: 'intrus', content, time: new Date().toISOString() } });
            const leak = await expectSilence(listener, 'receiveMessage', { filter: (data) => data?.message?.content === content });
            assert.equal(leak.received, false, 'le message d’une socket non authentifiée a été diffusé');

            intruder.emit('createGame', { selectedMap: {}, player: {} });
            const { payload } = await waitFor(intruder, 'error', { timeout: 3000 });
            assert.equal(payload.code, 'NOT_AUTHENTICATED');
        } finally {
            intruder.disconnect();
        }
    });

    it('[SEC-1] un code de récupération invalide est refusé (3.11.1.4)', async () => {
        const { status, body } = await api('/auth/password-reset/verify', { method: 'POST', body: { email: users.A.email, code: '000000' } });
        assert.equal(status, 400);
        assert.match(JSON.stringify(body), /INVALID_CODE|EXPIRED_CODE|TOO_MANY_ATTEMPTS/);
    });

    it('[SEC-1] un jeton de réinitialisation forgé est refusé', async () => {
        const { status, body } = await api('/auth/password-reset/confirm', {
            method: 'POST',
            body: { resetToken: 'jeton-forge', password: 'MotDePasse!2026' },
        });
        assert.equal(status, 400);
        assert.match(JSON.stringify(body), /INVALID_RESET_TOKEN/);
    });

    it('[DI-1] le courriel et le pseudonyme d’un compte existant sont réservés (3.3.1.4)', async () => {
        assert.ok(users.A.username, 'le profil du compte de test est introuvable');
        const username = await rpc(users.A.token, 'check_username_available', { p_username: users.A.username });
        assert.equal(username.body, false, 'pseudonyme existant signalé disponible');
        const upper = await rpc(users.A.token, 'check_username_available', { p_username: users.A.username.toUpperCase() });
        assert.equal(upper.body, false, 'la vérification doit ignorer la casse');
        const email = await rpc(users.A.token, 'check_email_available', { p_email: users.A.email });
        assert.equal(email.body, false, 'courriel existant signalé disponible');
    });

    it('[DI-1] le compte et son profil sont relus à l’identique dans une nouvelle session', async () => {
        const { id, username } = users.A;
        await users.A.relogin();
        assert.equal(users.A.id, id);
        assert.equal(users.A.username, username);
    });
});
