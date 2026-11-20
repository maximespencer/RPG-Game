// Q-P-4.1, Q-P-4.3 : temps de réponse côté serveur des actions fréquentes et de la recherche de profils.
// La part « client » (rendu) de 4.1.2 et 4.3.3 se mesure avec Chrome/Flutter DevTools (voir manual/performance.md).
import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import { fmt, loginAll, logoutAll, missingConfig, report, stats, liveTests } from './lib.mjs';

const skip = missingConfig(['A', 'B']);
const it = liveTests(skip);
const ROUNDS = 20;

describe('Temps de réponse', () => {
    let users;

    before(async () => {
        if (skip) return;
        users = await loginAll(['A', 'B']);
    });
    after(() => logoutAll(users));

    it(`[Q-P-4.1] les actions fréquentes répondent en moyenne en < 500 ms (4.1.2, ${ROUNDS} mesures chacune)`, async (t) => {
        const { A, B } = users;
        const actions = {
            'consulter le solde': () => A.api('/wallet'),
            'liste d’amis': () => A.api('/friends'),
            'jeux jouables': () => A.api('/maps/playable'),
            'vue de gestion des jeux': () => A.api('/maps/manageable'),
            'statistiques': () => A.api('/user-statistics'),
            'recherche de profil': () => A.api(`/friends/search?q=${encodeURIComponent(B.username)}`),
        };
        const all = [];
        for (const [label, run] of Object.entries(actions)) {
            const samples = [];
            for (let i = 0; i < ROUNDS; i++) {
                const { status, elapsed } = await run();
                assert.equal(status, 200, `${label} → ${status}`);
                samples.push(elapsed);
            }
            const s = stats(samples);
            all.push(...samples);
            report(t, `Q-P-4.1 ${label}`, `moyenne ${fmt(s.mean)}, p95 ${fmt(s.p95)}`);
        }
        const overall = stats(all);
        report(t, 'Q-P-4.1 toutes actions', `moyenne ${fmt(overall.mean)}, p95 ${fmt(overall.p95)} (n=${overall.n})`);
        assert.ok(overall.mean < 500, `moyenne de ${fmt(overall.mean)}`);
    });

    it('[Q-P-4.3] une recherche de profil retourne le résultat en < 2 s (4.3.2)', async (t) => {
        const { A, B } = users;
        const samples = [];
        for (let i = 0; i < ROUNDS; i++) {
            const { status, body, elapsed } = await A.api(`/friends/search?q=${encodeURIComponent(B.username)}`);
            assert.equal(status, 200);
            assert.ok(body.some((profile) => profile.id === B.id), 'le profil cherché est absent des résultats');
            samples.push(elapsed);
        }
        const s = stats(samples);
        report(t, 'Q-P-4.3 recherche de profil (4.3.2)', `moyenne ${fmt(s.mean)}, max ${fmt(s.max)}`);
        assert.ok(s.max < 2000, `recherche la plus lente : ${fmt(s.max)}`);
    });
});
