# Invasion — client Flutter

Le `light_client` est la version Flutter d'Invasion destinée principalement
aux tablettes Android. Il reprend le parcours de préparation d'une partie du
`heavy_client`, sans inclure le gameplay pour le moment.

## Fonctionnalités disponibles

- Page d'accueil et navigation.
- Page d'entrée, connexion et inscription avec choix d'avatar.
- État d'authentification et accès protégé aux pages du jeu.
- Déconnexion avec suppression de l'historique des pages authentifiées.
- Chargement des cartes visibles depuis le serveur.
- Création et validation d'un personnage.
- Création d'une partie.
- Chargement en direct des parties accessibles.
- Jointure d'une partie existante.
- Synchronisation des avatars disponibles.
- Salle d'attente avec mise à jour des joueurs en temps réel.
- Départ volontaire d'un joueur.
- Annulation de la partie lorsque l'organisateur quitte.
- Expulsion d'un joueur par l'organisateur.
- Notifications et confirmations inspirées du `heavy_client`.
- Interface verrouillée en orientation paysage gauche ou droite.

## Prérequis

- Flutter compatible avec Dart 3.13.3 ou une version plus récente
  (configuration vérifiée avec Flutter 3.47.4).
- Le serveur du projet lancé sur le port `3000`.

## Exécution

Depuis le dossier `light_client` :

```powershell
flutter pub get
flutter run
```

En développement, l'adresse utilisée par défaut dépend de la plateforme :

- émulateur Android : `http://10.0.2.2:3000`;
- autres plateformes : `http://localhost:3000`.

Une compilation de production (`--release`) utilise automatiquement :

```text
http://ec2-54-87-25-166.compute-1.amazonaws.com:3000
```

Pour utiliser une tablette physique, fournir l'adresse IP du poste qui lance
le serveur :

```powershell
flutter run --dart-define=SERVER_URL=http://ADRESSE_DU_PC:3000
```

La tablette et le poste doivent être accessibles sur le même réseau. Le
pare-feu doit également autoriser les connexions vers le port `3000`.
`SERVER_URL` peut aussi remplacer l'adresse par défaut lors de n'importe quelle
compilation, y compris une compilation `--release`.

### Configuration Supabase

Le SDK Supabase est initialisé au démarrage avec le même projet et la même clé
publique `anon` que le client lourd. Ces valeurs sont dans
`lib/shared/config/supabase_config.dart`. Elles sont distinctes de `SERVER_URL`,
qui reste l'adresse du serveur NestJS pour les parties, Socket.IO et la suppression
d'un compte incomplet après une inscription échouée.

Pour cibler un autre projet, fournir les deux paramètres à la compilation :

```powershell
flutter run --dart-define=SUPABASE_URL=https://PROJET.supabase.co --dart-define=SUPABASE_ANON_KEY=CLE_PUBLIQUE
```

Seule la clé publique est utilisée côté client. La clé administrative
`service_role` reste sur le serveur. Aucune adresse n'est demandée à l'utilisateur.

Les sessions ne sont pas persistées entre les lancements du processus. Cette
option ne remplace pas la future libération de présence côté serveur à la
fermeture de l'application.

### Service de connexion et de déconnexion

`lib/features/auth/auth_service.dart` expose notamment, sans interface :

- `login(identifier: ..., password: ...)` accepte un pseudonyme ou un courriel
  et retourne un `UserProfile` (`id`, `username`, `avatar`, `isOnline`).
- `logout()` libère la présence côté Supabase, puis ferme la session locale.

Créer une seule instance d'`AuthService` pour ces opérations, après
`Supabase.initialize`. Le service réutilise le client Supabase initialisé.
Il suit les appels du lourd : `resolve_login_email`, `signInWithPassword`,
`claim_session`, suivi de présence Socket.IO, puis lecture de `profiles`.
Les jetons restent gérés par le SDK. L'interface attend la réussite de `login`, car le SDK émet son
événement de connexion avant la réservation et la lecture du profil.

