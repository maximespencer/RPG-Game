#!/usr/bin/env node
// Lanceur des cas de test du plan. Exemples (depuis test-plan/) :
//
//   node run.mjs F-1 SEC-1            des IDs précis
//   node run.mjs --date 2026-11-21    les IDs prévus ce jour-là
//   node run.mjs --type SEC           tous les SEC-x (aussi F, UI, DI, P, C, ER, Q)
//   node run.mjs all                  tout
//   node run.mjs --list               le catalogue et les dates
//   node run.mjs --check              vérifie que chaque fichier référencé existe
//
// Options : --only server,heavy,electron,light,live,script,coverage   --dry (affiche les commandes)
//
// Chaque exécution écrit results/resultats-<date>.md : le tableau du document « Résultats de tests
// logiciels » (ID, nom, date, statut, action) et les mesures relevées par les tests de performance.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUITES } from './suites.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const DIRS = {
    server: { cwd: join(ROOT, 'server'), base: 'app/' },
    heavy: { cwd: join(ROOT, 'heavy_client'), base: 'src/app/' },
    electron: { cwd: join(ROOT, 'heavy_client'), base: 'electron/' },
    light: { cwd: join(ROOT, 'light_client'), base: 'test/' },
};
const PARTS = ['server', 'heavy', 'electron', 'light', 'live', 'script', 'coverage'];
const COVERAGE_TARGETS = { server: 80, heavy: 50, light: 50 }; // SRS 4.4.3, 4.4.4
const TODAY = new Date().toLocaleDateString('sv-SE');

// ---------- arguments ----------
const argv = process.argv.slice(2);
const flag = (name) => {
    const i = argv.indexOf(`--${name}`);
    return i === -1 ? undefined : argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true;
};
const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--') && ['date', 'type', 'only'].includes(argv[i - 1].slice(2))));
const only = typeof flag('only') === 'string' ? flag('only').split(',') : PARTS;
const dry = !!flag('dry');

if (flag('list')) {
    for (const [id, suite] of Object.entries(SUITES)) {
        const parts = PARTS.filter((p) => suite[p]).concat(suite.manual ? [`manuel (${suite.manual})`] : []);
        console.log(`${suite.date}  ${id.padEnd(9)} ${parts.join(', ').padEnd(40)} ${suite.name}`);
    }
    process.exit(0);
}

if (flag('check')) process.exit(check());

let ids = [];
if (typeof flag('date') === 'string') ids.push(...Object.keys(SUITES).filter((id) => SUITES[id].date === flag('date')));
if (typeof flag('type') === 'string') ids.push(...Object.keys(SUITES).filter((id) => id.startsWith(`${flag('type')}-`)));
for (const arg of positional) {
    if (arg === 'all') ids.push(...Object.keys(SUITES));
    else if (SUITES[arg]) ids.push(arg);
    else {
        console.error(`ID inconnu : ${arg} (node run.mjs --list)`);
        process.exit(2);
    }
}
ids = [...new Set(ids)];
if (!ids.length) {
    console.error('Rien à exécuter. Exemples : node run.mjs F-1 | --date 2026-11-21 | --type SEC | all | --list');
    process.exit(2);
}

// ---------- exécution ----------
const RESULTS_DIR = join(HERE, 'results');
const LOG_DIR = join(RESULTS_DIR, 'logs', TODAY);
mkdirSync(LOG_DIR, { recursive: true });
const memo = new Map();

function exec(command, cwd, logName) {
    if (dry) {
        console.log(`  [dry] (${cwd}) ${command}`);
        return Promise.resolve({ code: 0, output: '' });
    }
    console.log(`  $ ${command}`);
    const logFile = join(LOG_DIR, `${logName}.log`);
    writeFileSync(logFile, `# ${new Date().toISOString()}\n# (${cwd}) ${command}\n\n`);
    return new Promise((resolve) => {
        const child = spawn(command, { cwd, shell: true, env: { ...process.env, FORCE_COLOR: '0' } });
        let output = '';
        const onData = (chunk) => {
            const text = chunk.toString();
            output += text;
            process.stdout.write(text);
            appendFileSync(logFile, text);
        };
        child.stdout.on('data', onData);
        child.stderr.on('data', onData);
        child.on('close', (code) => resolve({ code: code ?? 1, output, logFile }));
    });
}

function tagOf(id) {
    return `[${id}]`;
}

function liveFiles(id) {
    return readdirSync(join(HERE, 'live'))
        .filter((f) => f.endsWith('.test.mjs') && readFileSync(join(HERE, 'live', f), 'utf8').includes(tagOf(id)))
        .map((f) => `live/${f}`);
}

