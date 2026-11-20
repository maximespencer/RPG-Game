// SEC-1, SEC-6, SEC-9, SEC-10 : ce qu'un client modifié pourrait tenter directement contre Supabase
// (PostgREST) avec un vrai jeton utilisateur. Seul le serveur doit pouvoir modifier ces données.
import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import { balanceOf, loginAll, logoutAll, missingConfig, rest, rpc, liveTests } from './lib.mjs';

const skip = missingConfig(['A', 'B']);
const it = liveTests(skip);

// Un identifiant quelconque : tenter de réécrire la clé primaire de son profil doit échouer.
const B_ID_PLACEHOLDER = '00000000-0000-4000-8000-000000000000';

// Le refus doit venir des droits (42501 / 401 / 403), pas d'une signature introuvable (PGRST202) :
// sinon le test passerait même si la fonction était exposée aux clients.
function assertPermissionDenied(result) {
    assert.equal(result.ok, false, `appel RPC accepté : ${JSON.stringify(result.body)}`);
    assert.notEqual(result.body?.code, 'PGRST202', `fonction introuvable, le test ne prouve rien : ${result.body?.message}`);
}

// Refus = erreur HTTP, ou aucune ligne touchée/retournée (RLS filtre silencieusement).
function assertRefused(result, message) {
    const touched = Array.isArray(result.body) ? result.body.length : 0;
    assert.ok(!result.ok || touched === 0, `${message} (HTTP ${result.status}, ${JSON.stringify(result.body).slice(0, 200)})`);
}

