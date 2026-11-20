// SEC-2, SEC-2.3, DI-2.3, SEC-4, DI-4, P-2, P-4 : création d'une partie, prix d'entrée et accès,
// par les mêmes événements socket que les clients. Prix d'entrée de 1 pièce, remboursé à la sortie.
import assert from 'node:assert/strict';
import { after, before, describe } from 'node:test';
import {
    balanceOf,
    createGame,
    expectSilence,
    firstPublicMap,
    fmt,
    joinGame,
    loginAll,
    logoutAll,
    makePlayer,
    missingConfig,
    pollUntil,
    report,
    sleep,
    waitFor, liveTests } from './lib.mjs';

const skip = missingConfig(['A', 'B', 'C']);
const it = liveTests(skip);
const FEE = 1;

async function makeStrangers(A, C) {
    await A.api(`/friends/${C.id}`, { method: 'DELETE' });
    await A.api(`/friends/blocks/${C.id}`, { method: 'DELETE' });
    await C.api(`/friends/blocks/${A.id}`, { method: 'DELETE' });
}

function quit(socket, roomId) {
    socket.emit('playerQuit', { roomId });
}

describe('Salle d’attente et accès aux parties', () => {
    let users;

    before(async () => {
        if (skip) return;
        users = await loginAll(['A', 'B', 'C']);
        await makeStrangers(users.A, users.C);
        await users.A.api(`/friends/blocks/${users.B.id}`, { method: 'DELETE' });
        await users.B.api(`/friends/blocks/${users.A.id}`, { method: 'DELETE' });
    });
    after(async () => {
        if (users) await makeStrangers(users.A, users.C);
        await logoutAll(users);
    });

    it('[SEC-2] un prix d’entrée supérieur au solde ou invalide est refusé sans débit (3.7.2.3)', async () => {
        const { A } = users;
        const before = await balanceOf(A);
        for (const entryFee of [before + 1, -5, 1.5, 'gratuit']) {
            const { error, socket } = await createGame(A, { entryFee });
            assert.ok(error, `partie créée avec un prix d’entrée de ${entryFee}`);
            assert.ok(['INSUFFICIENT_FUNDS', 'INVALID_DATA'].includes(error.code), `code ${error.code}`);
            socket.disconnect();
        }
        assert.equal(await balanceOf(A), before, 'le solde a changé');
    });

    it('[SEC-2] un avatar de la boutique non acheté est refusé', async () => {
        const { A } = users;
        const owned = (await A.api('/wallet')).body.ownedItemIds;
        const exclusive = [
            ['game-avatar-nebula', 13],
            ['game-avatar-void', 14],
            ['game-avatar-starlight', 15],
            ['game-avatar-phantom', 16],
        ].find(([id]) => !owned.includes(id));
        if (!exclusive) return;
        const socket = await A.connect();
        socket.emit('createGame', { selectedMap: await firstPublicMap(A), player: makePlayer(exclusive[1]) });
        const { payload } = await waitFor(socket, 'error', { timeout: 5000 });
        assert.equal(payload.code, 'INVALID_DATA');
        socket.disconnect();
    });

    it('[P-2] [P-4] [SEC-2.3] [DI-2.3] [DI-4] prix d’entrée débité une seule fois, remboursé à la sortie, liste mise à jour en < 2 s', async (t) => {
        const { A, B } = users;
        const [startA, startB] = [await balanceOf(A), await balanceOf(B)];
        if (startA < FEE || startB < FEE) return t.skip('TEST_A et TEST_B doivent avoir au moins 1 pièce');

        // P-2 (3.5.1.10) : un autre client apprend la nouvelle partie en < 2 s.
        const watcher = await B.connect();
        const listChanged = waitFor(watcher, 'gamesChanged', { timeout: 2000 });
        const started = performance.now();
        const { game, error, socket: socketA } = await createGame(A, { entryFee: FEE });
        assert.ok(game, `création refusée : ${JSON.stringify(error)}`);
        await listChanged;
        watcher.emit('getUnlockedGames');
        const listed = await waitFor(watcher, 'UnlockedGamesList', { timeout: 2000 });
        const listDelay = performance.now() - started;
        report(t, 'P-2 nouvelle partie visible dans la liste (3.5.1.10)', fmt(listDelay));
        assert.ok(listed.payload.some((g) => g.roomId === game.roomId), 'la partie n’est pas dans la liste des parties');
        assert.ok(listDelay < 2000);
        assert.equal(game.entryFee, FEE);
        assert.equal(await balanceOf(A), startA - FEE, 'organisateur non débité (3.7.2.8)');

        // Entrée de B : débit unique (3.7.2.7, 3.7.2.19).
        const join = await joinGame(B, game.roomId, { socket: watcher });
        assert.ok(join.game, `B refusé : ${JSON.stringify(join.error)}`);
        report(t, 'P-4 temps pour rejoindre une partie', fmt(join.elapsed));
        assert.ok(join.elapsed < 2000);
        assert.equal(await balanceOf(B), startB - FEE, 'joueur non débité');
        const again = await joinGame(B, game.roomId);
        assert.ok(again.error, 'un même compte a rejoint deux fois');
        again.socket.disconnect();
        await sleep(300);
        assert.equal(await balanceOf(B), startB - FEE, 'le prix d’entrée a été débité deux fois (3.7.2.19)');

        // Sortie de B avant le début : remboursé (3.7.2.9).
        quit(watcher, game.roomId);
        await pollUntil(async () => (await balanceOf(B)) === startB, { timeout: 3000 });

        // Départ de l'organisateur : partie annulée, organisateur remboursé.
        quit(socketA, game.roomId);
        await pollUntil(async () => (await balanceOf(A)) === startA, { timeout: 3000 });
    });

    it('[SEC-4] une partie « amis seulement » est fermée aux non-amis, même avec des places libres (3.9.2.2, 3.9.2.3)', async () => {
        const { A, C } = users;
        const startC = await balanceOf(C);
        const { game, error, socket } = await createGame(A, { access: 'friendsOnly' });
        assert.ok(game, `création refusée : ${JSON.stringify(error)}`);
        try {
            const join = await joinGame(C, game.roomId);
            assert.equal(join.error?.code, 'FRIENDS_ONLY_ACCESS_DENIED');
            join.socket.disconnect();
            assert.equal(await balanceOf(C), startC, 'un non-ami refusé a été débité');
        } finally {
            quit(socket, game.roomId);
        }
    });

    it('[SEC-4] un utilisateur bloqué ne peut pas entrer dans la partie de celui qui l’a bloqué (3.9.3.4)', async () => {
        const { A, C } = users;
        assert.equal((await A.api(`/friends/blocks/${C.id}`, { method: 'PUT' })).status, 204);
        const { game, socket } = await createGame(A);
        try {
            const join = await joinGame(C, game.roomId);
            assert.equal(join.error?.code, 'BLOCKED_ACCESS_DENIED');
            join.socket.disconnect();
        } finally {
            quit(socket, game.roomId);
            await A.api(`/friends/blocks/${C.id}`, { method: 'DELETE' });
        }
    });

    it('[SEC-2.3] seul l’organisateur peut exclure un joueur ou lancer la partie', async () => {
        const { A, B } = users;
        const { game, socket: socketA } = await createGame(A);
        const join = await joinGame(B, game.roomId);
        assert.ok(join.game, `B refusé : ${JSON.stringify(join.error)}`);
        try {
            const organizer = join.game.players.find((p) => p.isOrganizer);
            join.socket.emit('kickPlayer', { roomId: game.roomId, targetPlayerId: organizer.playerId });
            const { payload } = await waitFor(join.socket, 'error', { timeout: 3000 });
            assert.equal(payload.code, 'NOT_ORGANIZER');

            const started = expectSilence(socketA, 'gameInaccessible', { window: 1000, filter: (p) => p?.roomId === game.roomId });
            join.socket.emit('startGame', game.roomId);
            assert.equal((await started).received, false, 'un joueur non organisateur a lancé la partie');
        } finally {
            quit(join.socket, game.roomId);
            quit(socketA, game.roomId);
        }
    });
});
