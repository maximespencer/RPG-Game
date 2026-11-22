// SEC-9, DI-9, P-9 : boutique et monnaie virtuelle contre le vrai serveur.
// Attention : le test d'achat dépense réellement des pièces du premier compte de test (A, B puis C)
// qui a encore un article abordable non possédé (le moins cher).
import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import { balanceOf, fmt, loginAll, logoutAll, missingConfig, report, rest, waitFor, liveTests } from './lib.mjs';

const skip = missingConfig(['A']);
const it = liveTests(skip);

// Copie de common/constants/boutique.const.ts (BOUTIQUE_ITEM_PRICES).
const PRICES = {
    'game-avatar-nebula': 150,
    'game-avatar-void': 200,
    'game-avatar-starlight': 250,
    'game-avatar-phantom': 300,
    'profile-avatar-golden': 100,
    'profile-avatar-crimson': 150,
    'profile-avatar-azure': 200,
    'profile-avatar-silver': 250,
    'name-color-gold': 50,
    'name-color-pink': 75,
    'name-color-cyan': 100,
    'name-color-mint': 125,
};

describe('Monnaie virtuelle', () => {
    let users;

    before(async () => {
        if (skip) return;
        users = await loginAll(['A', ...['B', 'C'].filter((key) => !missingConfig([key]))]);
    });

    // Premier compte qui peut encore acheter quelque chose, avec l'article le moins cher.
    async function findBuyer() {
        for (const user of Object.values(users)) {
            const { balance, ownedItemIds } = (await user.api('/wallet')).body;
            const item = Object.entries(PRICES)
                .filter(([id, price]) => price <= balance && !ownedItemIds.includes(id))
                .sort((a, b) => a[1] - b[1])[0];
            if (item) return { user, balance, itemId: item[0], price: item[1] };
        }
        return null;
    }
    after(() => logoutAll(users));

    it('[DI-9] le solde est strictement positif ou nul et identique entre le serveur et la base (3.7.1.1)', async () => {
        const { A } = users;
        const wallet = await A.api('/wallet');
        assert.equal(wallet.status, 200);
        assert.ok(Number.isSafeInteger(wallet.body.balance) && wallet.body.balance >= 0);
        const row = await rest(A.token, `user_wallets?user_id=eq.${A.id}&select=balance`);
        assert.equal(row.body?.[0]?.balance, wallet.body.balance, 'le serveur et Supabase ne donnent pas le même solde');
        const items = await rest(A.token, `user_owned_items?user_id=eq.${A.id}&select=item_id`);
        assert.deepEqual(new Set(items.body.map((r) => r.item_id)), new Set(wallet.body.ownedItemIds));
    });

    it('[SEC-9] un article inconnu est refusé sans débit', async () => {
        const { A } = users;
        const before = await balanceOf(A);
        const { status } = await A.api('/wallet/purchases', { method: 'POST', body: { itemId: 'article-inexistant' } });
        assert.equal(status, 404);
        assert.equal(await balanceOf(A), before);
    });

    it('[SEC-9] un corps de requête invalide est refusé', async () => {
        const { A } = users;
        for (const body of [{}, { itemId: '' }, { itemId: 42 }]) {
            const { status } = await A.api('/wallet/purchases', { method: 'POST', body });
            assert.equal(status, 400, `corps ${JSON.stringify(body)} → ${status}`);
        }
    });

    it('[SEC-9] l’achat est refusé si le solde est insuffisant (3.7.1.17)', async (t) => {
        const { A } = users;
        const { balance, ownedItemIds } = (await A.api('/wallet')).body;
        const tooExpensive = Object.entries(PRICES).find(([id, price]) => price > balance && !ownedItemIds.includes(id));
        if (!tooExpensive) return t.skip(`solde de ${balance} : aucun article non possédé ne coûte plus cher`);
        const { status, body } = await A.api('/wallet/purchases', { method: 'POST', body: { itemId: tooExpensive[0] } });
        assert.equal(status, 409);
        assert.match(JSON.stringify(body), /INSUFFICIENT_FUNDS/);
        assert.equal(await balanceOf(A), balance);
    });

    it('[SEC-9] [DI-9] [P-9] un achat débite le prix exact, une seule fois, et le solde affiché suit en < 2 s (3.7.1.18, 3.7.1.20 à 3.7.1.23)', async (t) => {
        const buyer = await findBuyer();
        if (!buyer) return t.skip('aucun compte de test n’a d’article abordable non possédé');
        const { user: A, balance, itemId, price } = buyer;
        t.diagnostic(`acheteur : ${A.username}, article ${itemId} (${price} pièces)`);
        const socket = await A.connect();

        const pushed = waitFor(socket, 'walletUpdated', { timeout: 2000 });
        const started = performance.now();
        const purchase = await A.api('/wallet/purchases', { method: 'POST', body: { itemId } });
        assert.equal(purchase.status, 201);
        assert.equal(purchase.body.balance, balance - price, 'le prix débité est incorrect');
        assert.ok(purchase.body.ownedItemIds.includes(itemId));
        const { payload } = await pushed;
        const pushDelay = performance.now() - started;
        assert.equal(payload.balance, balance - price);
        report(t, 'P-9 délai de mise à jour du solde (3.7.1.21)', fmt(pushDelay));
        assert.ok(pushDelay < 2000, `solde mis à jour en ${fmt(pushDelay)} (> 2 s)`);

        // Rachat du même article : refusé, pas de second débit (3.7.1.18).
        const again = await A.api('/wallet/purchases', { method: 'POST', body: { itemId } });
        assert.equal(again.status, 409);
        assert.match(JSON.stringify(again.body), /ITEM_ALREADY_OWNED/);
        assert.equal(await balanceOf(A), balance - price);

        // L'achat appartient au compte, pas à la session ni au client (3.7.1.22, 4.2.4).
        await A.relogin();
        const reread = (await A.api('/wallet')).body;
        assert.equal(reread.balance, balance - price);
        assert.ok(reread.ownedItemIds.includes(itemId));
    });

    it('[SEC-9] deux achats simultanés du même article ne débitent qu’une fois', async (t) => {
        const buyer = await findBuyer();
        if (!buyer) return t.skip('aucun compte de test n’a d’article abordable non possédé');
        const { user: A, balance, itemId, price } = buyer;
        t.diagnostic(`acheteur : ${A.username}, article ${itemId} (${price} pièces)`);
        const results = await Promise.all(
            Array.from({ length: 3 }, () => A.api('/wallet/purchases', { method: 'POST', body: { itemId } })),
        );
        assert.equal(results.filter((r) => r.status === 201).length, 1, `statuts : ${results.map((r) => r.status)}`);
        assert.equal(await balanceOf(A), balance - price);
    });
});
