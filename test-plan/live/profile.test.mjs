// DI-7, DI-8, DI-11, Q-DI-4.2 : données de compte conservées après déconnexion/reconnexion (4.2.4).
// Les préférences de TEST_A sont modifiées comme le font les clients, puis remises à leur valeur d'origine.
import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import { loginAll, logoutAll, missingConfig, rest, liveTests } from './lib.mjs';

const skip = missingConfig(['A']);
const it = liveTests(skip);
const PREFERENCES = 'theme,language,tutorial_step,tutorial_completed,avatar,username';

async function readProfile(user) {
    const { status, body } = await rest(user.token, `profiles?id=eq.${user.id}&select=${PREFERENCES}`);
    assert.equal(status, 200);
    return body[0];
}

async function patchProfile(user, changes) {
    const { status, body } = await rest(user.token, `profiles?id=eq.${user.id}`, { method: 'PATCH', body: changes, prefer: 'return=representation' });
    assert.equal(status, 200, `mise à jour refusée : ${JSON.stringify(body)}`);
    assert.equal(body.length, 1);
}

describe('Données de compte persistantes', () => {
    let users;
    let original;

    before(async () => {
        if (skip) return;
        users = await loginAll(['A']);
        original = await readProfile(users.A);
    });
    after(async () => {
        if (original && users?.A?.token) {
            const { theme, language, tutorial_step, tutorial_completed } = original;
            await patchProfile(users.A, { theme, language, tutorial_step, tutorial_completed });
        }
        await logoutAll(users);
    });

    it('[DI-8] [Q-DI-4.2] le thème et la langue sont conservés d’une session à l’autre (3.8.2)', async () => {
        const { A } = users;
        const theme = original.theme === 'dark' ? 'light' : 'dark';
        const language = original.language === 'fr' ? 'en' : 'fr';
        await patchProfile(A, { theme, language });
        await A.relogin();
        const reread = await readProfile(A);
        assert.equal(reread.theme, theme);
        assert.equal(reread.language, language);
    });

    it('[DI-8] une valeur de thème ou de langue inconnue est refusée', async () => {
        const { A } = users;
        for (const changes of [{ theme: 'rose' }, { language: 'de' }]) {
            const { ok } = await rest(A.token, `profiles?id=eq.${A.id}`, { method: 'PATCH', body: changes });
            assert.equal(ok, false, `valeur acceptée : ${JSON.stringify(changes)}`);
        }
    });

    it('[DI-11] [Q-DI-4.2] la progression du tutoriel est conservée (3.10.1.14, 3.10.1.17 à 3.10.1.19)', async () => {
        const { A } = users;
        await patchProfile(A, { tutorial_step: 'account', tutorial_completed: false });
        await A.relogin();
        let reread = await readProfile(A);
        assert.equal(reread.tutorial_step, 'account');
        assert.equal(reread.tutorial_completed, false);

        await patchProfile(A, { tutorial_completed: true });
        await A.relogin();
        reread = await readProfile(A);
        assert.equal(reread.tutorial_completed, true);
    });

    it('[DI-7] l’avatar et le pseudonyme sont relus à l’identique dans une nouvelle session (3.4.2.3, 3.4.3.4)', async () => {
        const { A } = users;
        await A.relogin();
        const reread = await readProfile(A);
        assert.equal(reread.avatar, original.avatar);
        assert.equal(reread.username, original.username);
    });

    it('[DI-7] les statistiques affichées correspondent exactement à la base (3.3.2.1.7 à 3.3.2.1.10)', async () => {
        const { A } = users;
        const shown = await A.api('/user-statistics');
        assert.equal(shown.status, 200);
        const rows = (await rest(A.token, `user_game_statistics?user_id=eq.${A.id}`)).body;
        for (const row of rows) {
            const stat = shown.body.find((s) => s.mode === row.game_mode);
            assert.ok(stat, `mode ${row.game_mode} absent de la réponse`);
            assert.equal(stat.gamesPlayed, Number(row.games_played));
            assert.equal(stat.gamesWon, Number(row.games_won));
            const expectedAverage = Number(row.games_played) ? Number(row.total_duration_seconds) / Number(row.games_played) : 0;
            assert.ok(Math.abs(stat.averageGameLengthSeconds - expectedAverage) <= 1, `durée moyenne ${stat.averageGameLengthSeconds} ≠ ${expectedAverage}`);
            assert.ok(stat.gamesWon <= stat.gamesPlayed);
        }
    });
});
