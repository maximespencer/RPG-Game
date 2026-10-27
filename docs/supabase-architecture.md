# Architecture Supabase

Portée de ce document : comment Supabase est utilisé dans ce projet, pourquoi la séparation est faite ainsi, et les lacunes connues à la date de la dernière révision.

## Ce à quoi Supabase sert — et ne sert pas

Supabase gère **uniquement l'identité** : l'inscription, la connexion, l'application de la règle « déjà connecté ailleurs » via la session, et le profil du compte (pseudonyme, avatar, statut en ligne). Il possède exactement une table (`public.profiles`) en plus de la table intégrée `auth.users` de Supabase.

Tout le reste — cartes, parties, salles, combat, tours, déplacement, clavardage, statistiques — est dans **MongoDB**, accédé via le serveur NestJS (`server/app/app.module.ts`, `MongooseModule`). Supabase et la couche de données du jeu sont délibérément séparés ; il n'y a aucun référencement croisé entre eux au-delà de `profiles.id` qui correspond à un `auth.users.id` de Supabase.

## Le modèle à deux acteurs

```
                    ┌─────────────────────────┐
                    │   heavy_client (Angular) │
                    └───────────┬─────────────┘
                                │
              ┌─────────────────┴──────────────────┐
              │                                     │
   clé anon + JWT de l'utilisateur          HTTP + JWT de l'utilisateur
   (SupabaseService)                       (finalizeAccountDeletion)
              │                                     │
              ▼                                     ▼
   ┌────────────────────┐               ┌───────────────────────┐
   │  Supabase (Postgres  │               │   Serveur NestJS       │
   │  + Auth + PostgREST) │               │  (server/app/services/ │
   │                      │               │   auth/auth.service)   │
   │  RLS + RPC           │◄──────────────┤  clé service_role       │
   │  SECURITY DEFINER    │  API admin    │  (jamais dans le client)│
   └────────────────────┘               └───────────────────────┘
```

La connexion et la déconnexion vont **directement des clients lourd et léger vers
Supabase** avec la clé publique `anon` et le JWT de l'utilisateur. NestJS utilise
sa clé `service_role` pour supprimer définitivement un compte, vérifier le JWT
lors de la jointure au clavardage et remettre le compte hors ligne après la
déconnexion de son dernier socket enregistré.

Cette séparation est intentionnelle et correspond au modèle même de Supabase : la clé `anon` est un identifiant public, non secret, du projet, et non une information d'authentification à protéger. Ce qui applique réellement le contrôle d'accès, c'est la **Row Level Security (RLS)** dans Postgres, ainsi qu'une poignée de fonctions `SECURITY DEFINER` à portée restreinte pour les rares cas nécessitant une élévation contrôlée au-delà de la portée par ligne de RLS. `service_role` est la seule information d'authentification qui ne doit jamais atteindre le client, et c'est le cas — elle n'existe que dans `server/.env` (`SUPABASE_SERVICE_ROLE_KEY`) et dans `AuthService`.

## Côté client : `SupabaseService`

`heavy_client/src/app/services/supabase/supabase.service.ts` crée paresseusement un
`SupabaseClient` à partir de `environment.supabaseUrl` / `environment.supabaseAnonKey`.
Le léger utilise `light_client/lib/features/auth/auth_service.dart` avec le client
initialisé dans `main.dart`. Chaque environnement doit cibler le même projet
Supabase que le serveur.

| Méthode | Ce qu'elle fait | Communique avec |
|---|---|---|
| `signUpWithProfile(email, password, username, avatar)` | Crée la ligne `auth.users`, puis insère la ligne `profiles` correspondante ; annule l'utilisateur d'authentification si l'insertion du profil échoue (voir ci-dessous) | `auth.signUp` + insertion dans `profiles` |
| `signInWithPassword(identifier, password)` | Résout un pseudonyme en courriel si nécessaire, connecte l'utilisateur, puis réclame le créneau de session unique | RPC `resolve_login_email`, `auth.signInWithPassword`, RPC `claim_session` |
| `signOut()` | Libère le créneau de session, puis déconnecte l'utilisateur | RPC `release_session`, `auth.signOut` |
| `getProfile(userId)` / `updateProfile(userId, changes)` | Lit/met à jour le profil de l'appelant (pseudonyme, avatar) | Lecture/mise à jour de `profiles` |
| `checkUsernameAvailable` / `checkEmailAvailable` | Retour en direct sur la disponibilité pendant l'inscription | RPC (voir « Compromis sur l'énumération » ci-dessous) |
| `updatePassword(newPassword)` | Change le mot de passe de l'utilisateur connecté | `auth.updateUser` |
| `softDeleteOwnProfile()` | Anonymise le profil (`username = '[supprimé]'`, `is_deleted = true`) — ne touche **pas** à `auth.users` | RPC `soft_delete_own_profile` |
| `finalizeAccountDeletion(accessToken)` | Appelle le serveur NestJS pour supprimer définitivement la ligne `auth.users` | `DELETE {serverUrl}/api/auth/delete-account` |