describe('Protection des données dans Supabase', () => {
    let users;

    before(async () => {
        if (skip) return;
        users = await loginAll(['A', 'B']);
    });
    after(() => logoutAll(users));

    it('[SEC-9] un client ne peut pas modifier son solde directement (3.7.1, seul le serveur modifie les soldes)', async () => {
        const { A } = users;
        const before = await balanceOf(A);
        const update = await rest(A.token, `user_wallets?user_id=eq.${A.id}`, { method: 'PATCH', body: { balance: 99999 }, prefer: 'return=representation' });
        assertRefused(update, 'mise à jour directe du solde acceptée');
        const insert = await rest(A.token, 'user_wallets', { method: 'POST', body: { user_id: A.id, balance: 99999 }, prefer: 'return=representation' });
        assertRefused(insert, 'création directe d’un portefeuille acceptée');
        assert.equal(await balanceOf(A), before, 'le solde a changé');
    });

    it('[SEC-9] un client ne peut pas s’attribuer un article sans l’acheter', async () => {
        const { A } = users;
        const insert = await rest(A.token, 'user_owned_items', {
            method: 'POST',
            body: { user_id: A.id, item_id: 'game-avatar-phantom' },
            prefer: 'return=representation',
        });
        assertRefused(insert, 'insertion directe d’un article acceptée');
    });

    it('[SEC-9] les fonctions de monnaie réservées au serveur sont refusées aux clients', async () => {
        const { A } = users;
        const before = await balanceOf(A);
        const attempts = [
            rpc(A.token, 'award_coins', { p_user_ids: [A.id], p_amounts: [1000], p_starting_balance: 0, p_max_balance: 5000 }),
            rpc(A.token, 'spend_coins', { p_user_id: A.id, p_amount: -1000, p_starting_balance: 0 }),
            rpc(A.token, 'purchase_item', { p_user_id: A.id, p_item_id: 'name-color-gold', p_price: 0, p_starting_balance: 0 }),
            rpc(A.token, 'ensure_wallet', { p_user_id: A.id, p_starting_balance: 99999 }),
        ];
        for (const result of await Promise.all(attempts)) assertPermissionDenied(result);
        assert.equal(await balanceOf(A), before, 'le solde a changé');
    });

    it('[SEC-9] un utilisateur ne voit pas le portefeuille ni les articles d’un autre', async () => {
        const { A, B } = users;
        const wallet = await rest(A.token, `user_wallets?user_id=eq.${B.id}`);
        assertRefused(wallet, 'portefeuille d’un autre utilisateur lisible');
        const items = await rest(A.token, `user_owned_items?user_id=eq.${B.id}`);
        assertRefused(items, 'articles d’un autre utilisateur lisibles');
    });

    it('[SEC-1] un utilisateur ne peut pas lire les statistiques d’un autre', async () => {
        const { A, B } = users;
        assertRefused(await rest(A.token, `user_game_statistics?user_id=eq.${B.id}`), 'statistiques d’un autre utilisateur lisibles');
    });

    it('[SEC-1] un utilisateur ne peut pas modifier le profil d’un autre', async () => {
        const { A, B } = users;
        const update = await rest(A.token, `profiles?id=eq.${B.id}`, { method: 'PATCH', body: { theme: 'light' }, prefer: 'return=representation' });
        assertRefused(update, 'profil d’un autre utilisateur modifié');
    });

    it('[SEC-1] un utilisateur ne peut pas modifier les colonnes protégées de son propre profil', async () => {
        const { A } = users;
        for (const body of [{ is_deleted: true }, { id: B_ID_PLACEHOLDER }]) {
            const update = await rest(A.token, `profiles?id=eq.${A.id}`, { method: 'PATCH', body, prefer: 'return=representation' });
            assertRefused(update, `colonne protégée modifiée : ${Object.keys(body)[0]}`);
        }
    });

    it('[SEC-9] un utilisateur ne peut pas équiper une couleur de nom qu’il ne possède pas', async () => {
        const { A } = users;
        const owned = await A.api('/wallet');
        const notOwned = ['name-color-gold', 'name-color-pink', 'name-color-cyan', 'name-color-mint'].find((id) => !owned.body.ownedItemIds.includes(id));
        if (!notOwned) return; // le compte possède déjà toutes les couleurs
        const update = await rest(A.token, `profiles?id=eq.${A.id}`, { method: 'PATCH', body: { name_color: notOwned }, prefer: 'return=representation' });
        assertRefused(update, 'cosmétique non acheté équipé');
    });

    it('[SEC-6] les messages et canaux de clavardage ne sont pas lisibles directement', async () => {
        const { A } = users;
        for (const table of ['chat_messages', 'chat_channels', 'chat_channel_members']) {
            assertRefused(await rest(A.token, `${table}?limit=1`), `table ${table} lisible`);
        }
        const insert = await rest(A.token, 'chat_messages', {
            method: 'POST',
            body: { channel_id: 'general', sender_id: A.id, content: 'injection' },
            prefer: 'return=representation',
        });
        assertRefused(insert, 'message inséré sans passer par le serveur');
    });

    it('[SEC-10] les relations d’amitié et les blocages ne sont pas modifiables directement', async () => {
        const { A, B } = users;
        assertRefused(await rest(A.token, 'friendships?limit=1'), 'table friendships lisible');
        assertRefused(await rest(A.token, 'user_blocks?limit=1'), 'table user_blocks lisible');
        const forged = await rest(A.token, 'friendships', {
            method: 'POST',
            body: { requester_id: B.id, addressee_id: A.id, status: 'accepted' },
            prefer: 'return=representation',
        });
        assertRefused(forged, 'amitié forgée acceptée');
        for (const fn of ['block_user', 'unblock_user']) {
            assertPermissionDenied(await rpc(A.token, fn, { p_blocker_id: B.id, p_blocked_id: A.id }));
        }
    });

    it('[SEC-1] les codes de récupération de mot de passe ne sont pas lisibles', async () => {
        const { A } = users;
        assertRefused(await rest(A.token, 'password_reset_codes?limit=1'), 'codes de récupération lisibles');
        assertRefused(await rest(null, 'password_reset_codes?limit=1'), 'codes de récupération lisibles sans connexion');
    });
});
