# Authentification : tests et limites connues

La connexion et l'inscription utilisent directement Supabase. NestJS assure
la suppression des comptes et la libération différée de la présence. Flutter
attend la réservation `claim_session`, la confirmation serveur `watchSession`
et le profil avant d'ouvrir l'accueil. Aucune migration Supabase n'est requise.

Le canal général du léger est relié à l'authentification : le socket de chat
rejoint `general` avec le JWT Supabase et les messages utilisent le pseudonyme
du compte. Le canal de partie conserve le nom du personnage, comme dans le lourd.
La déconnexion ferme le socket partagé et efface messages et brouillons.
Voir les [tests du clavardage authentifié](chat-auth-testing.md).

## Commandes de validation

Installer les dépendances de chaque projet avant de lancer les commandes.
Les tests automatisés ci-dessous utilisent des données simulées ; ils ne
créent ni ne suppriment de comptes dans le Supabase partagé. Le test réseau
Supabase de Flutter est désactivé par défaut.

### Client léger — depuis `light_client`

```sh
flutter test
flutter analyze
```

Couvre les services, les règles d'inscription, l'état d'authentification,
les écrans, la navigation et les interruptions. Les commandes ciblées figurent
dans les documents [inscription](auth-registration-testing.md),
[navigation](auth-navigation-testing.md) et [interruptions](auth-interruption-testing.md).

### Serveur — depuis `server`

```sh
npm test -- --runInBand \
  app/services/auth/auth.service.spec.ts \
  app/controllers/auth/auth.controller.spec.ts \
  app/gateway/chatbox/chatbox.gateway.spec.ts
```

Vérifie la validation des jetons, la suppression autorisée, le suivi des sockets
et la libération de `is_online` après déconnexion.

### Client lourd — depuis `heavy_client`

À exécuter pour vérifier la compatibilité des sessions et du suivi serveur
partagés avec le léger. Chrome doit être disponible pour `ChromeHeadless`.

```sh
npm test -- --watch=false --browsers=ChromeHeadless \
  --include=src/app/services/supabase/supabase.service.spec.ts \
  --include=src/app/services/auth-state/auth-state.service.spec.ts \
  --include=src/app/pages/login-page/login-page.component.spec.ts \
  --include=src/app/services/general-chat-session/general-chat-session.service.spec.ts
```

Vérifie notamment qu'une connexion refusée ne libère pas le compte déjà actif,
que la déconnexion reste locale à la session et que les réponses tardives ne
rétablissent pas une ancienne identité.

## Mises en garde sur `is_online`

- `is_online` est un booléen, sans identifiant de session propriétaire. Une
  libération ancienne ou différée peut donc affecter une connexion plus récente.
- Un JWT valide et un profil en ligne ne prouvent pas que ce JWT possède la
  réservation. Le suivi serveur reste fondé sur l'identifiant du compte.
- Une réponse de réservation perdue, un arrêt avant l'identification du socket,
  une panne pendant la libération ou un redémarrage serveur peuvent laisser
  `is_online = true`. La récupération persistante n'est pas implémentée.
- Le nettoyage différé nécessite un serveur actif pouvant joindre Supabase.
  Le compte peut rester temporairement refusé pendant le délai de détection.
  Voir les [délais et essais d'interruption](auth-interruption-testing.md).

Pour un essai entre deux clients à jour : connecter A, vérifier que B est
refusé avec le même compte, puis déconnecter A. Attendre la fin du nettoyage
serveur avant de reconnecter B. Les tests simulés ne valident pas les RPC,
permissions et réglages effectivement déployés sur Supabase.