## Couche base de données : `public.profiles`

Le SQL ci-dessous
décrit la structure actuelle de Supabase (migrations 0001 à 0004) :

```sql
create table public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    username text not null,
    avatar text not null,
    is_deleted boolean not null default false,
    created_at timestamptz not null default now()
);

-- Bail de session : au plus une session vivante par compte (0003).
create table public.active_sessions (
    user_id         uuid primary key references auth.users (id) on delete cascade,
    session_id      uuid not null,
    auth_session_id text,             -- claim session_id du JWT GoTrue
    claimed_at      timestamptz not null default now(),
    last_seen_at    timestamptz not null default now()
);

-- is_online n'est plus une colonne : champ calculé PostgREST (0004).
create function public.is_online(p public.profiles) returns boolean
    stable security definer
    as $$ select exists (select 1 from public.active_sessions s
                          where s.user_id = p.id
                            and s.last_seen_at >= now() - public.session_ttl()) $$;
```

`is_online` se lit comme une colonne (`from('profiles').select('id, username, avatar, is_online')`)
mais n'est jamais stockée : chaque lecture interroge le bail, qui expire seul après
`session_ttl()` (8 s) sans renouvellement. Un champ calculé n'est renvoyé que s'il est nommé
dans le `select` (jamais par `*`), et ne peut pas être écrit.

Politiques RLS documentées dans les migrations existantes (inchangées ici) :

- **Select** : tout utilisateur `authenticated` peut lire tous les profils (`using (true)`) — c'est voulu, puisque les joueurs doivent voir le pseudonyme, l'avatar et le statut en ligne des autres dans un contexte multijoueur.
- **Insert** : `to authenticated with check (auth.uid() = id)` — uniquement son propre profil. Le client envoie `id`, `username` et `avatar` ; envoyer `is_online` est refusé par PostgREST depuis 0004.
- **Update** : `to authenticated using (auth.uid() = id) with check (auth.uid() = id)` — un utilisateur ne peut mettre à jour que sa propre ligne. (Possède correctement à la fois `USING` et `WITH CHECK` — une paire souvent oubliée ; voir Lacunes connues pour la mise en garde au niveau des colonnes que cela ne couvre pas.)

### Pourquoi des RPC plutôt que des requêtes simples, pour certaines choses

Les fonctions Postgres `SECURITY DEFINER` couvrent les opérations suivantes :

- `check_username_available` / `check_email_available` — doivent vérifier l'existence (`profiles.username`, `auth.users.email`) sans jamais exposer les lignes sous-jacentes à `anon`/`authenticated`. `auth.users` en particulier n'est sélectionnable par aucun de ces deux rôles ; la fonction n'expose qu'un booléen.
- `resolve_login_email` — transforme un pseudonyme en courriel pour que la connexion accepte l'un ou l'autre, encore une fois sans exposer directement la jointure `profiles`↔`auth.users`.
- `claim_session` / `release_session` — réservent et libèrent le bail dans `active_sessions` (fermé aux clients). `claim_session` n'accorde le bail que s'il est libre ou expiré, en une seule instruction atomique ; `release_session` ne supprime que le bail de la session GoTrue appelante.
- `is_online(profiles)` — champ calculé : un booléen par profil, dérivé du bail.
- `soft_delete_own_profile` — anonymise la ligne en une seule étape atomique (réinitialisation du pseudonyme + indicateur `is_deleted`), indépendamment de la forme du paramètre `changes` fourni par le client que `updateProfile` accepte.

