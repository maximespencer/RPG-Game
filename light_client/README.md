# Invasion — client Flutter

Le `light_client` est la version Flutter d'Invasion destinée principalement
aux tablettes Android. Il reprend le parcours de préparation d'une partie du
`heavy_client`, sans inclure le gameplay pour le moment.

## Fonctionnalités disponibles

- Page d'accueil et navigation.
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

- Flutter compatible avec Dart 3.13 ou une version plus récente.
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

## Parcours disponibles

### Créer une partie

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
- `lib/features/home` : accueil et navigation.
- `lib/features/creation` : cartes visibles et création d'une partie.
- `lib/features/join` : liste et jointure des parties accessibles.
- `lib/features/character` : formulaire et création du joueur.
- `lib/features/waiting` : salle d'attente et gestion des joueurs.
- `lib/shared/config` : configuration de l'adresse du serveur.
- `lib/shared/network` : connexion et événements Socket.IO partagés.
- `lib/shared/theme` : couleurs et thème Flutter.
- `lib/shared/widgets` : arrière-plan, en-tête, alertes et dialogues communs.
- `assets` : avatars, arrière-plans et images des boutons.
- `test` : tests unitaires et tests de widgets.

## Dépendances principales

- `http` : requêtes REST vers le serveur.
- `socket_io_client` : communication en temps réel.
- `google_fonts` : polices utilisées par l'interface.

## Vérification

```powershell
flutter analyze
flutter test
flutter build apk --debug
flutter build apk --release
```

## Limites actuelles

- Le gameplay n'est pas encore intégré au `light_client`.
- Le bouton `Démarrer la partie` reste désactivé.
- La zone de clavardage est présente visuellement, mais sa communication n'est
  pas encore intégrée.
