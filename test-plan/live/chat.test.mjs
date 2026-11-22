// DI-6, SEC-6, P-6 (+ effets du blocage sur le clavardage, SEC-10) contre le vrai serveur.
// Les messages de test sont envoyés dans le canal général avec le préfixe test_.
import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import { expectSilence, firstOf, fmt, loginAll, logoutAll, missingConfig, report, stats, uniqueSuffix, waitFor, liveTests } from './lib.mjs';

const skip = missingConfig(['A', 'B', 'C']);
const it = liveTests(skip);
const LATENCY_SAMPLES = 30;
const LATENCY_LIMIT_MS = 500; // 4.1.2 : réaction moyenne < 500 ms

function send(socket, roomId, sender, content) {
    socket.emit('sendMessage', { roomId, message: { sender, content, time: new Date().toLocaleTimeString('fr-CA') } });
}

// La page d'historique du canal, ou null si le serveur la refuse.
function history(socket, roomId) {
    const answer = firstOf(
        socket,
        {
            chatHistoryPage: (page) => (page?.roomId === roomId ? page : undefined),
            chatHistoryRejected: (r) => (r?.roomId === roomId ? null : undefined),
        },
        { timeout: 3000 },
    );
    socket.emit('getChatHistory', { roomId });
    return answer;
}

const isMessage = (content) => (data) => data?.message?.content === content;

