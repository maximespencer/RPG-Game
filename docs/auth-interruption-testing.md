# Authentification : fermeture et interruptions

**Démarrer NestJS avec la version de cette branche.** Flutter attend la
confirmation `watchSession` du serveur avant d'ouvrir l'accueil. Il utilise
`SERVER_URL` (`http://10.0.2.2:3000` par défaut dans l'émulateur Android).
Le socket dédié réutilise le nettoyage serveur existant, sans joindre le
clavardage. Un second socket, partagé avec les parties, rejoint le canal général
avec le JWT et est fermé dès la déconnexion. Le serveur comptabilise les deux
sockets : le délai de grâce commence après la disparition du dernier.

## Comportement et délais

| Situation | Comportement |
|---|---|
| Porte de sortie, arrière-plan (`paused`) ou fermeture signalée (`detached`) | Tentative de déconnexion, effacement de l'identité et retour à l'entrée. |
| Simple perte de focus (`inactive`) | Session conservée. |
| Perte détectée du socket | Accès fermé ; une nouvelle connexion explicite est nécessaire. |
| Processus tué sans callback Flutter | Le serveur détecte la perte du socket et tente de libérer le compte. |

**Mettre l'application en arrière-plan déconnecte le compte**, y compris via
Accueil Android ou le verrouillage lorsqu'ils provoquent `paused`.

Le délai de grâce est de **5 secondes après la détection de la déconnexion du
dernier socket identifié**. Une coupure silencieuse peut demander environ
**25 secondes** avec les délais Engine.IO actuels (10 s + 10 s + 5 s), plus la
requête Supabase. Ces délais sont fixés une seule fois dans
`server/app/adapters/presence-io.adapter.ts` : placés sur un
`@WebSocketGateway()`, ils seraient ignorés, car Nest construit le serveur
socket.io partagé avec les options du premier gateway créé. Ce délai suppose un serveur actif et Supabase joignable.
Les temporisateurs ne survivent pas à un redémarrage serveur ; les autres
[règles du bail de session](auth-session-testing.md#présence-et-bail-de-session)
restent applicables.

## Tests ciblés

Depuis `light_client` :

```sh
flutter test test/session_presence_test.dart test/auth_service_test.dart test/widget_test.dart
```

Vérifie la confirmation serveur obligatoire, les refus et délais dépassés,
les réponses tardives, la perte du socket, la fermeture pendant une connexion
et le retour à l'entrée après passage en arrière-plan.

Depuis `server` :

```sh
npm test -- --runInBand app/services/session-presence app/gateway/presence app/gateway/chatbox app/services/auth/auth.service.spec.ts
```

Vérifie les jetons, le délai de grâce, les sockets multiples lourd/léger et
l'absence de jointure au clavardage pour `watchSession`. Les commandes générales
et les tests du lourd figurent dans le [guide de validation](auth-session-testing.md).

## Vérification réelle sur Android 14

Les tests simulés ne prouvent pas le comportement d'un arrêt forcé réel.
La validation sur Android 14 reste à effectuer. Vérifier que
`adb shell getprop ro.build.version.sdk` retourne `34`, puis utiliser un compte
de test déconnecté ailleurs et un serveur qui reste actif.

- **Sortie et arrière-plan** : tester la porte, puis Accueil Android et le retour
  à l'application. Vérifier l'entrée, l'absence de retour vers l'ancien accueil
  et que le profil repasse hors ligne (`is_online` calculé = `false`) après nettoyage.
- **Fermeture complète** : après connexion, balayer l'application dans les tâches
  récentes ; refaire l'essai avec la commande ci-dessous pour un arrêt forcé.
- **Perte réseau** : couper le réseau de l'émulateur en gardant l'application au
  premier plan et le serveur connecté. Attendre la détection, puis rétablir le réseau.

```sh
adb shell am force-stop com.example.flutter_application_1
```

Après chaque interruption, attendre la libération et reconnecter le même compte
dans le léger ou le lourd. Un refus « déjà connecté » avant la fin du délai est
attendu. Pour éviter la course connue du booléen pendant ces essais, attendre
la fin du nettoyage différé avant de réutiliser le compte.