Les échecs lèvent une `AuthServiceException` avec un code exploitable par la
future interface : `invalidCredentials`, `alreadyLoggedIn`, `emailNotConfirmed`,
`networkError`, `serverError`, `profileUnavailable` ou `operationInProgress`.
Si le nettoyage après un échec de connexion échoue aussi, `cleanupCode` conserve
cette seconde erreur. Une déconnexion tente toujours d'effacer les jetons locaux,
même lorsque la libération distante échoue, et signale cet échec à l'appelant.

Une tentative refusée par `claim_session` ferme uniquement sa session Supabase
(`SignOutScope.local`) sans appeler `release_session`. Une réservation confirmée
est libérée si la lecture du profil échoue. Cela évite que le léger libère la
présence d'un compte dont la connexion a été refusée. Cette version utilise
uniquement les RPC existantes et `profiles.is_online` : aucune migration ni
modification du projet Supabase partagé n'est nécessaire.
Voir [fonctionnement et tests des sessions](../docs/auth-session-testing.md).
Le booléen ne permet pas de distinguer deux connexions successives : une ancienne
déconnexion différée peut encore libérer une nouvelle réservation. 
Une réponse réseau perdue ou une fermeture avant l'enregistrement d'un socket
peut encore laisser la présence active.

### Fermeture et interruptions

Le léger utilise maintenant `watchSession` sur un socket dédié, sans joindre le
clavardage. **Redémarrer le serveur avec cette version** : sa confirmation est
nécessaire avant l'ouverture de l'accueil. Le passage en arrière-plan (`paused`)
ou la fermeture (`detached`) tente une déconnexion normale ; une simple perte
de focus (`inactive`) conserve la session.

Si Android tue le processus, le serveur libère le compte cinq secondes après
la détection de la perte de son dernier socket identifié. Une coupure silencieuse
peut demander environ 50 secondes avec les délais Socket.IO actuels, plus le
temps de réponse Supabase. Après une interruption détectée, l'accès est fermé
et une nouvelle connexion explicite est nécessaire. Le serveur doit rester
actif et joindre Supabase ; les limites connues du booléen restent applicables.
Voir [les tests et la procédure Android 14](../docs/auth-interruption-testing.md).

### Service d'inscription

La même instance d'`AuthService` expose maintenant :

- `checkEmailAvailable(email)` et `checkUsernameAvailable(username)` : validation
  du format puis appel des RPC existantes. `false` signifie un doublon ; une
  panne lève une erreur distincte.
- `register(email: ..., username: ..., password: ..., passwordConfirmation: ...,
  avatar: ...)` : validations identiques au lourd, nouvelle vérification des
  disponibilités, création Supabase Auth, insertion du profil hors ligne, puis
  fermeture de la session temporaire. La confirmation du mot de passe reste locale.

`RegistrationRules` expose les validations et les douze chemins d'avatar du
lourd (`assets/images/avatarN.webp`). Une inscription réussie retourne un
`RegistrationResult` contenant le profil ; elle ne connecte pas l'utilisateur.
Son éventuel `cleanupCode` signale un échec de déconnexion distante après création
réussie : il ne faut pas recréer le compte.

En cas d'échec du profil, le service tente `DELETE /api/auth/delete-account`
avec le JWT du nouveau compte, puis ferme la session locale. Une
`RegistrationException` distingue l'erreur principale, l'échec de suppression
(`rollbackCode`), l'échec de déconnexion (`cleanupCode`) et la possibilité d'un
compte incomplet (`accountMayExist`). Le serveur doit être joignable pour cette
suppression. Aucune migration n'est nécessaire.

