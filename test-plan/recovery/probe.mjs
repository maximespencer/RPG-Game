// Q-ER-4.2 : sonde de disponibilité (SRS 4.2.1 disponibilité ≥ 99 %, 4.2.7 MTTR < 30 min, 4.2.6 MTBF).
//
//   node recovery/probe.mjs [--interval 1] [--duration 0]
//
// Interroge le serveur toutes les --interval secondes et note chaque panne (début, fin, durée).
// Ctrl+C (ou la fin de --duration secondes, 0 = illimité) affiche le bilan : disponibilité,
// nombre de pannes, MTTR, MTBF. Le journal est aussi écrit dans recovery/probe-<date>.log.
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../live/lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => a.trim().split(/\s+/)));
const INTERVAL_MS = Number(args.interval ?? 1) * 1000;
const DURATION_MS = Number(args.duration ?? 0) * 1000;
const HERE = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(HERE, 'logs'), { recursive: true });
const LOG = join(HERE, 'logs', `probe-${new Date().toISOString().replace(/[:.]/g, '-')}.log`);

const log = (line) => {
    const stamped = `${new Date().toISOString()}  ${line}`;
    console.log(stamped);
    appendFileSync(LOG, `${stamped}\n`);
};

// Le serveur est « en service » s'il répond à une requête HTTP (même 401 : Nest route la requête).
async function isUp() {
    try {
        const response = await fetch(`${env.apiUrl}/api/wallet`, { signal: AbortSignal.timeout(Math.max(INTERVAL_MS, 2000)) });
        return response.status < 500;
    } catch {
        return false;
    }
}

const started = Date.now();
const outages = [];
let current = null;
let checks = 0;
let upChecks = 0;

function summary() {
    const end = Date.now();
    if (current) outages.push({ ...current, end, ongoing: true });
    const observed = end - started;
    const down = outages.reduce((sum, o) => sum + (o.end - o.start), 0);
    const repaired = outages.filter((o) => !o.ongoing);
    const mttr = repaired.length ? repaired.reduce((sum, o) => sum + (o.end - o.start), 0) / repaired.length : 0;
    const mtbf = outages.length ? (observed - down) / outages.length : observed - down;
    const minutes = (ms) => `${(ms / 60000).toFixed(2)} min`;
    log('--- Bilan ---');
    log(`Période observée : ${minutes(observed)} (${checks} vérifications)`);
    log(`Disponibilité : ${((1 - down / observed) * 100).toFixed(3)} % (exigence 4.2.1 : ≥ 99 %)`);
    log(`Pannes : ${outages.length}${current ? ' (dont une en cours)' : ''}`);
    outages.forEach((o, i) => log(`  #${i + 1} ${new Date(o.start).toISOString()} → ${new Date(o.end).toISOString()} (${minutes(o.end - o.start)})`));
    log(`MTTR : ${minutes(mttr)} (exigence 4.2.7 : < 30 min)`);
    log(`MTBF sur la période : ${(mtbf / 3600000).toFixed(2)} h (exigence 4.2.6 : ≥ 168 h sur la période d'évaluation)`);
    log(`Journal : ${LOG}`);
}

process.on('SIGINT', () => {
    summary();
    process.exit(0);
});

log(`Sonde démarrée sur ${env.apiUrl} (toutes les ${INTERVAL_MS / 1000} s). Ctrl+C pour le bilan.`);
while (!DURATION_MS || Date.now() - started < DURATION_MS) {
    const up = await isUp();
    checks++;
    if (up) upChecks++;
    if (!up && !current) {
        current = { start: Date.now() };
        log('PANNE : le serveur ne répond plus');
    } else if (up && current) {
        outages.push({ ...current, end: Date.now() });
        log(`RÉTABLI après ${((Date.now() - current.start) / 1000).toFixed(1)} s`);
        current = null;
    }
    await new Promise((resolve) => setTimeout(resolve, INTERVAL_MS));
}
summary();
