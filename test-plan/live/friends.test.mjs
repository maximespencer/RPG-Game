// DI-10, SEC-10, P-10 : demandes d'amitié et blocage contre le vrai serveur (comptes TEST_A et TEST_B).
// Les tests remettent A et B dans l'état « ni amis, ni bloqués » au début et à la fin.
import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import { fmt, loginAll, logoutAll, missingConfig, pollUntil, report, waitFor, liveTests } from './lib.mjs';

const skip = missingConfig(['A', 'B']);
const it = liveTests(skip);

async function resetRelationship(A, B) {
    await A.api(`/friends/blocks/${B.id}`, { method: 'DELETE' });
    await B.api(`/friends/blocks/${A.id}`, { method: 'DELETE' });
    await A.api(`/friends/${B.id}`, { method: 'DELETE' });
    for (const [user, other] of [[A, B], [B, A]]) {
        const snapshot = (await user.api('/friends')).body;
        for (const request of [...snapshot.outgoingRequests, ...snapshot.incomingRequests]) {
            if (request.profile.id !== other.id) continue;
            const isOutgoing = snapshot.outgoingRequests.includes(request);
            await user.api(isOutgoing ? `/friends/requests/${request.id}` : `/friends/requests/${request.id}/reject`, {
                method: isOutgoing ? 'DELETE' : 'PATCH',
            });
        }
    }
}

const searchFinds = async (searcher, target) =>
    ((await searcher.api(`/friends/search?q=${encodeURIComponent(target.username)}`)).body ?? []).some((profile) => profile.id === target.id);
const isFriend = async (user, other) => (await user.api('/friends')).body.friends.some((friend) => friend.id === other.id);

describe('Amis et blocage', () => {
    let users;

    before(async () => {
        if (skip) return;
        users = await loginAll(['A', 'B']);
        await resetRelationship(users.A, users.B);
    });
    after(async () => {
        if (users) await resetRelationship(users.A, users.B);
        await logoutAll(users);
    });

    it('[P-10] [DI-10] une demande d’amitié arrive en < 2 s, survit à une reconnexion et l’amitié est sauvegardée (3.9.1.2, 3.9.1.3, 3.9.1.7)', async (t) => {
        const { A, B } = users;
        const socketB = await B.connect();
        const received = waitFor(socketB, 'friendsChanged', { timeout: 2000, filter: (p) => p?.kind === 'requestReceived' });
        const started = performance.now();
        const sent = await A.api('/friends/requests', { method: 'POST', body: { targetUserId: B.id } });
        assert.equal(sent.status, 201);
        await received;
        const delay = performance.now() - started;
        report(t, 'P-10 demande d’amitié reçue (3.9.1.3)', fmt(delay));
        assert.ok(delay < 2000);

        await B.relogin();
        const incoming = (await B.api('/friends')).body.incomingRequests;
        const request = incoming.find((r) => r.profile.id === A.id);
        assert.ok(request, 'la demande n’est plus là après la reconnexion');

        assert.equal((await B.api(`/friends/requests/${request.id}/accept`, { method: 'PATCH' })).status, 200);
        await A.relogin();
        assert.ok(await isFriend(A, B), 'l’ami n’est pas conservé pour A');
        assert.ok(await isFriend(B, A), 'l’ami n’est pas conservé pour B');
        assert.equal((await A.api('/friends/requests', { method: 'POST', body: { targetUserId: B.id } })).status, 409, 'demande en double acceptée');
    });

    it('[SEC-10] [P-10] [DI-10] un blocage s’applique partout en < 2 s et persiste (3.9.3.2, 3.9.3.3, 3.9.3.10, 3.9.3.11)', async (t) => {
        const { A, B } = users;
        if (!(await isFriend(A, B))) {
            const request = await A.api('/friends/requests', { method: 'POST', body: { targetUserId: B.id } });
            await B.api(`/friends/requests/${request.body.id}/accept`, { method: 'PATCH' });
        }
        assert.ok(await searchFinds(B, A), 'B doit trouver A avant le blocage');

        const started = performance.now();
        assert.equal((await A.api(`/friends/blocks/${B.id}`, { method: 'PUT' })).status, 204);
        await pollUntil(async () => !(await searchFinds(B, A)) && !(await isFriend(A, B)), { timeout: 2000 });
        const delay = performance.now() - started;
        report(t, 'P-10 effets du blocage appliqués (3.9.3.11)', fmt(delay));
        assert.ok(delay < 2000);

        assert.ok(!(await isFriend(B, A)), 'l’amitié n’a pas été retirée pour B (3.9.3.2)');
        const request = await B.api('/friends/requests', { method: 'POST', body: { targetUserId: A.id } });
        assert.ok(request.status >= 400, `B a pu envoyer une demande à A qui l’a bloqué (${request.status})`);

        await A.relogin();
        await B.relogin();
        const blocked = await A.api('/friends/blocks');
        assert.equal(blocked.status, 200);
        assert.ok(JSON.stringify(blocked.body).includes(B.id), 'le blocage n’est pas conservé d’une session à l’autre (3.9.3.10)');
        assert.ok(!(await searchFinds(B, A)), 'le blocage ne s’applique plus après la reconnexion');
    });

    it('[SEC-10] un utilisateur ne peut pas lever le blocage décidé par un autre', async () => {
        const { A, B } = users;
        await B.api(`/friends/blocks/${A.id}`, { method: 'DELETE' }); // B n'a bloqué personne : sans effet
        assert.ok(JSON.stringify((await A.api('/friends/blocks')).body).includes(B.id), 'le blocage de A a été levé par B');
        assert.ok(!(await searchFinds(B, A)));
    });

    it('[P-10] la levée du blocage s’applique en < 2 s sans restaurer l’amitié (3.9.3.13, 3.9.3.14)', async (t) => {
        const { A, B } = users;
        const started = performance.now();
        assert.equal((await A.api(`/friends/blocks/${B.id}`, { method: 'DELETE' })).status, 204);
        await pollUntil(async () => searchFinds(B, A), { timeout: 2000 });
        const delay = performance.now() - started;
        report(t, 'P-10 levée du blocage appliquée (3.9.3.14)', fmt(delay));
        assert.ok(delay < 2000);
        assert.ok(!(await isFriend(A, B)), 'la levée du blocage ne doit pas restaurer l’amitié');
    });

    it('[SEC-10] on ne peut pas se bloquer soi-même ni bloquer un identifiant invalide', async () => {
        const { A } = users;
        assert.equal((await A.api(`/friends/blocks/${A.id}`, { method: 'PUT' })).status, 400);
        assert.equal((await A.api('/friends/blocks/pas-un-uuid', { method: 'PUT' })).status, 400);
    });
});