describe('Clavardage', () => {
    let users;
    let sockets;

    before(async () => {
        if (skip) return;
        users = await loginAll(['A', 'B', 'C']);
        sockets = { A: await users.A.connect(), B: await users.B.connect(), C: await users.C.connect() };
        // Aucun blocage résiduel entre A et B (un test précédent interrompu).
        await users.A.api(`/friends/blocks/${users.B.id}`, { method: 'DELETE' });
        await users.B.api(`/friends/blocks/${users.A.id}`, { method: 'DELETE' });
    });
    after(async () => {
        if (users) await users.A.api(`/friends/blocks/${users.B.id}`, { method: 'DELETE' });
        await logoutAll(users);
    });

    it('[DI-6] un message du canal général est diffusé, horodaté par le serveur et conservé dans l’historique (3.2.3)', async () => {
        const content = `test_${uniqueSuffix()}`;
        const received = waitFor(sockets.B, 'receiveMessage', { filter: isMessage(content) });
        send(sockets.A, 'general', 'usurpation', content);
        const { payload } = await received;
        assert.equal(payload.message.senderId, users.A.id, 'l’expéditeur doit venir de la session, pas du client');
        assert.ok(payload.message.id, 'le message doit avoir un identifiant serveur');
        assert.ok(payload.message.createdAt, 'le message doit avoir un horodatage serveur');

        // Relu par un autre utilisateur dans une nouvelle session (3.2.3, 3.2.1.12).
        await users.C.relogin();
        sockets.C = await users.C.connect();
        const page = await history(sockets.C, 'general');
        assert.ok(page, 'historique refusé');
        const stored = page.messages.find((m) => m.content === content);
        assert.ok(stored, 'le message n’est pas dans l’historique');
        assert.equal(stored.senderId, users.A.id);
        assert.equal(stored.id, payload.message.id);
        assert.equal(page.messages.filter((m) => m.content === content).length, 1, 'message dupliqué');
    });

    it('[SEC-6] un message vide ou trop long est refusé', async () => {
        for (const content of ['   ', 'x'.repeat(5000)]) {
            send(sockets.A, 'general', 'A', content);
            const leak = await expectSilence(sockets.B, 'receiveMessage', { window: 800, filter: isMessage(content) });
            assert.equal(leak.received, false, `message invalide diffusé (${content.length} caractères)`);
        }
    });

    it('[SEC-6] on ne peut pas écrire ni lire dans un canal de partie dont on ne fait pas partie (3.2.1.11)', async () => {
        const roomId = 'partie-inexistante-' + uniqueSuffix();
        const page = await history(sockets.C, roomId);
        assert.equal(page, null, 'historique d’un canal non rejoint lisible');
        const content = `test_${uniqueSuffix()}`;
        send(sockets.C, roomId, 'C', content);
        const leak = await expectSilence(sockets.A, 'receiveMessage', { window: 800, filter: isMessage(content) });
        assert.equal(leak.received, false);
    });

    it('[DI-6] [SEC-6] canal créé par un utilisateur : membres seulement, suppression par le créateur seulement (3.2.2.1, 3.2.2.2)', async () => {
        const name = `test_${uniqueSuffix()}`.slice(0, 20);
        const created = waitFor(sockets.A, 'userChatChannelChanged', { timeout: 3000, filter: (c) => c?.name === name });
        sockets.A.emit('createUserChatChannel', { name });
        const channel = (await created).payload;
        assert.ok(channel.id.startsWith('user-channel:'));

        // Persisté : visible dans la liste d'un autre utilisateur.
        sockets.B.emit('listUserChatChannels', { filter: name });
        const list = await waitFor(sockets.B, 'userChatChannels', { timeout: 3000, filter: (r) => r?.filter === name });
        assert.ok(list.payload.channels.some((c) => c.id === channel.id && !c.isMember));

        // Non-membre : ni lecture ni écriture.
        assert.equal(await history(sockets.B, channel.id), null, 'historique lisible par un non-membre');
        const secret = `test_${uniqueSuffix()}`;
        send(sockets.B, channel.id, 'B', secret);
        assert.equal((await expectSilence(sockets.A, 'receiveMessage', { window: 800, filter: isMessage(secret) })).received, false);

        // Non-propriétaire : suppression refusée.
        sockets.B.emit('deleteUserChatChannel', channel.id);
        const refusal = await waitFor(sockets.B, 'userChatChannelRejected', { timeout: 3000, filter: (r) => r?.action === 'delete' });
        assert.equal(refusal.payload.error, 'notOwner');

        // Membre : peut écrire, le message est conservé.
        sockets.B.emit('joinUserChatChannel', channel.id);
        await waitFor(sockets.B, 'userChatChannelChanged', { timeout: 3000, filter: (c) => c?.channelId === channel.id && c?.isMember });
        const content = `test_${uniqueSuffix()}`;
        const delivered = waitFor(sockets.A, 'receiveMessage', { filter: isMessage(content) });
        send(sockets.B, channel.id, 'B', content);
        await delivered;
        assert.ok((await history(sockets.A, channel.id)).messages.some((m) => m.content === content));

        // Suppression par le créateur : retirée pour tous et introuvable ensuite.
        const deleted = waitFor(sockets.B, 'userChatChannelDeleted', { timeout: 3000, filter: (c) => c?.channelId === channel.id });
        sockets.A.emit('deleteUserChatChannel', channel.id);
        await deleted;
        sockets.C.emit('joinUserChatChannel', channel.id);
        const gone = await waitFor(sockets.C, 'userChatChannelRejected', { timeout: 3000, filter: (r) => r?.channelId === channel.id });
        assert.equal(gone.payload.error, 'channelNotFound');
    });

    it('[SEC-10] [SEC-6] les messages entre un utilisateur et celui qui l’a bloqué sont masqués dans les deux sens (3.9.3.8, 3.9.3.9)', async () => {
        const { A, B } = users;
        assert.equal((await A.api(`/friends/blocks/${B.id}`, { method: 'PUT' })).status, 204);
        try {
            const fromBlocked = `test_${uniqueSuffix()}`;
            const toC = waitFor(sockets.C, 'receiveMessage', { filter: isMessage(fromBlocked) });
            send(sockets.B, 'general', 'B', fromBlocked);
            await toC; // un tiers le reçoit
            assert.equal((await expectSilence(sockets.A, 'receiveMessage', { window: 800, filter: isMessage(fromBlocked) })).received, false, 'A voit le message de B qu’il a bloqué');

            const fromBlocker = `test_${uniqueSuffix()}`;
            send(sockets.A, 'general', 'A', fromBlocker);
            assert.equal((await expectSilence(sockets.B, 'receiveMessage', { window: 800, filter: isMessage(fromBlocker) })).received, false, 'B voit le message de A qui l’a bloqué');

            const pageA = await history(sockets.A, 'general');
            assert.ok(!pageA.messages.some((m) => m.content === fromBlocked), 'le message masqué apparaît dans l’historique de A');
        } finally {
            await A.api(`/friends/blocks/${B.id}`, { method: 'DELETE' });
        }
    });

    it(`[P-6] délai de livraison d’un message (${LATENCY_SAMPLES} envois, moyenne < ${LATENCY_LIMIT_MS} ms)`, async (t) => {
        const samples = [];
        for (let i = 0; i < LATENCY_SAMPLES; i++) {
            const content = `test_latence_${uniqueSuffix()}`;
            const received = waitFor(sockets.B, 'receiveMessage', { filter: isMessage(content) });
            const started = performance.now();
            send(sockets.A, 'general', 'A', content);
            await received;
            samples.push(performance.now() - started);
        }
        const s = stats(samples);
        report(t, 'P-6 latence du clavardage', `moyenne ${fmt(s.mean)}, p95 ${fmt(s.p95)}, max ${fmt(s.max)} (n=${s.n})`);
        assert.ok(s.mean < LATENCY_LIMIT_MS, `moyenne de ${fmt(s.mean)}`);
    });
});
