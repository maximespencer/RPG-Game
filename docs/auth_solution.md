# Solution — exclusivité de session avec récupération automatique

Réponse à [`auth_issues.md`](auth_issues.md). Implémentée dans
[`server/supabase/migrations/0003_session_leases.sql`](../server/supabase/migrations/0003_session_leases.sql),
`server/app/services/auth/auth.service.ts` et `server/app/gateway/chatbox/chatbox.gateway.ts`.

---

## 1. Ce qui n'allait pas

Au-delà du `is_online` bloqué que la question identifie déjà, l'audit du code existant a relevé
sept défauts, dont trois sont des bugs de correction qui se manifestent **même sans crash**.

| # | Où | Défaut |
| --- | --- | --- |
| 1 | `0001:131-140` | `release_session()` n'était pas *fencé* : `update ... where id = auth.uid()`. Un client périmé libérait la session d'un client qui venait de prendre le compte. C'est exactement la contrainte 7, violée. |
| 2 | `auth.service.ts:45-52` | `releaseSessionForUser()` : même défaut, mais avec la clé `service_role`, donc en contournant RLS. Un minuteur de grâce en retard effaçait la session d'un client connecté trois secondes plus tôt. |
| 3 | `chatbox.gateway.ts:27-28, 92-98` | La présence vivait **en mémoire du processus** (`socketsByUser`, `pendingReleases`, `setTimeout`). Un `kill -9` sur NestJS détruisait toutes les libérations en attente : chaque compte en ligne restait `is_online = true` **pour toujours**. Contrainte 6, et impossible à corriger dans ce modèle : un minuteur en mémoire ne peut pas survivre au processus qui le détient. |
| 4 | `0001:102-127` | `claim_session()` n'avait **aucune notion d'expiration**. De plus, quand la ligne `profiles` manquait, `v_already_online` restait `NULL`, la garde passait, l'`update` ne touchait aucune ligne — et la fonction retournait quand même un `session_id` auquel le client croyait. |
| 5 | `chatbox.gateway.ts:45-60` | La présence était couplée au **seul** canal de clavardage. Un client qui s'authentifie sans émettre `JoinGeneralChannel` réclamait une session que rien ne libérerait jamais. |
| 6 | `supabase.service.ts:80` | `Promise.all([releaseSession(), auth.signOut()])` : une course contre son propre jeton. Si `signOut()` terminait en premier, la RPC `release_session` arrivait avec un JWT révoqué, `auth.uid()` valait `null`, et la libération ne faisait rien — **en silence**, l'erreur étant ignorée. Une déconnexion propre pouvait donc laisser le compte occupé. |
| 7 | `main.js` | `QUIT_GRACE_PERIOD_MS = 2000` : même la fermeture propre est « au mieux », plafonnée à 2 s. Réseau lent ⇒ fenêtre fermée ⇒ compte bloqué. |

La cause est structurelle, pas accidentelle :

> **`is_online` est une affirmation booléenne sur le passé. La vivacité est une affirmation sur le
> présent, et une affirmation sur le présent doit porter une date d'expiration, parce que
> l'entité qui la retirerait peut avoir cessé d'exister.**

Un booléen ne peut être effacé que par du code qui s'exécute. Un `kill` brutal est précisément le
cas où **aucun code ne s'exécute**. Aucun travail sur `onDisconnect` / `beforeunload` / minuteurs
de grâce ne corrige cela, puisque tout cela vit dans un processus qui peut mourir. Le seul
composant garanti encore vivant est **PostgreSQL** : la décision d'expiration doit donc être une
fonction pure de données présentes dans PostgreSQL et de `now()`, **sans qu'aucun processus n'ait
à agir**.

**Verdict sur `is_online` : à remplacer.** Il survit uniquement comme *projection* en lecture pour
l'interface (le point vert), jamais comme autorité d'admission.

---

## 2. Le modèle : un bail (*lease*) fencé

Une ligne par compte :

```
active_sessions(user_id PK, session_id, auth_session_id, claimed_at, last_seen_at)
```

Trois idées font tout le travail.

**a) La clé primaire *est* l'invariant d'exclusivité.** Pas une règle applicative, pas une
politique : une contrainte. « Deux sessions vivantes pour un compte » devient structurellement
inexprimable.