Voir [le contrat et les tests d'inscription](../docs/auth-registration-testing.md).
Le formulaire d'inscription est maintenant branché au service via `AuthState`.
Le canal général rejoint le serveur avec le JWT du compte connecté et utilise
son pseudonyme. L'envoi est désactivé avant confirmation du serveur ou pendant
une interruption du chat. Le canal de partie conserve le nom du personnage.
Messages, brouillons et socket sont nettoyés à la déconnexion. Voir les
[tests du clavardage authentifié](../docs/chat-auth-testing.md).

### État d'authentification et navigation

`AuthState` utilise `ChangeNotifier` et est partagé par `AuthScope`
(`InheritedNotifier`), sans bibliothèque supplémentaire. Il distingue
`unauthenticated`, `authenticating` et `authenticated`, expose le profil et
conserve les erreurs du service. Seule la réussite complète de `login` ouvre
l'accès : l'événement Supabase `signedIn` ne suffit pas, notamment pendant
l'inscription. Un événement `signedOut` ferme l'accès d'un utilisateur connecté.

Au démarrage, la page d'entrée propose « Se connecter » et « Créer un compte ».
La connexion demande le pseudonyme ou le courriel et le mot de passe, avec
l'option d'afficher/masquer celui-ci et le lien « Nouveau ici ? Créer un compte ».
Après connexion, l'accueil affiche en haut à droite le pseudonyme, l'avatar du
profil et un bouton de déconnexion en forme de porte avec flèche. Le chemin
d'avatar du lourd est associé à l'image locale Flutter correspondante ; un
avatar inconnu ou illisible affiche une silhouette. Les actions de partie sont
conservées.
La navigation utilise toujours `Navigator` et `MaterialPageRoute`.
À chaque connexion/déconnexion, la racine de navigation est recréée : toutes
les anciennes pages et boîtes de dialogue disparaissent. Le bouton Retour ne
permet donc pas de retrouver une page du compte précédent.

La déconnexion ferme l'accès immédiatement et bloque une nouvelle connexion
pendant le nettoyage Supabase. Si ce nettoyage échoue, l'application reste
déconnectée et affiche l'erreur. Voir les
[tests de l'état et de la navigation](../docs/auth-navigation-testing.md).

L'inscription demande courriel, pseudonyme, mot de passe, confirmation et choix
parmi les douze avatars. Les disponibilités sont vérifiées après 400 ms sans
saisie, puis revérifiées par le service à la soumission. Une réponse ancienne
ne remplace pas le résultat d'une saisie plus récente. Les règles restent celles
du lourd. Après création, le formulaire de connexion affiche une confirmation ;
l'inscription ne connecte pas automatiquement l'utilisateur.

Les pages d'authentification reprennent les images du lourd, ses boutons bleus,
ses panneaux translucides et ses champs gris. Les règles du mot de passe se
cochent pendant la saisie ; « Choisir un avatar » ouvre une fenêtre de sélection.
Les styles sont regroupés dans `auth_visuals.dart` et `auth_page_scaffold.dart`.
Les polices restent standards, sans fichier de police ajouté à l'application.

Pendant une connexion ou une inscription, les champs, liens et boutons sont
bloqués, ainsi que Retour, pour éviter un changement de parcours en pleine
opération. Les appels répétés (bouton ou clavier) ne déclenchent qu'une requête
du service. Les erreurs et les créations partielles sont affichées explicitement.

## Parcours disponibles

### Créer une partie

Ces parcours demandent désormais une connexion préalable.

1. Appuyer sur `Créer une partie`.
2. Choisir une carte visible.
3. Créer et enregistrer un personnage.
4. Accéder à la salle d'attente en tant qu'organisateur.

Les cartes sont chargées avec `GET /api/maps/visible`. La partie est ensuite
créée avec les événements Socket.IO `createGame` et `newGameCreated`.

### Joindre une partie

1. Appuyer sur `Joindre une partie`.
2. Choisir une partie accessible.
3. Créer et enregistrer un personnage.
4. Accéder à la salle d'attente comme joueur invité.

Les parties et les joueurs sont actualisés en temps réel avec Socket.IO. Dans
le formulaire, les avatars déjà utilisés restent visibles, mais sont grisés et
ne peuvent pas être sélectionnés.

### Salle d'attente

- Le joueur courant est identifié avec la mention `(Moi)`.
- L'organisateur peut expulser les autres joueurs.
- Un joueur expulsé reçoit une notification avant son retour à l'accueil.
- Si l'organisateur quitte, la partie est annulée et les autres joueurs sont
  avertis avant leur retour à l'accueil.
- Une confirmation est affichée avant tout départ volontaire.

Le bouton `Démarrer la partie` est volontairement désactivé dans cette version.

## Structure du projet

- `lib/app` : configuration principale de l'application.
- `lib/features/auth` : inscription, connexion, déconnexion, profil et erreurs.
- `lib/features/home` : accueil et navigation.
- `lib/features/creation` : cartes visibles et création d'une partie.
- `lib/features/join` : liste et jointure des parties accessibles.
- `lib/features/character` : formulaire et création du joueur.
- `lib/features/waiting` : salle d'attente et gestion des joueurs.
- `lib/shared/config` : configuration du serveur et de Supabase.
- `lib/shared/network` : connexion et événements Socket.IO partagés.
- `lib/shared/theme` : couleurs et thème Flutter.
- `lib/shared/widgets` : arrière-plan, en-tête, alertes et dialogues communs.
- `assets` : avatars, arrière-plans et images des boutons.
- `test` : tests unitaires et tests de widgets.

## Dépendances principales

- `http` : requêtes REST vers le serveur.
- `socket_io_client` : communication en temps réel.
- `supabase_flutter` : accès au même service de comptes que le client lourd.
- `google_fonts` : polices utilisées par l'interface.

## Vérification

```powershell
flutter analyze
flutter test
flutter build apk --debug
flutter build apk --release
```

Les tests `auth_service_test.dart` et `user_profile_test.dart` vérifient le contrat
de connexion, le profil, les erreurs et le nettoyage des sessions. Ils utilisent
le vrai SDK avec des réponses HTTP simulées : aucun compte réel n'est modifié.
Ils ne prouvent pas que les RPC sont déployées ou correctement configurées sur
le projet distant.

`registration_service_test.dart` et `registration_rules_test.dart` vérifient
l'inscription, les validations, les doublons et le nettoyage des comptes
incomplets, également sans accès au réseau réel.

`auth_state_test.dart` vérifie les transitions et les réponses tardives ;
`widget_test.dart` vérifie la connexion, le blocage des pages du jeu, les dialogues
et le bouton Retour après déconnexion. Aucun compte réel n'est utilisé.
`auth_pages_test.dart` vérifie les liens des trois écrans, les validations et
erreurs, les doubles soumissions, les vérifications de disponibilité et la mise
en page sur un petit écran en paysage avec clavier.

Le test de démarrage Supabase s'exécute sans réseau avec les tests ordinaires.
La vérification distante est volontairement désactivée par défaut. Pour vérifier
l'URL, la clé publique et l'accès à la RPC existante depuis le SDK Dart :

```powershell
flutter test test/supabase_connection_test.dart --dart-define=RUN_SUPABASE_SMOKE_TEST=true
```

Cette commande appelle uniquement `check_username_available` et vérifie que le
serveur répond par un booléen. Elle ne crée aucun compte et n'ouvre aucune session.
Le résultat peut être `true` ou `false` : les deux prouvent que l'appel a réussi.
Ajouter les mêmes paramètres `SUPABASE_URL` et `SUPABASE_ANON_KEY` à cette commande
si un autre environnement doit être vérifié.

## Limites actuelles

- Le gameplay n'est pas encore intégré au `light_client`.
- Le bouton `Démarrer la partie` reste désactivé.
- Les messages du clavardage restent en mémoire pendant la session ; aucun
  historique serveur n'est chargé après déconnexion.