## Flux d'authentification

**Inscription :** `signUpWithProfile()` appelle `auth.signUp()`, qui crée `auth.users` et — **seulement si la confirmation par courriel est désactivée sur le projet** (Dashboard → Authentication → Providers → Email) — retourne immédiatement une session active. L'étape suivante insère dans `profiles`, ce qui nécessite cette session (`auth.uid() = id` dans la politique INSERT). Si l'insertion échoue après que l'utilisateur d'authentification a déjà été créé, `signUpWithProfile()` appelle désormais `rollbackOrphanedSignUp()`, qui réutilise `finalizeAccountDeletion()` (le même point de terminaison qu'utilise le flux de suppression de compte d'un utilisateur) avec le jeton d'accès qui vient d'être émis, supprimant la ligne `auth.users` orpheline avant de relancer l'erreur d'origine. Cela ne fonctionne que lorsqu'une session a réellement été retournée — avec la confirmation encore activée, il n'y a pas encore de jeton, et l'annulation ne fait rien (documenté dans le code comme une limitation connue).

**Connexion :** `resolve_login_email` → `auth.signInWithPassword` → `claim_session`
→ confirmation serveur `watchSession` → lecture du profil. La RPC accorde le bail
s'il est libre ou expiré. Sans confirmation du serveur, la connexion est refusée
et le bail libéré : c'est le serveur qui le renouvelle. Si la RPC répond
`ACCOUNT_ALREADY_ONLINE`, le client appelle seulement `auth.signOut` avec portée
`local`, sans appeler `release_session` ni révoquer les autres sessions.
Le lourd préserve une session locale dont le profil est en ligne. Si le profil
est hors ligne, il ferme seulement l'ancienne session locale avant de retenter
la connexion ; si le profil est indisponible, il conserve la session et signale
l'erreur. Le léger, sans persistance de session, refuse une nouvelle connexion
tant qu'une session locale est présente.
Angular ignore l'événement SDK `SIGNED_IN` prématuré : la page publie le profil
après réservation, confirmation serveur et lecture réussies. Une session Supabase
restaurée au démarrage passe par la même confirmation `watchSession` ; si elle
échoue, l'accueil public affiche pourquoi (session expirée, non confirmée, serveur
injoignable). Les lectures de profil devenues obsolètes après une déconnexion
sont ignorées.

**Déconnexion :** `release_session` supprime le bail de la session GoTrue
courante, et seulement celui-là : un client périmé ne peut pas libérer le bail
d'un autre appareil. Les clients ferment ensuite leur session Supabase avec portée
`local`, même si la libération échoue ; le bail expire alors seul. Une sortie sans
session locale ne fait rien. Les opérations de connexion/déconnexion simultanées
d'une même instance de service sont refusées.

**Socket serveur :** le JWT est vérifié par Supabase, puis `is_current_session`
confirme que cette session GoTrue détient le bail. Un socket identifié
(`watchSession` ou `joinGeneralChannel`) fait renouveler le bail toutes les 2 s
(`touch_sessions`). À la déconnexion du dernier socket d'un compte, le bail est
libéré après cinq secondes de grâce (`release_session_for`, clôturé par la session
GoTrue) ; le bail continue d'être renouvelé pendant cette grâce, pour qu'une
reconnexion rapide ne le trouve jamais expiré. Si le client ou le serveur est tué,
plus rien ne renouvelle le bail, qui expire seul après 8 s : aucune libération n'a
besoin de s'exécuter. Un renouvellement ou une identification refusé déconnecte le
socket ; `session_status` dit pourquoi : `sessionRevoked` seulement si une autre
session GoTrue détient le bail (vraie reprise sur un autre appareil),
`sessionExpired` si le bail a simplement expiré ou été libéré.

**La suppression de compte** est à deux niveaux, par conception :
- `softDeleteOwnProfile()` (client, RPC protégée par RLS) — anonymise le profil immédiatement, laisse le compte d'authentification lui-même intact.
- `finalizeAccountDeletion()` (client) → NestJS `DELETE /api/auth/delete-account` → `AuthService.deleteAccount()` (serveur, `service_role`) — supprime définitivement la ligne `auth.users` pour que le courriel redevienne réutilisable. Cette étape nécessite `service_role` et c'est la raison pour laquelle un serveur NestJS existe dans le chemin d'authentification, plutôt que de tout laisser faire au client.

