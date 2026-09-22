# Authentification : écrans et navigation

`AuthState` distingue utilisateur déconnecté, connexion en cours et utilisateur
connecté. L'accueil attend une connexion complètement validée ; un événement
Supabase `signedIn` seul ne suffit pas, notamment pendant l'inscription.

L'accueil affiche le pseudonyme, l'avatar et la porte de déconnexion, en
conservant les actions de partie. La déconnexion efface l'identité et recrée
la navigation : Retour ne restaure aucune page du compte précédent. Les sessions
ne sont pas conservées après redémarrage de Flutter.

## Tests ciblés

Depuis `light_client` :

```sh
flutter test \
  test/auth_state_test.dart \
  test/widget_test.dart \
  test/supabase_initialization_test.dart \
  test/auth_pages_test.dart \
  test/auth_visual_test.dart
```

Vérifie les transitions d'état, les formulaires et leurs erreurs, le blocage
des soumissions répétées, l'affichage des avatars, les actions de l'accueil,
le changement de compte et la suppression des anciennes pages et boîtes de
dialogue. Les services sont simulés ; aucun compte réel n'est requis.

## Vérification dans l'émulateur

Utiliser un serveur à jour et un compte de test déconnecté des autres clients.

1. Au démarrage, vérifier « Se connecter » et « Créer un compte », sans accès
   aux actions de partie. Essayer de mauvais identifiants : une erreur apparaît.
2. Se connecter et vérifier le pseudonyme, l'avatar et les actions de partie.
3. Utiliser la porte, puis Retour : l'ancien accueil doit rester inaccessible.
4. Connecter un autre compte avec un avatar différent : ni les champs de
   connexion, ni l'identité, ni les pages du compte précédent ne doivent revenir.

Le passage en arrière-plan déconnecte également : voir
[fermeture et interruptions](auth-interruption-testing.md).
Le canal général utilise le pseudonyme du compte connecté. Son historique et
son brouillon sont effacés à la déconnexion ; voir les [tests du chat](chat-auth-testing.md).
La navigation protège l'interface ; les permissions réseau restent contrôlées
par le serveur et Supabase. Voir les [limites de session](auth-session-testing.md)
et les commandes de validation serveur/lourd.
