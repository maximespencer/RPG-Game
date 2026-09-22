# Configuration des serveurs des clients

Les deux clients utilisent le serveur local pendant le développement et le
serveur de production lorsqu'ils sont compilés pour la production.

## Client lourd Angular et Electron

Les commandes suivantes doivent être lancées depuis le dossier
`heavy_client`.

| Commande | Utilisation | URL du serveur |
| --- | --- | --- |
| `npm start` | Application Angular dans le navigateur en développement | `http://localhost:3000` |
| `npm run start:prod` | Application Angular dans le navigateur avec le serveur de production | `http://ec2-54-87-25-166.compute-1.amazonaws.com:3000` |
| `npm run start:electron` | Application Electron en développement | `http://localhost:3000` |
| `npm run build -- --configuration=development` | Compilation Angular de développement | `http://localhost:3000` |
| `npm run build` | Compilation Angular de production | `http://ec2-54-87-25-166.compute-1.amazonaws.com:3000` |
| `npm run build -- --configuration=production` | Compilation Angular de production explicite | `http://ec2-54-87-25-166.compute-1.amazonaws.com:3000` |
| `npm run build:electron` | Création de l'exécutable Electron de production | `http://ec2-54-87-25-166.compute-1.amazonaws.com:3000` |

Les adresses sont définies dans :

- `heavy_client/src/environments/environment.ts` pour le développement;
- `heavy_client/src/environments/environment.prod.ts` pour la production.

Angular remplace automatiquement le fichier de développement par celui de
production lors d'une compilation de production.

## Client léger Flutter

Les commandes suivantes doivent être lancées depuis le dossier
`light_client`.

| Commande | Utilisation | URL du serveur |
| --- | --- | --- |
| `flutter run` sur un émulateur Android | Exécution de développement | `http://10.0.2.2:3000` |
| `flutter run` sur une autre plateforme | Exécution de développement | `http://localhost:3000` |
| `flutter build apk --debug` | APK Android de développement | `http://10.0.2.2:3000` |
| `flutter run --release` | Exécution de production sur un appareil connecté | `http://ec2-54-87-25-166.compute-1.amazonaws.com:3000` |
| `flutter build apk --release` | APK Android de production | `http://ec2-54-87-25-166.compute-1.amazonaws.com:3000` |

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