## Durcissement appliqué (2026-09-14)

1. **Restriction au niveau des colonnes sur le UPDATE de `profiles`.** RLS régit les lignes, pas les colonnes — la politique `USING`/`WITH CHECK (auth.uid() = id)` seule permettait à un utilisateur de mettre à jour *n'importe quelle* colonne de sa propre ligne via un appel PostgREST direct, y compris `is_online`, `session_id` et `is_deleted`, même si celles-ci sont censées être gérées exclusivement par `claim_session`/`release_session`/`soft_delete_own_profile`. Corrigé avec une permission au niveau des colonnes en plus de RLS :
   ```sql
   revoke update on public.profiles from authenticated;
   grant update (username, avatar) on public.profiles to authenticated;
   ```
   Vérifié via `information_schema.column_privileges` : `authenticated` a désormais UPDATE sur exactement `username` et `avatar`.

2. **Fonctions `SECURITY DEFINER` exécutables par `anon` alors qu'elles ne le devraient pas.** L'hypothèse de départ — « Postgres accorde `EXECUTE` à `PUBLIC` par défaut, et le `grant ... to authenticated` de la migration n'a jamais révoqué cela » — s'est avérée à moitié vraie. `revoke execute ... from public` a été appliqué en premier et n'a fait **aucune différence** ; l'interrogation directe de `information_schema.routine_privileges` a montré que `anon` détenait sa propre permission **explicite** d'EXECUTE sur `claim_session`/`release_session`/`soft_delete_own_profile`, distincte de `PUBLIC`. C'est un comportement par défaut propre à Supabase (pas du Postgres standard) : les projets hébergés de Supabase accordent automatiquement EXECUTE sur chaque nouvelle fonction du schéma `public` à la fois à `anon` et à `authenticated`, indépendamment de ce que la migration elle-même a explicitement accordé. Le correctif réel devait cibler le rôle directement :
   ```sql
   revoke execute on function public.claim_session(), public.release_session(), public.soft_delete_own_profile() from anon;
   ```
   Une nouvelle exécution de `get_advisors` (sécurité) l'a confirmé : le résultat `anon_security_definer_function_executable` est passé de 6 fonctions à exactement les 3 censées rester accessibles par `anon` (`check_email_available`, `check_username_available`, `resolve_login_email`). `authenticated` apparaît toujours sur les 6 dans le rapport de l'advisor — c'est attendu et correct, puisque les six sont destinées soit à un usage avant connexion (`anon`), soit à un usage une fois connecté (`authenticated`) ; l'advisor ne déduit pas l'intention, il ne fait que rapporter l'accessibilité par rôle.
   **Leçon à retenir pour la prochaine fois :** ne pas présumer *quelle* permission est responsable d'un droit non désiré sur un projet Supabase — `PUBLIC` est le comportement par défaut du Postgres standard, mais Supabase superpose ses propres permissions par défaut à `anon`/`authenticated`. Interroger `information_schema.routine_privileges` (ou `column_privileges` pour les tables) pour voir le véritable bénéficiaire avant d'écrire le `REVOKE`, puis vérifier avec `get_advisors` après coup.

3. **Colonne `session_id` retirée.** Elle était écrite par `claim_session()`/`release_session()` mais jamais relue par aucun code (client ou serveur) — un jeton de verrou sans consommateur, pas un mécanisme de sécurité actif. Retiré avec `server/supabase/migrations/0003_drop_session_id.sql` : `alter table profiles drop column session_id`, et les trois fonctions qui l'écrivaient recréées sans elle. `claim_session()` change de type de retour (`uuid` → `void`), ce qui force un `DROP FUNCTION` + `CREATE` plutôt qu'un `CREATE OR REPLACE` — et **ça réinitialise les droits de la fonction au défaut Postgres (`EXECUTE` à `PUBLIC`)**, ce qui a immédiatement annulé la restriction `anon` de l'entrée précédente pour cette fonction précise (`anon` hérite de `PUBLIC`, peu importe un `revoke ... from anon` explicite fait séparément). Rattrapé par un `revoke execute on function public.claim_session() from anon, public;` — reconfirmé à exactement 3 fonctions anon-exécutables via `get_advisors`. **Leçon** : tout `DROP FUNCTION` + `CREATE` (nécessaire dès qu'une signature change) doit refaire l'audit de droits au complet, pas seulement réappliquer le `grant`/`revoke` qui semblait suffire la dernière fois — `CREATE OR REPLACE` préserve les droits existants, `DROP`+`CREATE` ne les préserve pas.

