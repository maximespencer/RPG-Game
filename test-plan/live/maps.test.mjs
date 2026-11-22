// SEC-3, DI-3, P-3 : jeux privés / privés-partagés, duplication et mises à jour en temps réel.
// Le test duplique un jeu public dans le compte TEST_A, puis supprime la copie.
import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import { firstPublicMap, fmt, loginAll, logoutAll, missingConfig, pollUntil, report, waitFor, liveTests } from './lib.mjs';

const skip = missingConfig(['A', 'B']);
const it = liveTests(skip);
const REFUSED = [403, 404];

const ids = (list) => list.map((map) => map._id);

function editBody(map, changes = {}) {
    const { name, description, size, mode, image, board } = map;
    // Le serveur renvoie la taille en texte ('10') mais exige l'enum numérique BoardSize, comme l'envoient les clients.
    return { name, description, size: Number(size), mode, image, board, ...changes };
}

describe('Jeux : visibilité, propriété et duplication', () => {
    let users;
    let source;
    let copy;

    before(async () => {
        if (skip) return;
        users = await loginAll(['A', 'B']);
        source = await firstPublicMap(users.A);
    });

    // Chaque test doit pouvoir s'exécuter seul (ex. node run.mjs SEC-3) : la copie est créée au besoin.
    async function ensureCopy() {
        if (copy) return copy;
        const response = await users.A.api(`/maps/${source._id}/duplicate`, { method: 'POST' });
        assert.equal(response.status, 201, `duplication refusée : ${JSON.stringify(response.body)}`);
        copy = response.body;
        return copy;
    }

    after(async () => {
        if (copy) await users.A.api(`/maps/${copy._id}`, { method: 'DELETE' });
        await logoutAll(users);
    });

    it('[DI-3] [P-3] la duplication crée une copie privée « _copie » au contenu identique, affichée en < 2 s (3.6.1.13 à 3.6.1.17, 3.6.2.25)', async (t) => {
        const { A, B } = users;
        const watcher = await B.connect();
        const changed = waitFor(watcher, 'maps.changed', { timeout: 2000 });
        const started = performance.now();
        const response = await A.api(`/maps/${source._id}/duplicate`, { method: 'POST' });
        assert.equal(response.status, 201);
        copy = response.body;
        await changed;
        report(t, 'P-3 avis de changement reçu par un autre client', fmt(performance.now() - started));
        await pollUntil(async () => ids((await A.api('/maps/manageable')).body).includes(copy._id));
        const delay = performance.now() - started;
        report(t, 'P-3 nouveau jeu visible dans la vue de gestion (3.6.2.25)', fmt(delay));
        assert.ok(delay < 2000, `nouveau jeu affiché en ${fmt(delay)}`);

        assert.match(copy.name, new RegExp(`^${source.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_copie\\d*$`));
        assert.equal(copy.state, 'private');
        assert.equal(copy.ownerId, A.id);
        const original = (await A.api(`/maps/${source._id}`)).body;
        const duplicated = (await A.api(`/maps/${copy._id}`)).body;
        assert.deepEqual(duplicated.board, original.board, 'le contenu du jeu n’a pas été conservé');
        assert.equal(duplicated.mode, original.mode);
        assert.equal(duplicated.size, original.size);
    });

    it('[SEC-3] un jeu privé est invisible et intouchable pour un autre utilisateur (3.6.2.8 à 3.6.2.10, 3.6.2.17)', async () => {
        await ensureCopy();
        const { B } = users;
        assert.ok(REFUSED.includes((await B.api(`/maps/${copy._id}`)).status), 'lecture du jeu privé d’un autre');
        assert.ok(!ids((await B.api('/maps/manageable')).body).includes(copy._id), 'jeu privé affiché dans la vue de gestion d’un autre');
        assert.ok(!ids((await B.api('/maps/playable')).body).includes(copy._id), 'jeu privé proposé à la création de partie d’un autre');
        assert.ok(REFUSED.includes((await B.api(`/maps/${copy._id}/edit`, { method: 'PATCH', body: editBody(copy, { description: 'pirate' }) })).status));
        assert.ok(REFUSED.includes((await B.api(`/maps/${copy._id}/state`, { method: 'PATCH', body: { state: 'public' } })).status));
        assert.ok(REFUSED.includes((await B.api(`/maps/${copy._id}/duplicate`, { method: 'POST' })).status));
        assert.ok(REFUSED.includes((await B.api(`/maps/${copy._id}`, { method: 'DELETE' })).status));
        assert.equal((await users.A.api(`/maps/${copy._id}`)).body.description, copy.description, 'le jeu a été modifié');
    });

    it('[SEC-3] un jeu privé-partagé est jouable mais ni modifiable ni supprimable par un autre (3.6.2.12 à 3.6.2.14, 3.6.2.18, 3.6.2.20)', async () => {
        await ensureCopy();
        const { A, B } = users;
        assert.equal((await A.api(`/maps/${copy._id}/state`, { method: 'PATCH', body: { state: 'shared' } })).status, 200);
        await pollUntil(async () => ids((await B.api('/maps/playable')).body).includes(copy._id));
        assert.ok(!ids((await B.api('/maps/manageable')).body).includes(copy._id), 'jeu privé-partagé affiché dans la vue de gestion d’un autre');
        assert.ok(REFUSED.includes((await B.api(`/maps/${copy._id}/edit`, { method: 'PATCH', body: editBody(copy, { description: 'pirate' }) })).status));
        assert.ok(REFUSED.includes((await B.api(`/maps/${copy._id}/state`, { method: 'PATCH', body: { state: 'public' } })).status));
        assert.ok(REFUSED.includes((await B.api(`/maps/${copy._id}`, { method: 'DELETE' })).status));
        assert.ok(REFUSED.includes((await B.api(`/maps/${copy._id}/duplicate`, { method: 'POST' })).status), 'seuls les jeux publics se dupliquent');
        assert.equal((await A.api(`/maps/${copy._id}`)).body.state, 'shared');
    });

    it('[DI-3] [P-3] une modification met à jour la date et apparaît chez les autres en < 2 s (3.6.1.32, 3.6.2.26, 3.6.2.28)', async (t) => {
        await ensureCopy();
        const { A, B } = users;
        // B ne voit la modification que si le jeu lui est visible : privé-partagé (sans dépendre du test SEC-3).
        assert.equal((await A.api(`/maps/${copy._id}/state`, { method: 'PATCH', body: { state: 'shared' } })).status, 200);
        await pollUntil(async () => ids((await B.api('/maps/playable')).body).includes(copy._id));
        const before = (await A.api(`/maps/${copy._id}`)).body;
        const description = `test_${Date.now()}`;
        const started = performance.now();
        const edit = await A.api(`/maps/${copy._id}/edit`, { method: 'PATCH', body: editBody(before, { description }) });
        assert.equal(edit.status, 200, `modification refusée : ${JSON.stringify(edit.body)}`);
        await pollUntil(async () => (await B.api('/maps/playable')).body.some((map) => map._id === copy._id && map.description === description));
        const delay = performance.now() - started;
        report(t, 'P-3 modification visible chez un autre utilisateur (3.6.2.26/28)', fmt(delay));
        assert.ok(delay < 2000);
        const after = (await A.api(`/maps/${copy._id}`)).body;
        assert.equal(after.description, description);
        // lastModified est une date au jour près (toLocaleDateString('fr-FR'), ex. 20/11/2026) : elle doit valoir aujourd'hui.
        assert.equal(after.lastModified, new Date().toLocaleDateString('fr-FR'), 'la date de modification n’est pas celle du jour');
        assert.deepEqual(after.board, before.board, 'le plateau a changé');
    });

    it('[DI-3] [P-3] la suppression retire le jeu partout en < 2 s (3.6.2.27)', async (t) => {
        await ensureCopy();
        const { A, B } = users;
        const watcher = await B.connect();
        const deleted = waitFor(watcher, 'mapDeleted', { timeout: 2000, filter: (id) => id === copy._id });
        const started = performance.now();
        assert.equal((await A.api(`/maps/${copy._id}`, { method: 'DELETE' })).status, 204);
        await deleted;
        await pollUntil(async () => !ids((await B.api('/maps/playable')).body).includes(copy._id));
        const delay = performance.now() - started;
        report(t, 'P-3 jeu supprimé retiré chez un autre utilisateur (3.6.2.27)', fmt(delay));
        assert.ok(delay < 2000);
        assert.equal((await A.api(`/maps/${copy._id}`)).status, 404);
        copy = undefined;
    });
});
