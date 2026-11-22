// Q-ER-4.2 / Q-DI-4.2 : données de compte avant et après une panne (SRS 4.2.4).
//
//   node recovery/snapshot.mjs save      avant de provoquer la panne
//   node recovery/snapshot.mjs compare   après le redémarrage du serveur
//
// Capture, pour chaque compte de test, le solde, les articles, les amis, les demandes, les blocages,
// le thème, la langue, la progression du tutoriel et les statistiques, puis compare champ par champ.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loginAll, logoutAll, missingConfig, rest } from '../live/lib.mjs';

const FILE = join(dirname(fileURLToPath(import.meta.url)), 'snapshot.json');
const mode = process.argv[2];
if (!['save', 'compare'].includes(mode)) {
    console.error('Usage : node recovery/snapshot.mjs save|compare');
    process.exit(2);
}
const problem = missingConfig(['A', 'B', 'C']);
if (problem) {
    console.error(problem);
    process.exit(2);
}

const sortIds = (list) => list.map((x) => x.id ?? x.profile?.id ?? x).sort();

async function capture(user) {
    const wallet = (await user.api('/wallet')).body;
    const friends = (await user.api('/friends')).body;
    const blocks = (await user.api('/friends/blocks')).body;
    const stats = (await user.api('/user-statistics')).body;
    const profile = (await rest(user.token, `profiles?id=eq.${user.id}&select=username,avatar,theme,language,tutorial_step,tutorial_completed,name_color`)).body[0];
    return {
        balance: wallet.balance,
        ownedItemIds: [...wallet.ownedItemIds].sort(),
        friends: sortIds(friends.friends),
        incomingRequests: sortIds(friends.incomingRequests),
        outgoingRequests: sortIds(friends.outgoingRequests),
        blocked: JSON.stringify(blocks).match(/[0-9a-f-]{36}/g)?.sort() ?? [],
        statistics: stats,
        profile,
    };
}

const users = await loginAll(['A', 'B', 'C']);
let exitCode = 0;
try {
    const now = {};
    for (const [key, user] of Object.entries(users)) now[key] = await capture(user);

    if (mode === 'save') {
        writeFileSync(FILE, JSON.stringify({ takenAt: new Date().toISOString(), accounts: now }, null, 2));
        console.log(`Capture enregistrée (${FILE}). Provoquez la panne, redémarrez, puis lancez « compare ».`);
    } else {
        if (!existsSync(FILE)) throw new Error('Aucune capture : lancez d’abord « save »');
        const saved = JSON.parse(readFileSync(FILE, 'utf8'));
        console.log(`Comparaison avec la capture du ${saved.takenAt}`);
        for (const key of Object.keys(now)) {
            for (const field of Object.keys(now[key])) {
                const same = JSON.stringify(saved.accounts[key][field]) === JSON.stringify(now[key][field]);
                if (!same) exitCode = 1;
                console.log(`  ${same ? 'OK     ' : 'DIFFÈRE'} TEST_${key}.${field}${same ? '' : ` : ${JSON.stringify(saved.accounts[key][field])} → ${JSON.stringify(now[key][field])}`}`);
            }
        }
        console.log(exitCode ? '\nDes données ont changé : vérifiez qu’aucun test ne tournait pendant la panne.' : '\nToutes les données de compte sont conservées (4.2.4).');
    }
} catch (error) {
    console.error(error.message);
    exitCode = 1;
} finally {
    await logoutAll(users);
}
process.exit(exitCode);