## Lacunes connues restantes

4. **Avertissement de performance RLS sur les politiques insert/update de `profiles` :** `auth.uid() = id` se réévalue à chaque ligne au lieu d'une seule fois par requête. Sans conséquence à l'échelle actuelle (0 ligne) ; à corriger en l'encapsulant en `(select auth.uid()) = id` avant que cela ne devienne significatif à grande échelle. Pas encore appliqué.
5. **L'énumération de courriels/pseudonymes est un compromis connu et accepté**, pas un oubli : `check_email_available`/`check_username_available` existent spécifiquement pour donner un retour en direct sur la disponibilité pendant l'inscription, ce qui signifie forcément que n'importe qui peut vérifier si un courriel/pseudonyme est déjà enregistré. Acceptable pour ce projet ; si cela doit un jour être corrigé, c'est un levier de limitation de débit/captcha du tableau de bord Supabase, pas un changement de schéma.
6. **Les changements de schéma ne sont pas suivis par CLI.** `list_migrations` sur le projet en production retourne un résultat vide ; les fichiers SQL sous `server/supabase/migrations/` sont exécutés à la main selon les commentaires d'en-tête (`0001` et  `0002`). Cela convient pour une petite équipe, mais les fichiers du dépôt et la base de données en production peuvent silencieusement diverger l'un de l'autre, sans outil de comparaison pour le détecter. Envisager d'adopter `supabase db pull`/des migrations suivies par CLI si le schéma commence à changer plus fréquemment.
7. **Aucun point central ne vérifie le JWT et ne transmet l'identité résolue aux modules NestJS — la vérification est dupliquée par transport, pas par module.** `AuthService.verifyAccessToken()` (`server/app/services/auth/auth.service.ts`) est bien l'unique endroit qui appelle `supabaseAdmin.auth.getUser()`, donc la *logique* n'est pas dupliquée — mais rien ne force son *appel* : chaque point d'entrée doit le déclencher lui-même, avec sa propre convention.
   - HTTP : `AuthController.deleteAccount` extrait le jeton de l'en-tête `Authorization: Bearer ...` à la main avant d'appeler `AuthService`.
   - WebSocket : `ChatboxGateway.handleJoinGeneral` (et `PresenceGateway.handleWatchSession`) reçoivent le jeton dans le **corps du message** `JoinGeneralChannel` / `WatchSession`, pas au handshake, et le confient à `SessionPresenceService.identify` — le socket est accepté sans aucune vérification, et n'obtient une identité vérifiée (`client.data.userId`) qu'au moment où le client choisit d'émettre l'un de ces événements.

   Aucun autre gateway (`game`, `waiting-room`, `combat`, `movement`, `map`, `stats`, `turn`, `virtual-player`, `action`) ne valide de jeton Supabase : ils reposent sur un modèle d'identité entièrement séparé (`playerId`/`roomId` du flux de partie). Il n'existe pas encore de module « amitié ».

   **Tant qu'un seul module a besoin de l'identité Supabase, ça n'a pas d'importance pratique — ça en aura dès qu'un deuxième en a besoin** (messagerie de salon, amitié) : chacun serait tenté de réimplémenter sa propre variante de `handleJoinGeneral`. La correction recommandée avant d'ajouter un tel module : un `CanActivate` (`SupabaseAuthGuard`) appliqué via `@UseGuards()` côté HTTP qui attache `req.userId` une fois pour toutes ; côté WebSocket, vérifier le jeton **au handshake** (`socket.handshake.auth`, dans `handleConnection` ou un middleware Socket.IO) plutôt qu'à la première action applicative qui en a besoin, et stocker le résultat sur `socket.data.userId` — le même champ que `SessionPresenceService` peuple déjà, mais comme propriété générale du socket que tout gateway pourrait lire sans jamais revalider, plutôt que le sous-produit d'un aller-retour applicatif.
