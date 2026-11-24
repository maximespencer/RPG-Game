# Déploiement

Ce document décrit comment le serveur est déployé en production et comment les
deux clients sont configurés pour s'y connecter.

## Vue d'ensemble

| Composant | Technologie | Où il s'exécute en production |
| --- | --- | --- |
| Serveur | NestJS (Node.js 22), HTTP + Socket.IO | Instance AWS EC2, IP élastique `3.221.63.3`, port `3000`, géré par `pm2` |
| Base de données et authentification | Supabase (PostgreSQL hébergé) | `https://wmlbhbojalovbyswqhmd.supabase.co` |
| Client lourd | Angular + Electron | Exécutable Windows distribué aux utilisateurs |
| Client léger | Flutter | APK Android installé sur la tablette |

Les deux clients parlent au serveur (HTTP et WebSocket) et directement à
Supabase pour l'authentification.

## Serveur

### Prérequis

- Node.js 22 ou plus récent (`engines` dans `server/package.json`);
- npm;
- `pm2` installé globalement sur la machine de production
  (`npm install -g pm2`).

### Variables d'environnement

Le serveur lit un fichier `server/.env`. Le modèle est
`server/.env.example`. Ce fichier ne doit jamais être versionné.

| Variable | Obligatoire | Description |
| --- | --- | --- |
| `PORT` | Oui | Port d'écoute du serveur. `3000` en production; les clients supposent ce port. |
| `DATABASE_CONNECTION_STRING` | Oui | Chaîne de connexion MongoDB utilisée par Mongoose (`server/app/app.module.ts`). |
| `SUPABASE_URL` | Oui | URL du projet Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | Oui | Clé `service_role` de Supabase. Secrète : ne jamais la mettre dans un client. |
| `SMTP_HOST` | Pour la récupération de mot de passe | Serveur SMTP. Sans cette valeur, les courriels de réinitialisation ne sont pas envoyés. |
| `SMTP_PORT` | Non | Port SMTP, `587` par défaut (STARTTLS). |
| `SMTP_USER`, `SMTP_PASS` | Selon le fournisseur SMTP | Identifiants SMTP. |
| `MAIL_FROM` | Non | Adresse d'expédition, `no-reply@invasion.local` par défaut. |

En développement, une boîte de test comme Mailtrap (Email Testing) capte tous
les courriels envoyés, ce qui permet d'utiliser les adresses fictives des
comptes de test.

### Compiler et lancer

Depuis le dossier `server` :

| Commande | Utilisation |
| --- | --- |
| `npm ci` | Installation des dépendances exactes de `package-lock.json` |
| `npm start` | Serveur de développement avec rechargement automatique |
| `npm run build` | Compilation vers `server/out` |
| `npm run start:prod` | Lancement de la version compilée (`node out/server/app/index.js`) |

## Déploiement du serveur en production

### Aperçus des cartes en arrière-plan

La création, la modification et la duplication enregistrent la carte et une tâche
d'aperçu dans le même document MongoDB. La réponse HTTP attend seulement cet
enregistrement. Le client lourd ne fait plus de capture `html2canvas` au moment
de sauvegarder; son indicateur de chargement suit la réponse HTTP.

`MapPreviewService` vérifie les tâches toutes les secondes et lance au maximum
un worker Node.js à la fois par processus serveur. Ce worker utilise `sharp`
pour assembler les tuiles, objets et numéros de téléportation dans un JPEG
d'environ 400 × 400 pixels. Le rendu s'effectue sur un thread distinct de celui
qui traite HTTP et Socket.IO. Une fois l'image enregistrée, l'événement existant
de changement des cartes provoque le rafraîchissement des listes.

Les tâches survivent aux redémarrages. Un bail MongoDB de 60 secondes protège
chaque tâche; un worker est interrompu après 30 secondes. Les erreurs sont
réessayées trois fois au total, puis journalisées avec l'identifiant de carte.
Une nouvelle modification crée une nouvelle révision: un ancien worker ne peut
pas écraser son aperçu, ni recréer une carte supprimée. En attendant le rendu,
la carte utilise une petite image PNG de remplacement. Les anciennes cartes
conservent leur aperçu jusqu'à leur prochaine modification.

`npm ci` installe désormais `sharp` et ses dépendances natives pour la plateforme
du serveur. `npm run build` copie automatiquement les images de
`server/app/assets/map-preview/` dans `out/server/app/assets/map-preview/`.
Il faut déployer ces fichiers avec le JavaScript compilé. Ces images sont des
versions réduites à 128 pixels des ressources `tile-images` et `objects` du
client lourd; les garder synchronisées lorsque les graphismes changent.
Aucun service de file externe ni migration SQL n'est nécessaire.

Le serveur de production tourne sur l'instance EC2 dans un clone du dépôt, sous
un processus `pm2` nommé `server`. Le fichier `.env` de production se trouve
dans le dossier `server` de ce clone.

### Procédure de mise à jour

Une fois connecté à l'instance en SSH, depuis le dossier `server` du clone :

```bash
git pull origin main
MONGOMS_DISABLE_POSTINSTALL=1 npm ci
npm run build
pm2 restart server
```

`MONGOMS_DISABLE_POSTINSTALL=1` empêche `mongodb-memory-server` (utilisé
uniquement par les tests) de télécharger un binaire MongoDB pendant
l'installation.

Pour vérifier le déploiement :

```bash
pm2 status          # le processus « server » doit être « online »
pm2 logs server     # journaux du serveur
```

