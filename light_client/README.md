# Invasion — client Flutter

## Exécution

Depuis `light_client` :

```powershell
flutter pub get
flutter run
```

Le serveur doit écouter sur le port 3000. L'émulateur Android utilise
`http://10.0.2.2:3000`; les autres plateformes utilisent `http://localhost:3000`.
Sur tablette physique, préciser l'adresse du PC accessible sur le réseau :

```powershell
flutter run --dart-define=SERVER_URL=http://ADRESSE_DU_PC:3000
```

## Structure

- `lib/app` : configuration de l'application.
- `lib/features/home` : accueil et navigation.
- `lib/features/creation` : cartes visibles, modèle et requête HTTP.
- `lib/features/character` : formulaire et logique locale du personnage.
- `lib/features/join` : écran vide de jointure.
- `lib/shared` : thème, fond et bandeau avec notification.

Création charge les cartes via `GET /api/maps/visible`.
Le formulaire de personnage reste local : Enregistrer est désactivé.
La jointure et les mises à jour automatiques par socket ne sont pas encore branchées.

## Vérification

```powershell
flutter analyze
flutter test
```
