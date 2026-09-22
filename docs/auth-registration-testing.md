# Inscription : comportement et tests

Flutter reprend les règles du lourd : courriel valide, pseudonyme de 3 à
15 caractères, mot de passe de 8 à 72 caractères avec majuscule, minuscule,
chiffre et caractère spécial, confirmation identique et choix parmi 12 avatars.

`AuthService.register()` vérifie les disponibilités, crée le compte Supabase
et insère son profil (`id`, `username`, `avatar`). La présence n'est pas écrite :
`is_online` est calculé à partir du bail de session. Le chemin d'avatar reste compatible
avec le lourd (`assets/images/avatarN.webp`). L'inscription ferme sa session
temporaire puis ramène au formulaire de connexion ; elle n'ouvre pas l'accueil.

Si la création du profil échoue, le service tente de supprimer le nouveau compte
via `DELETE /api/auth/delete-account`. Un échec de cette compensation ou une
réponse réseau perdue peut laisser un compte incomplet (`accountMayExist`).
Le parcours nécessite une session retournée par Supabase à l'inscription ;
la reprise après confirmation de courriel n'est pas implémentée.

## Tests ciblés

Depuis `light_client` :

```sh
flutter test test/registration_rules_test.dart test/registration_service_test.dart test/auth_pages_test.dart
```

Vérifie les règles, les doublons, le profil créé hors ligne, la fermeture de
session, les créations partielles et leur compensation, ainsi que le formulaire
et la protection contre les soumissions répétées. Aucun compte réel n'est créé.

Depuis `server`, pour la suppression compensatoire :

```sh
npm test -- --runInBand app/controllers/auth/auth.controller.spec.ts app/services/auth/auth.service.spec.ts
```

## Vérification entre clients

Avec un compte de test dédié et le même projet Supabase : créer le compte dans
Flutter, vérifier le retour à la connexion, puis se connecter dans le lourd.
Le pseudonyme et l'avatar doivent correspondre. Après déconnexion, une nouvelle
inscription avec le même courriel ou pseudonyme doit signaler le doublon.
Cet essai utilise réellement Supabase et n'est pas effectué par les tests simulés.

Les [règles du bail de session](auth-session-testing.md#présence-et-bail-de-session)
s'appliquent une fois connecté. Les commandes générales, dont les tests du lourd, figurent
également dans ce document.
