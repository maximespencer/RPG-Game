// Outils partagés des tests « live » : ils parlent au vrai serveur (REST + socket.io) et à Supabase,
// avec les comptes test_ réservés aux activités de test (plan de tests, section 4.2).
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { io } from 'socket.io-client';

const HERE = dirname(fileURLToPath(import.meta.url));

function loadEnvFile() {
    const file = join(HERE, '..', '.env');
    if (!existsSync(file)) return;
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
        if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
}
loadEnvFile();

// Par défaut, les valeurs publiques du client lourd (URL du projet Supabase et clé anonyme).
function heavyClientEnvironment() {
    const file = join(HERE, '..', '..', 'heavy_client', 'src', 'environments', 'environment.ts');
    if (!existsSync(file)) return {};
    const text = readFileSync(file, 'utf8');
    return { supabaseUrl: text.match(/supabaseUrl:\s*'([^']+)'/)?.[1], anonKey: text.match(/supabaseAnonKey:\s*'([^']+)'/)?.[1] };
}
const fallback = heavyClientEnvironment();

export const env = {
    apiUrl: (process.env.API_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
    supabaseUrl: (process.env.SUPABASE_URL || fallback.supabaseUrl || '').replace(/\/$/, ''),
    anonKey: validAnonKey(process.env.SUPABASE_ANON_KEY) || fallback.anonKey || '',
};

// Une clé anon Supabase est un JWT (eyJ…) ou une clé publiable (sb_publishable_…). Toute autre valeur
// (ex. texte collé par erreur) est ignorée au profit de celle du client lourd.
function validAnonKey(value) {
    const key = value?.trim();
    if (!key) return '';
    if (/^(eyJ|sb_publishable_)/.test(key)) return key;
    console.warn('SUPABASE_ANON_KEY de test-plan/.env ignorée : ce n’est pas une clé Supabase. Clé du client lourd utilisée.');
    return '';
}

const ACCOUNT_KEYS = ['A', 'B', 'C'];
export const accounts = Object.fromEntries(
    ACCOUNT_KEYS.map((key) => [key, { email: process.env[`TEST_${key}_EMAIL`], password: process.env[`TEST_${key}_PASSWORD`] }]),
);

// Raison pour laquelle les tests live ne peuvent pas s'exécuter, ou null s'ils le peuvent.
export function missingConfig(needed = ACCOUNT_KEYS) {
    if (!env.supabaseUrl || !env.anonKey) return 'SUPABASE_URL / SUPABASE_ANON_KEY manquants (test-plan/.env)';
    const missing = needed.filter((key) => !accounts[key]?.email || !accounts[key]?.password);
    return missing.length ? `comptes de test manquants : ${missing.map((k) => `TEST_${k}_*`).join(', ')}` : null;
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const uniqueSuffix = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ---------- Supabase (auth + PostgREST), comme le font les clients ----------

function supabaseHeaders(token) {
    return { apikey: env.anonKey, Authorization: `Bearer ${token ?? env.anonKey}`, 'Content-Type': 'application/json' };
}

// Accepte un courriel ou un pseudonyme, comme SupabaseService.signInWithPassword (rpc resolve_login_email).
export async function supabaseSignIn(identifier, password) {
    let email = identifier;
    if (!identifier.includes('@')) {
        const resolved = await rpc(null, 'resolve_login_email', { p_identifier: identifier });
        if (typeof resolved.body === 'string' && resolved.body) email = resolved.body;
    }
    const response = await fetch(`${env.supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: supabaseHeaders(),
        body: JSON.stringify({ email, password }),
    });
    const body = await response.json().catch(() => ({}));
    return { status: response.status, body };
}

export async function rpc(token, name, args = {}) {
    const response = await fetch(`${env.supabaseUrl}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: supabaseHeaders(token),
        body: JSON.stringify(args),
    });
    const text = await response.text();
    let body;
    try {
        body = text ? JSON.parse(text) : null;
    } catch {
        body = text;
    }
    return { status: response.status, ok: response.ok, body };
}

// Requête PostgREST brute avec le jeton d'un utilisateur : ce qu'un client modifié pourrait tenter.
export async function rest(token, path, { method = 'GET', body, prefer } = {}) {
    const headers = supabaseHeaders(token);
    if (prefer) headers.Prefer = prefer;
    const response = await fetch(`${env.supabaseUrl}/rest/v1/${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let parsed;
    try {
        parsed = text ? JSON.parse(text) : null;
    } catch {
        parsed = text;
    }
    return { status: response.status, ok: response.ok, body: parsed };
}

// ---------- Sessions ----------

const HEARTBEAT_MS = 3000; // le bail de session expire après 8 s (migration 0003)

export class TestUser {
    constructor(key) {
        this.key = key;
        this.email = accounts[key].email;
        this.password = accounts[key].password;
        this.sockets = [];
    }

    // Connexion complète comme un client : mot de passe, puis réservation de la session unique.
    async login() {
        const { status, body } = await supabaseSignIn(this.email, this.password);
        if (status !== 200) throw new Error(`Connexion de TEST_${this.key} refusée (${status}) : ${JSON.stringify(body)}`);
        this.token = body.access_token;
        this.id = body.user.id;
        this.email = body.user.email ?? this.email; // TEST_*_EMAIL peut être un pseudonyme
        const claim = await rpc(this.token, 'claim_session');
        if (!claim.ok) {
            throw new Error(
                `claim_session refusé pour TEST_${this.key} (${JSON.stringify(claim.body)}). ` +
                    'Le compte est-il ouvert dans un client ? Fermez-le ou attendez 10 s.',
            );
        }
        this.heartbeat = setInterval(() => rpc(this.token, 'touch_session').catch(() => undefined), HEARTBEAT_MS);
        const profile = await rest(this.token, `profiles?id=eq.${this.id}&select=username`);
        this.username = profile.body?.[0]?.username;
        return this;
    }

    async logout() {
        for (const socket of this.sockets) socket.disconnect();
        this.sockets = [];
        clearInterval(this.heartbeat);
        if (this.token) await rpc(this.token, 'release_session').catch(() => undefined);
        this.token = undefined;
    }

    // Nouvelle session : sert à vérifier qu'une donnée survit à une déconnexion/reconnexion (4.2.4).
    async relogin() {
        await this.logout();
        return this.login();
    }

    api(path, options) {
        return api(path, { ...options, token: this.token });
    }

    // Socket identifiée comme le font les deux clients après la connexion (JoinGeneralChannel).
    async connect() {
        const socket = await connectSocket();
        this.sockets.push(socket);
        const answer = firstOf(socket, { generalChannelJoined: () => 'ok', generalChannelJoinRejected: () => 'rejected' });
        socket.emit('joinGeneralChannel', { accessToken: this.token });
        const result = await answer;
        if (result !== 'ok') throw new Error(`Socket de TEST_${this.key} refusée par le serveur`);
        return socket;
    }
}

export async function loginAll(keys) {
    const users = {};
    for (const key of keys) users[key] = await new TestUser(key).login();
    return users;
}

export async function logoutAll(users) {
    await Promise.all(Object.values(users ?? {}).map((user) => user.logout()));
}

// ---------- Serveur PolyRPG ----------

export async function api(path, { method = 'GET', body, token, headers = {} } = {}) {
    const started = performance.now();
    const response = await fetch(`${env.apiUrl}/api${path}`, {
        method,
        headers: {
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const elapsed = performance.now() - started;
    const text = await response.text();
    let parsed;
    try {
        parsed = text ? JSON.parse(text) : null;
    } catch {
        parsed = text;
    }
    return { status: response.status, body: parsed, elapsed };
}

export function connectSocket() {
    return new Promise((resolve, reject) => {
        const socket = io(env.apiUrl, { transports: ['websocket'], forceNew: true, reconnection: false });
        const timer = setTimeout(() => reject(new Error(`Socket : aucune connexion à ${env.apiUrl}`)), 5000);
        socket.once('connect', () => {
            clearTimeout(timer);
            resolve(socket);
        });
        socket.once('connect_error', (error) => {
            clearTimeout(timer);
            reject(error);
        });
    });
}

// Attend un événement (optionnellement filtré). Rejette après le délai.
export function waitFor(socket, event, { timeout = 3000, filter = () => true } = {}) {
    return new Promise((resolve, reject) => {
        const started = performance.now();
        const handler = (...args) => {
            if (!filter(...args)) return;
            clearTimeout(timer);
            socket.off(event, handler);
            resolve({ payload: args[0], elapsed: performance.now() - started });
        };
        const timer = setTimeout(() => {
            socket.off(event, handler);
            reject(new Error(`« ${event} » non reçu en ${timeout} ms`));
        }, timeout);
        socket.on(event, handler);
    });
}

// Attend le premier de plusieurs événements : { event: (payload) => résultat | undefined }.
// Un résultat undefined ignore l'événement. Rejette après le délai ; nettoie toujours ses écouteurs.
export function firstOf(socket, handlers, { timeout = 5000 } = {}) {
    return new Promise((resolve, reject) => {
        const listeners = [];
        const cleanup = () => {
            clearTimeout(timer);
            for (const [event, listener] of listeners) socket.off(event, listener);
        };
        for (const [event, map] of Object.entries(handlers)) {
            const listener = (payload) => {
                const result = map(payload);
                if (result === undefined) return;
                cleanup();
                resolve(result);
            };
            listeners.push([event, listener]);
            socket.on(event, listener);
        }
        const timer = setTimeout(() => {
            cleanup();
            reject(new Error(`aucun de ${Object.keys(handlers).join(', ')} reçu en ${timeout} ms`));
        }, timeout);
    });
}

// Vérifie qu'un événement N'ARRIVE PAS pendant la fenêtre donnée.
export async function expectSilence(socket, event, { window = 1500, filter = () => true } = {}) {
    try {
        const { payload } = await waitFor(socket, event, { timeout: window, filter });
        return { received: true, payload };
    } catch {
        return { received: false };
    }
}

// Interroge jusqu'à ce que la condition soit vraie ; retourne le délai écoulé, ou rejette.
export async function pollUntil(check, { timeout = 2000, interval = 50 } = {}) {
    const started = performance.now();
    while (performance.now() - started <= timeout) {
        if (await check()) return performance.now() - started;
        await sleep(interval);
    }
    throw new Error(`condition non atteinte en ${timeout} ms`);
}

export function stats(samples) {
    const sorted = [...samples].sort((a, b) => a - b);
    const mean = sorted.reduce((sum, value) => sum + value, 0) / (sorted.length || 1);
    const pct = (p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] ?? NaN;
    return { n: sorted.length, mean, p50: pct(50), p95: pct(95), max: sorted.at(-1) ?? NaN };
}

export const fmt = (ms) => `${ms.toFixed(0)} ms`;

// Rapporte une mesure dans la sortie du test (reprise dans le rapport du lanceur).
export function report(t, label, value) {
    t.diagnostic(`MESURE ${label} : ${value}`);
}

// ---------- Parties ----------

// Un joueur valide pour CreateGame/JoinGame : le serveur remplace le nom et l'avatar de compte.
export function makePlayer(avatarIndex = 1) {
    return {
        character: {
            characterName: null,
            avatarSelected: { avatar: `assets/images/avatar${avatarIndex}.webp`, isTaken: false },
            bonusPlus2: 'life',
            diceBonus: 'attack',
        },
        isOrganizer: false,
        isActive: true,
        socketId: '',
        playerId: `test_${uniqueSuffix()}`,
        nWins: 0,
        nLifePoints: 0,
    };
}

export async function firstPublicMap(user) {
    const { status, body } = await user.api('/maps/playable');
    if (status !== 200) throw new Error(`GET /maps/playable : ${status}`);
    const map = body.find((candidate) => candidate.state === 'public');
    if (!map) throw new Error('Aucun jeu public disponible : créez-en un avant de lancer ce test');
    return map;
}

export async function balanceOf(user) {
    const { status, body } = await user.api('/wallet');
    if (status !== 200) throw new Error(`GET /wallet : ${status}`);
    return body.balance;
}

// Crée une partie et retourne { game, socket } ou { error } (événement « error » de la salle d'attente).
export async function createGame(user, { access = 'public', entryFee = 0, socket } = {}) {
    const map = await firstPublicMap(user);
    const sock = socket ?? (await user.connect());
    const outcome = firstOf(sock, { newGameCreated: (game) => ({ game }), error: (error) => ({ error }) });
    sock.emit('createGame', { selectedMap: map, player: makePlayer(1), access, entryFee });
    return { ...(await outcome), socket: sock, map };
}

export async function joinGame(user, roomId, { socket, avatarIndex = 2 } = {}) {
    const sock = socket ?? (await user.connect());
    const started = performance.now();
    const outcome = firstOf(sock, {
        joinedGame: (game) => ({ game }),
        error: (error) => ({ error }),
        gameInaccessible: (payload) => ({ error: { code: 'GAME_LOCKED', payload } }),
    });
    sock.emit('joinGame', { roomId, player: makePlayer(avatarIndex) });
    return { ...(await outcome), socket: sock, elapsed: performance.now() - started };
}

// Déclare les tests d'un fichier : chacun est marqué « ignoré » (avec la raison) quand la configuration
// manque, ce qui permet au lanceur de signaler l'ID comme « Bloqué » plutôt que réussi.
export function liveTests(skip) {
    return (name, fn) => test(name, { skip: skip || false }, fn);
}