async function runPart(id, part, suite) {
    const safeId = id.replace(/\./g, '_');
    switch (part) {
        case 'server': {
            const files = suite.server.map((f) => DIRS.server.base + f);
            return memoized(`server:${files}`, async () => verdict(await exec(`npx jest --runTestsByPath ${files.join(' ')}`, DIRS.server.cwd, `${safeId}-server`)));
        }
        case 'heavy': {
            const includes = suite.heavy.map((f) => `--include=${DIRS.heavy.base}${f}`).join(' ');
            return memoized(`heavy:${includes}`, async () =>
                verdict(await exec(`npx ng test --watch=false --browsers=ChromeHeadless ${includes}`, DIRS.heavy.cwd, `${safeId}-heavy`)),
            );
        }
        case 'electron': {
            const files = suite.electron.map((f) => DIRS.electron.base + f);
            return memoized(`electron:${files}`, async () => verdict(await exec(`node --test ${files.join(' ')}`, DIRS.electron.cwd, `${safeId}-electron`)));
        }
        case 'light': {
            const files = suite.light.map((f) => DIRS.light.base + f);
            return memoized(`light:${files}`, async () => verdict(await exec(`flutter test ${files.join(' ')}`, DIRS.light.cwd, `${safeId}-light`)));
        }
        case 'live': {
            const files = liveFiles(id);
            if (!files.length) return { status: 'blocked', note: `aucun test live étiqueté ${tagOf(id)}` };
            const pattern = tagOf(id).replace(/[[\]]/g, '\\$&');
            const result = await exec(`node --test --test-isolation=none --test-reporter=spec --test-name-pattern="${pattern}" ${files.join(' ')}`, HERE, `${safeId}-live`);
            return liveVerdict(result);
        }
        case 'script':
            return memoized(`script:${suite.script}`, async () => {
                const result = await exec(suite.script, HERE, `${safeId}-script`);
                return { ...verdict(result), measures: result.output.split(/\r?\n/).filter((l) => /écart|Fenêtre|du \d{4}-/.test(l)).map((l) => l.trim()) };
            });
        case 'coverage':
            return coverage(safeId);
        default:
            return null;
    }
}

async function memoized(key, run) {
    if (!memo.has(key)) memo.set(key, run());
    return memo.get(key);
}

function verdict({ code, logFile }) {
    return code === 0 ? { status: 'pass', logFile } : { status: 'fail', logFile };
}

function liveVerdict({ code, output, logFile }) {
    const count = (label) => Number(output.match(new RegExp(`ℹ ${label} (\\d+)`))?.[1] ?? 0);
    const measures = [...output.matchAll(/MESURE (.+)/g)].map((m) => m[1].trim());
    if (dry) return { status: 'pass' };
    if (code !== 0 || count('fail') > 0) return { status: 'fail', logFile, measures };
    if (count('pass') === 0 && count('skipped') > 0) return { status: 'blocked', logFile, note: 'tests live ignorés : configurer test-plan/.env' };
    return { status: 'pass', logFile, measures, note: count('skipped') ? `${count('skipped')} test(s) ignoré(s), voir le journal` : undefined };
}

async function coverage(safeId) {
    const results = {};
    await exec('npx jest --coverage --coverageReporters=json-summary --coverageReporters=text-summary', DIRS.server.cwd, `${safeId}-coverage-server`);
    const file = join(DIRS.server.cwd, 'coverage', 'coverage-summary.json');
    results.server = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).total.lines.pct : NaN;
    const heavy = await exec('npx ng test --watch=false --browsers=ChromeHeadless --code-coverage', DIRS.heavy.cwd, `${safeId}-coverage-heavy`);
    // Ligne « All files | % Stmts | % Branch | % Funcs | % Lines » du rapporteur texte de karma-coverage.
    const allFiles = heavy.output.split(/\r?\n/).find((l) => /^\s*All files\s*\|/.test(l));
    results.heavy = allFiles ? Number(allFiles.split('|')[4]) : NaN;
    await exec('flutter test --coverage', DIRS.light.cwd, `${safeId}-coverage-light`);
    const lcov = join(DIRS.light.cwd, 'coverage', 'lcov.info');
    if (existsSync(lcov)) {
        const text = readFileSync(lcov, 'utf8');
        const sum = (key) => [...text.matchAll(new RegExp(`^${key}:(\\d+)`, 'gm'))].reduce((s, m) => s + Number(m[1]), 0);
        results.light = (100 * sum('LH')) / (sum('LF') || 1);
    } else results.light = NaN;

    const measures = Object.entries(results).map(([k, pct]) => `couverture ${k} : ${Number.isNaN(pct) ? 'non mesurée' : `${pct.toFixed(1)} %`} (cible ${COVERAGE_TARGETS[k]} %)`);
    const ok = Object.entries(results).every(([k, pct]) => pct >= COVERAGE_TARGETS[k]);
    return { status: dry ? 'pass' : ok ? 'pass' : 'fail', measures };
}