**b) Le bail expire par écoulement du temps, pas par une action.** *Une session est vivante ⟺
`last_seen_at > now() - TTL`.* Rien n'a besoin de tourner pour qu'une session se termine. Client
tué, serveur tué, réseau coupé : tous convergent vers le même état, parce que l'expiration est
**déduite de l'absence de renouvellement** et non **signalée par un gestionnaire de nettoyage**.

**c) `auth_session_id` est un jeton de *fencing*.** C'est le *claim* `session_id` du JWT GoTrue :
une valeur par **connexion** (par appareil), stable à travers les rafraîchissements de jeton, déjà
présente dans chaque jeton d'accès. Toute mutation est cadrée par `where user_id = ? and
auth_session_id = ?`. Un acteur périmé ne peut agir que sur une génération qui n'existe plus : son
écriture touche zéro ligne. La contrainte 7 tient **par construction**, et non parce qu'on espère
que les clients périmés se taisent.

> Choisir le *claim* du JWT plutôt qu'un jeton à passer explicitement est ce qui permet au client
> léger de garder son `release_session()` **sans argument** — inchangé, et pour la première fois
> sûr.

### Invariants

1. Au plus une ligne par `user_id` (clé primaire).
2. Une session est vivante ⟺ `now() - last_seen_at < TTL`. Rien d'autre.
3. Seul le détenteur de l'`auth_session_id` courant peut renouveler ou libérer.
4. Un bail expiré **ne peut pas être ressuscité** : l'expiration est définitive, même si personne
   n'a réclamé la place depuis.
5. Toutes les comparaisons de temps utilisent le `now()` **de la base**. L'horloge du client n'est
   jamais crue (dérive, VM suspendue, utilisateur qui change l'heure pour forcer une reprise).
6. Toute écriture passe par une fonction `SECURITY DEFINER`. L'écriture directe est retirée à
   `authenticated` — même raisonnement que la migration 0002.

### Où bat le cœur

Les clients ne portent **aucun minuteur** : leur socket *est* leur signal de vivacité, et la
passerelle le convertit en renouvellement de bail (un appel groupé toutes les 5 s, quel que soit
le nombre de joueurs). Tuer le serveur arrête donc tous les renouvellements d'un coup et chaque
bail expire de lui-même : **aucun état ici n'a besoin de survivre, et aucun ne survit.**

**Corollaire, et c'est le point que l'on rate habituellement : la libération sur déconnexion de
socket ne doit pas être un second signal de vivacité indépendant.** Deux signaux indépendants
finissent par se contredire, et quand cela arrive, le plus faible gagne de façon destructrice : un
hoquet réseau de 300 ms supprimerait le bail d'un client en parfaite santé. Ici, la déconnexion ne
fait qu'**accélérer** ce que le TTL garantit déjà, et elle est fencée : une libération concernant
une génération périmée ne touche rien. Le TTL reste la seule garantie.

### Paramètres

| | Valeur | Pourquoi |
| --- | --- | --- |
| Battement de cœur | **5 s** | `SESSION_HEARTBEAT_INTERVAL_MS = 5000`, plus un renouvellement immédiat dès qu'une socket s'enregistre |
| TTL | **20 s** | Tolère 4 battements manqués consécutifs plus la latence. **À ne jamais baisser seul** : le ratio TTL / battement est ce qui empêche une pause GC d'évincer un client vivant. |
| Détection d'un pair mort (courant coupé, câble arraché) | **≤ 20 s** | `pingInterval` / `pingTimeout` socket.io à 10 s. Les valeurs par défaut (25 s / 20 s) laissaient ~45 s, pendant lesquelles la passerelle renouvelait le bail d'une machine déjà morte — c'est donc ici, et non dans le TTL, que se règle ce cas. |

---

## 3. Conditions de course

| Course | Résolution |
| --- | --- |
| **R1** Deux clients réclament un bail expiré en même temps | `INSERT … ON CONFLICT DO UPDATE … WHERE expiré` : la seconde transaction se bloque sur le verrou de ligne, puis (READ COMMITTED / EvalPlanQual) **relit la ligne mise à jour** et réévalue le `WHERE`, qui voit `last_seen_at = now()` ⇒ zéro ligne ⇒ refus. Exactement un gagnant, en une instruction, sans `select for update` ni verrou consultatif. |
| **R2** La libération d'un ancien client arrive après la réclamation du nouveau | Fencée par `auth_session_id` ⇒ zéro ligne. |
| **R3** Le battement du détenteur croise la réclamation d'un challenger | Le premier à prendre le verrou gagne ; le `WHERE` de l'autre échoue. Si le battement gagne, le challenger est refusé (le détenteur est vivant). Si la réclamation gagne, le battement retourne `false` et l'ancien client se déconnecte tout seul. |
| **R4** Battement et réclamation exactement à la frontière du TTL | Les deux se sérialisent sur le verrou ; le `WHERE` est évalué **après** le verrou, sur la ligne validée. Pas de fenêtre TOCTOU. Trois issues sont possibles et toutes sont correctes, y compris **les deux échouent** (la réclamation arrive juste avant l'expiration et est refusée, le battement juste après et constate qu'il a perdu) : le compte reste alors expiré-mais-occupé jusqu'à la tentative suivante, qui réussit. Ce qui ne peut jamais arriver, c'est que les deux réussissent — c'est l'invariant que le test de concurrence vérifie. |
| **R5** Le même utilisateur se reconnecte après un crash, avant l'expiration | Refusé — **c'est correct**, pas un bug. `session_retry_after()` indique les secondes restantes, pour afficher « réessayez dans 31 s » plutôt qu'une impasse. À ne pas « corriger » par une reprise automatique liée à l'appareil : la spécification exige de refuser une seconde instance sur le même PC, et un identifiant d'installation stable autoriserait exactement cela. |
| **R6** Dérive d'horloge / VM suspendue | Aucun horodatage client n'atteint la base. |
| **R7** Un client évincé garde un JWT valide | Inévitable : Supabase ne peut pas révoquer le jeton d'un seul appareil sans révoquer tous ceux du compte. Traité par le *fencing* (ses écritures ne font rien) plus le refus, côté passerelle, de toute socket dont la session n'est pas la session courante. |
| **R8** Profil manquant ou supprimé | `claim_session` lève `PROFILE_UNAVAILABLE` au lieu de réussir silencieusement. |

---

## 4. Comportement par mode de défaillance

| Événement | Ce qui se passe | Compte libre après |
| --- | --- | --- |
| Déconnexion / fermeture propre | `release_session` fencée supprime la ligne | immédiatement |
| Le délai de grâce Electron (2 s) expire d'abord | La libération n'aboutit pas ; la socket se ferme avec le processus | ~5 s |
| `kill -9` du client, crash, fenêtre tuée | Aucun code ne s'exécute. Aucun n'a besoin de s'exécuter : l'OS ferme la socket, la passerelle libère après le délai de grâce. | ~5 s |
| **`kill -9` du serveur NestJS** | Plus aucun renouvellement : tous les baux expirent seuls. Aucun état à reconstituer au redémarrage, puisque le serveur n'en détient aucun. Le client léger, qui n'a pas de reconnexion automatique, se déconnecte immédiatement. | ≤ 20 s |
| Coupure réseau < 30 s | Battements repris ; le bail ne s'éteint jamais ; aucun événement visible côté client lourd | — |
| Machine perdue, courant coupé | Détecté par le ping socket.io, puis libéré | ≤ 30 s |
| Veille puis réveil | Minuteurs gelés ; la première socket rétablie n'est plus la session courante ⇒ « session expirée » propre | au réveil |
| Deux clients se connectent à la même milliseconde | `ON CONFLICT` sérialise : un `granted`, l'autre `ACCOUNT_ALREADY_ONLINE` + compte à rebours | — |
| Ancien client de retour après une reprise | Battement `false` ⇒ auto-déconnexion. Ses libérations et écritures sont des non-opérations fencées. | — |

---

## 5. Ce qui a changé dans le code

| Fichier | Changement |
| --- | --- |
| `server/supabase/migrations/0003_session_leases.sql` | **Nouveau.** Table `active_sessions`, `session_ttl()`, `claim_session` basée sur le bail, `touch_session` / `release_session` fencées, `touch_sessions` / `release_session_for` / `is_current_session` / `reconcile_presence` réservées au serveur, `session_retry_after`, vue `profiles_presence`. |
| `server/app/services/auth/auth.service.ts` | `verifySession()` (compte + connexion), `isCurrentSession()`, `touchSessions()` groupé, `releaseSessionForUser(userId, authSessionId)` fencée. |
| `server/app/gateway/chatbox/chatbox.gateway.ts` | `watchSession`, présence indexée par **connexion** et non par compte, vérification du bail à l'identification, battement de cœur, révocation (`sessionRevoked` + déconnexion forcée), `onModuleDestroy`. |
| `heavy_client/.../supabase.service.ts` | `signOut()` séquentiel (voir défaut 6), lecture via `profiles_presence`, message « Réessayez dans N s ». |
| `heavy_client/.../general-chat-session.service.ts` | Réagit à `sessionRevoked` : déconnexion et retour à `/welcome`. |
| `heavy_client/main.js` | `backgroundThrottling: false` — Chromium étrangle les minuteurs d'une fenêtre réduite, ce qui affamerait le *ping/pong* socket.io et déconnecterait un utilisateur pourtant bien vivant. Plus `requestSingleInstanceLock()`, voir ci-dessous. |

### Refuser à l'identification, pas seulement au battement suivant

Un JWT valide prouve qui s'est connecté, pas qui détient encore le compte : un client évincé garde
un jeton fonctionnel jusqu'à son expiration, et Supabase ne peut pas révoquer celui d'un seul
appareil sans révoquer ceux de tous. `is_current_session()` est donc interrogée quand une socket
s'identifie, sans quoi un client évincé resterait dans le canal général jusqu'au battement suivant
(≤ 5 s).

Le refus distingue deux cas, et les confondre serait un bug : **`Rejected`** (jeton invalide, ou
base injoignable) veut dire « réessayez », **`Revoked`** veut dire « ce compte appartient à
quelqu'un d'autre, déconnectez-vous ». Si une panne de base était traitée comme une révocation,
une coupure passagère déconnecterait tout le monde.

### Deux instances lancées depuis la même installation

Elles partagent un profil Electron, donc supabase-js leur remet la **même session stockée**, donc
le même `session_id` GoTrue — précisément ce sur quoi tout est fencé. La seconde instance est bien
refusée tant que la première est vivante. Mais une fois la première morte et le compte repris par
la seconde, un zombie de la première passerait encore le *fencing* et pourrait libérer ou
renouveler le bail de la seconde : plus rien en aval ne peut les distinguer. `requestSingleInstanceLock()`
rend la situation impossible plutôt que détectable — c'est la seule façon pour deux clients de
partager un `session_id`. Deux machines distinctes, ou deux comptes distincts, ne sont pas
concernés.

En contrepartie : la démonstration « je lance l'application deux fois, la seconde est refusée » ne
fonctionne plus telle quelle — la seconde instance redonne le focus à la première. Deux machines,
ou deux comptes, démontrent la même règle.

### Compatibilité avec le client léger

La surface RPC est **inchangée** : `claim_session()` sans argument retournant `uuid`, les messages
d'erreur exacts `ACCOUNT_ALREADY_ONLINE` et `PROFILE_UNAVAILABLE`, `release_session()` sans
argument, la colonne `profiles.is_online` (toujours mise à `true` par `claim_session`), et
l'événement `watchSession` acquitté par `{ok: true}`. **Aucun changement Dart n'est nécessaire**,
y compris sur la branche `feature/11-account-and-auth-light-client`.

Une réserve honnête : `SocketSessionPresence` utilise `disableReconnection()`, donc toute coupure
déconnecte un utilisateur Flutter. La contrainte 8 est donc satisfaite pour le client lourd mais
pas pour le léger. C'est un choix préexistant de cette branche, laissé intact.

---

## 6. Vérification

Rien ci-dessus n'est affirmé sans preuve. Voir
[`server/supabase/tests/README.md`](../server/supabase/tests/README.md).

- **72 assertions SQL** (`10_session_leases_test.sql`) : cycle de vie, expiration, *fencing*,
  chemins serveur, `reconcile_presence`, comptes supprimés, jetons sans `session_id`, privilèges.
- **14 assertions de concurrence** (`20_concurrency_test.sh`), avec de vraies connexions
  simultanées libérées sur une même barrière temporelle : 10 clients réclamant le même compte
  (1 accordé, 9 refusés, 1 ligne — reproduit 3 fois), renouvellement contre reprise à la frontière
  du TTL (5 fois), libération tardive contre réclamation (5 fois), battement obsolète contre
  réclamation.
- **902 tests Jest** côté serveur, dont 33 pour la passerelle.
- **1274 tests** côté client lourd (un échec préexistant sans rapport, `CaptureService`).

Un défaut réel trouvé par ces tests : PostgreSQL accorde `EXECUTE` à `PUBLIC` sur toute nouvelle
fonction, si bien que retirer le droit à `anon` et `authenticated` le laissait intact. Comme
`touch_sessions` et `release_session_for` prennent le compte en **paramètre** au lieu de lire
`auth.uid()`, n'importe quel utilisateur connecté pouvait déconnecter n'importe qui. Corrigé par
`revoke ... from public` avant de re-accorder aux rôles voulus.

---

## 7. Déploiement

1. Appliquer `0003_session_leases.sql` dans l'éditeur SQL Supabase. La migration reste compatible
   avec le code en cours d'exécution, donc cet ordre est sûr.
2. Redémarrer le serveur : il appelle `touch_sessions`, `release_session_for` et
   `is_current_session`, qui n'existent pas avant l'étape 1. **Cette étape n'est pas optionnelle** :
   les clients ne portent aucun minuteur, c'est la passerelle qui renouvelle chaque bail. Avec la
   seule migration appliquée, tous les baux expireraient au bout de 20 s.
3. Reconstruire le client lourd. Le client léger n'a rien à reconstruire : il bénéficie des
   contraintes 1 à 7 et 9 par le serveur et la migration seuls.

Tant que le serveur n'est qu'exécuté localement, cet ordre n'impose aucune fenêtre de
coordination : il suffit d'appliquer la migration puis de relancer le serveur.

Optionnel, si `pg_cron` est activé — filet de sécurité pour le cas où le serveur lui-même est tué,
afin que les points verts s'éteignent aussi :

```sql
select cron.schedule('reconcile-presence', '* * * * *', $$select public.reconcile_presence()$$);
```

La correction n'en dépend pas : `claim_session` décide l'admission à partir du bail seul.

---

## 8. Réponses aux douze questions

| Question | Réponse |
| --- | --- |
| `is_online` est-il approprié ? | Non — à remplacer. Il ne survit que comme colonne dérivée dans `profiles_presence`. |
| Comment représenter une session en PG ? | `active_sessions`, une ligne par compte, PK `user_id`, jeton de *fencing* `auth_session_id`, `last_seen_at`. |
| Comment savoir qu'une session a expiré ? | `last_seen_at < now() - session_ttl()`, avec l'horloge de la base. Aucun processus impliqué. |
| Comment doit fonctionner le battement de cœur ? | La socket du client *est* le signal ; la passerelle le convertit en renouvellement groupé toutes les 5 s, TTL 20 s. |
| Comment `claim_session` garantit-elle l'atomicité ? | Une seule instruction `INSERT … ON CONFLICT DO UPDATE … WHERE expiré RETURNING`. Verrou de ligne plus réévaluation après verrou ⇒ un seul gagnant. |
| Comment doit fonctionner `release_session` ? | `delete … where user_id = auth.uid() and auth_session_id = <celui du JWT>`. Fencée, et retourne si elle a agi. |
| Empêcher une ancienne session d'invalider une nouvelle ? | Le *fencing* par `auth_session_id`, appliqué à **toutes** les mutations — y compris celles du serveur. |
| Coupure réseau temporaire ? | On conserve le bail. Seul un `false` explicite, ou un TTL écoulé sans succès, met fin à la session. |
| Après un `kill` brutal du serveur ? | Aucun état à perdre. Les baux expirent seuls en ≤ 20 s. |
| Après un `kill` brutal du client ? | La socket se ferme, le compte est libéré en ~5 s. Rien n'a besoin de s'exécuter. |
| TTL plutôt que booléen ? | TTL. Un booléen ne peut pas exprimer « c'était vrai, et il ne reste personne pour dire le contraire ». |
| Quelles modifications ? | Section 5. |