Les clients de production doivent ensuite pouvoir se connecter à
`http://3.221.63.3:3000`.

### Déploiement automatique (GitLab CI)

Le fichier `.gitlab-ci.yml` contient une tâche `deploy_production` qui
automatise exactement la procédure ci-dessus à chaque commit sur `main`. Elle
est **présentement désactivée** (mise en commentaire) : le déploiement se fait
donc à la main.

La tâche :

1. démarre une image `alpine` et installe `openssh-client`;
2. recrée la clé privée SSH à partir d'une variable GitLab;
3. ajoute l'instance EC2 à `known_hosts`;
4. se connecte en SSH à l'instance et exécute les quatre commandes de la
   procédure de mise à jour.

Pour la réactiver, il faut décommenter la tâche et définir ces variables dans
GitLab (Settings → CI/CD → Variables, de préférence masquées et protégées) :

| Variable | Contenu |
| --- | --- |
| `EC2_SSH_PRIVATE_KEY` | Clé privée SSH de déploiement, encodée en base64 |
| `EC2_HOST` | Adresse de l'instance (`3.221.63.3`) |
| `EC2_USER` | Utilisateur SSH de l'instance |
| `SERVER_PATH` | Chemin absolu du dossier `server` du clone sur l'instance |

## Base de données Supabase

Les migrations SQL se trouvent dans `server/supabase/migrations/` et sont
numérotées dans l'ordre d'application (`0001_…`, `0002_…`, etc.).

Elles ne sont **pas** appliquées automatiquement par le déploiement ni suivies
par la CLI Supabase. Chaque nouvelle migration doit être exécutée à la main,
dans l'ordre, dans l'éditeur SQL du projet Supabase, **avant** de déployer le
code du serveur qui en dépend. Voir aussi `docs/supabase-architecture.md`.

## Pipeline d'intégration continue

`.gitlab-ci.yml` s'exécute pour chaque merge request et chaque branche :

| Tâche | Image | Vérification |
| --- | --- | --- |
| `build_server` | `node:22` | `npm ci` puis `npm run build` dans `server` |
| `build_heavy_client` | `node:22` | `npm ci` puis `npm run build` dans `heavy_client` |
| `build_light_client` | `ghcr.io/adrianjagielak/flutter:stable` | `flutter pub get` puis `flutter build apk --debug` dans `light_client` |

## Configuration des clients

Les deux clients utilisent le serveur local pendant le développement et le
serveur de production lorsqu'ils sont compilés pour la production. L'URL et la
clé publique (`anon`) de Supabase sont les mêmes dans les deux modes.

### Client lourd Angular et Electron

Les commandes suivantes doivent être lancées depuis le dossier
`heavy_client`.

| Commande | Utilisation | URL du serveur |
| --- | --- | --- |
| `npm start` | Application Angular dans le navigateur en développement | `http://localhost:3000` |
| `npm run start:prod` | Application Angular dans le navigateur avec le serveur de production | `http://3.221.63.3:3000` |
| `npm run start:electron` | Application Electron en développement | `http://localhost:3000` |
| `npm run build -- --configuration=development` | Compilation Angular de développement | `http://localhost:3000` |
| `npm run build` | Compilation Angular de production | `http://3.221.63.3:3000` |
| `npm run build -- --configuration=production` | Compilation Angular de production explicite | `http://3.221.63.3:3000` |
| `npm run build:electron` | Création de l'exécutable Electron de production | `http://3.221.63.3:3000` |

Les adresses sont définies dans :

- `heavy_client/src/environments/environment.ts` pour le développement;
- `heavy_client/src/environments/environment.prod.ts` pour la production.

Angular remplace automatiquement le fichier de développement par celui de
production lors d'une compilation de production.

`npm run build:electron` produit un exécutable Windows x64 dans
`heavy_client/build/heavy-client-win32-x64/`. C'est ce dossier qui est
distribué aux utilisateurs.

### Client léger Flutter

Les commandes suivantes doivent être lancées depuis le dossier
`light_client`.

| Commande | Utilisation | URL du serveur |
| --- | --- | --- |
| `flutter run` sur un émulateur Android | Exécution de développement | `http://10.0.2.2:3000` |
| `flutter run` sur une autre plateforme | Exécution de développement | `http://localhost:3000` |
| `flutter build apk --debug` | APK Android de développement | `http://10.0.2.2:3000` |
| `flutter run --release` | Exécution de production sur un appareil connecté | `http://3.221.63.3:3000` |
| `flutter build apk --release` | APK Android de production | `http://3.221.63.3:3000` |

Sur une tablette ou un téléphone physique, `localhost` et `10.0.2.2` ne
désignent pas l'ordinateur de développement. Il faut fournir l'adresse IP de
l'ordinateur avec `SERVER_URL` :

```bash
flutter run --dart-define=SERVER_URL=http://ADRESSE_IP_DU_PC:3000
```

`SERVER_URL` remplace l'adresse par défaut dans tous les modes, y compris en
production. Par exemple :

```bash
flutter build apk --release \
  --dart-define=SERVER_URL=http://SERVEUR_PERSONNALISE:3000
```

La logique de sélection se trouve dans
`light_client/lib/shared/config/server_config.dart`.

L'APK de production est produit dans
`light_client/build/app/outputs/flutter-apk/app-release.apk`. Pour
l'installer sur une tablette branchée en USB :

```bash
flutter install --release
# ou
adb install -r build/app/outputs/flutter-apk/app-release.apk
```