function summarize(suite, results) {
    const statuses = results.map((r) => r.status);
    const manual = suite.manual ? `remplir manual/${suite.manual}` : null;
    if (statuses.includes('fail')) return { statut: 'Échoué', action: 'Anomalie à ouvrir dans GitLab (voir le journal)' };
    if (statuses.includes('blocked')) return { statut: 'Bloqué', action: results.find((r) => r.status === 'blocked').note };
    if (!statuses.length) return { statut: 'Manuel', action: manual ?? '—' };
    if (manual) return { statut: 'Réussi (auto)', action: `Partie manuelle : ${manual}` };
    return { statut: 'Réussi', action: 'Aucune' };
}

const rows = [];
for (const id of ids) {
    const suite = SUITES[id];
    console.log(`\n=== ${id} — ${suite.name} ===`);
    const results = [];
    for (const part of PARTS) {
        if (!suite[part] || !only.includes(part)) continue;
        console.log(`-- ${part}`);
        results.push({ part, ...(await runPart(id, part, suite)) });
    }
    if (suite.manual) console.log(`-- manuel : test-plan/manual/${suite.manual}`);
    const { statut, action } = summarize(suite, results);
    console.log(`>>> ${id} : ${statut}${results.length ? ` (${results.map((r) => `${r.part} ${r.status}`).join(', ')})` : ''}`);
    rows.push({ id, suite, statut, action, results });
}

// ---------- rapport ----------
if (!dry) {
    const file = join(RESULTS_DIR, `resultats-${TODAY}.md`);
    const existing = existsSync(file) ? readFileSync(file, 'utf8') : `# Résultats du ${TODAY}\n\n| ID | Nom | Date d'exécution | Statut | Action |\n|---|---|---|---|---|\n`;
    const header = existing.split('\n## Détails')[0].trimEnd();
    const details = existing.includes('\n## Détails') ? existing.slice(existing.indexOf('\n## Détails')) : '\n## Détails\n';
    const tableRows = header.split('\n');
    for (const row of rows) {
        const line = `| ${row.id} | ${row.suite.name} | ${TODAY} | ${row.statut} | ${row.action} |`;
        const at = tableRows.findIndex((l) => l.startsWith(`| ${row.id} |`));
        if (at === -1) tableRows.push(line);
        else tableRows[at] = line;
    }
    let newDetails = details;
    for (const row of rows) {
        const lines = [`\n### ${row.id} (${new Date().toLocaleTimeString('fr-CA')})`];
        for (const r of row.results) {
            lines.push(`- ${r.part} : ${r.status}${r.note ? ` (${r.note})` : ''}${r.logFile ? ` — journal : ${r.logFile.replace(HERE, 'test-plan')}` : ''}`);
            for (const m of r.measures ?? []) lines.push(`  - ${m}`);
        }
        if (row.suite.manual) lines.push(`- manuel : test-plan/manual/${row.suite.manual}`);
        newDetails += lines.join('\n') + '\n';
    }
    writeFileSync(file, `${tableRows.join('\n')}\n${newDetails}`);
    console.log(`\nRésumé :`);
    for (const row of rows) console.log(`  ${row.id.padEnd(9)} ${row.statut.padEnd(14)} ${row.action}`);
    console.log(`\nTableau prêt à copier : ${file}`);
}
process.exit(rows.some((r) => r.statut === 'Échoué') ? 1 : 0);

// ---------- vérification du catalogue ----------
function check() {
    let missing = 0;
    for (const [id, suite] of Object.entries(SUITES)) {
        for (const part of ['server', 'heavy', 'electron', 'light']) {
            for (const f of suite[part] ?? []) {
                if (!existsSync(join(DIRS[part].cwd, DIRS[part].base, f))) {
                    console.log(`${id} : ${part} introuvable : ${DIRS[part].base}${f}`);
                    missing++;
                }
            }
        }
        if (suite.live && !liveFiles(id).length) {
            console.log(`${id} : aucun test live étiqueté ${tagOf(id)}`);
            missing++;
        }
        if (suite.manual && !existsSync(join(HERE, 'manual', suite.manual.split('#')[0]))) {
            console.log(`${id} : grille manuelle introuvable : manual/${suite.manual}`);
            missing++;
        }
    }
    console.log(missing ? `\n${missing} référence(s) manquante(s)` : `Catalogue complet : ${Object.keys(SUITES).length} cas de test, toutes les références existent.`);
    return missing ? 1 : 0;
}
