// Q-C-4.2, Q-C-4.3 : test de charge (SRS 4.2.2, 4.3.4 à 4.3.7).
//
//   node load/load.mjs [--duration 60] [--rate 5]
//
// 1. Référence : temps de réponse REST et latence du clavardage sans charge.
// 2. Charge : 3 parties lancées (chaque compte de test organise une partie avec un joueur virtuel),
//    2 sessions de clavardage actives, dont un canal inondé à --rate messages/s (4.3.7).
// 3. Mêmes mesures sous charge, comparées à la référence : la dégradation doit rester ≤ 10 %.
// La RAM et le CPU du serveur (4.3.5, 4.3.6) se lisent dans CloudWatch sur la fenêtre affichée à la fin.
import { setTimeout as delay } from 'node:timers/promises';
import { createGame, firstOf, fmt, loginAll, logoutAll, missingConfig, stats, uniqueSuffix, waitFor } from '../live/lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => a.trim().split(/\s+/)));
const DURATION_S = Number(args.duration ?? 60);
const RATE = Number(args.rate ?? 5);
const SAMPLES = 30;
const MAX_DEGRADATION = 0.1;

const problem = missingConfig(['A', 'B', 'C']);
if (problem) {
    console.error(`Test de charge impossible : ${problem}`);
    process.exit(2);
}

async function measure(users, sockets) {
    const rest = [];
    const chat = [];
    const { A, B } = users;
    const calls = [() => A.api('/wallet'), () => A.api('/friends'), () => A.api('/maps/playable'), () => B.api(`/friends/search?q=${encodeURIComponent(A.username)}`)];
    for (let i = 0; i < SAMPLES; i++) {
        const { elapsed } = await calls[i % calls.length]();
        rest.push(elapsed);
        const content = `test_charge_${uniqueSuffix()}`;
        const received = waitFor(sockets.listener, 'receiveMessage', { timeout: 5000, filter: (d) => d?.message?.content === content });
        const started = performance.now();
        sockets.talker.emit('sendMessage', { roomId: 'general', message: { sender: 'A', content, time: '' } });
        await received;
        chat.push(performance.now() - started);
    }
    return { rest, chat };
}

async function startGameWithBot(user) {
    const { game, error, socket } = await createGame(user);
    if (!game) throw new Error(`Création de partie refusée pour TEST_${user.key} : ${JSON.stringify(error)}`);
    const botJoined = waitFor(socket, 'playersUpdated', { timeout: 5000, filter: (players) => players?.length >= 2 });
    socket.emit('joinBot', { roomId: game.roomId, profile: 'aggressive' });
    await botJoined;
    const started = firstOf(socket, { gameInaccessible: (p) => (p?.roomId === game.roomId ? true : undefined) }, { timeout: 5000 });
    socket.emit('startGame', game.roomId);
    await started;
    return { socket, roomId: game.roomId };
}

function row(label, base, loaded) {
    const ratio = loaded.p50 / base.p50 - 1;
    const verdict = ratio <= MAX_DEGRADATION ? 'OK' : 'DÉPASSÉ';
    console.log(
        `  ${label.padEnd(22)} réf. médiane ${fmt(base.p50).padStart(7)}  charge médiane ${fmt(loaded.p50).padStart(7)}  ` +
            `(moy. ${fmt(base.mean)} → ${fmt(loaded.mean)})  écart ${(ratio * 100).toFixed(1)} %  ${verdict}`,
    );
    return ratio <= MAX_DEGRADATION;
}

const users = await loginAll(['A', 'B', 'C']);
const flooders = [];
const games = [];
let exitCode = 1;
try {
    const sockets = { talker: await users.A.connect(), listener: await users.B.connect() };

    console.log(`Référence (${SAMPLES} mesures REST + ${SAMPLES} messages)…`);
    const base = await measure(users, sockets);
    const baseline = { rest: stats(base.rest), chat: stats(base.chat) };

    const windowStart = new Date();
    console.log('Lancement de la charge : 3 parties avec joueur virtuel, 2 sessions de clavardage…');
    for (const key of ['A', 'B', 'C']) games.push(await startGameWithBot(users[key]));

    // Deuxième session de clavardage : canal utilisateur inondé à RATE messages/s par C (4.3.7).
    const floodSocket = await users.C.connect();
    const name = `test_charge_${uniqueSuffix()}`.slice(0, 40);
    const created = waitFor(floodSocket, 'userChatChannelChanged', { timeout: 5000, filter: (c) => c?.name === name });
    floodSocket.emit('createUserChatChannel', { name });
    const channelId = (await created).payload.id;
    let sent = 0;
    flooders.push(setInterval(() => {
        floodSocket.emit('sendMessage', { roomId: channelId, message: { sender: 'C', content: `test_flood_${sent++}`, time: '' } });
    }, 1000 / RATE));
    flooders.push(() => floodSocket.emit('deleteUserChatChannel', channelId));

    await delay(5000); // mise en régime
    console.log(`Mesures sous charge pendant ~${DURATION_S} s…`);
    const deadline = Date.now() + DURATION_S * 1000;
    const loadedRuns = [];
    do loadedRuns.push(await measure(users, sockets));
    while (Date.now() < deadline);
    const windowEnd = new Date();

    const loaded = { rest: stats(loadedRuns.flatMap((run) => run.rest)), chat: stats(loadedRuns.flatMap((run) => run.chat)) };

    console.log('\nRésultats (comparaison des médianes, seuil 10 %) :');
    const restOk = row('REST (4.2.2, 4.3.7)', baseline.rest, loaded.rest);
    const chatOk = row('Clavardage (4.3.4)', baseline.chat, loaded.chat);
    console.log(`  Messages envoyés dans le canal inondé : ${sent} (${(sent / ((windowEnd - windowStart) / 1000)).toFixed(1)}/s)`);
    console.log(`\nFenêtre à consulter dans CloudWatch (RAM < 50 %, CPU < 50 %, 4.3.5–4.3.6) :`);
    console.log(`  du ${windowStart.toISOString()} au ${windowEnd.toISOString()}`);
    exitCode = restOk && chatOk ? 0 : 1;
} catch (error) {
    console.error(`Échec du test de charge : ${error.message}`);
} finally {
    for (const flooder of flooders) typeof flooder === 'function' ? flooder() : clearInterval(flooder);
    for (const { socket } of games) socket.disconnect();
    await delay(500);
    await logoutAll(users);
}
process.exit(exitCode);
