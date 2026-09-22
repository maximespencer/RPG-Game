# Clavardage et identité du compte

Le léger reprend le contrat du lourd : `joinGeneralChannel` transmet le JWT
Supabase, puis `generalChannelJoined` autorise l'envoi dans `general`.
`generalChannelJoinRejected`, une interruption ou une absence de réponse
désactivent l'envoi et affichent un message avec possibilité de réessayer.
Les reconnexions relisent le jeton actuel du SDK.

- **Général** : les messages utilisent le pseudonyme du compte connecté.
- **Partie** : le nom du personnage est conservé, comme dans le lourd.
- **Déconnexion ou perte de session** : fermeture du socket partagé,
  désabonnement des événements, retrait du chat et effacement des messages et
  brouillons. Un autre compte repart avec un chat vide.

`GeneralChatSession` relie `AuthState` au socket partagé. `ChatPanel` affiche les
messages filtrés par canal ; le panneau général demeure monté pendant la
navigation et les changements d'onglet. Quitter la liste des parties ne ferme
plus ce socket, dont la durée de vie dépend de la session authentifiée.

Le suivi de présence dédié `watchSession` reste en place. Le serveur compte
ensemble les sockets de présence et de chat ; les limites connues de
[`is_online`](auth-session-testing.md) subsistent. Aucun changement Supabase ou
de contrat serveur n'est requis. Les messages restent en mémoire, sans
chargement d'historique après une nouvelle connexion.

## Tests automatisés

Depuis `light_client` :

```sh
flutter test test/general_chat_session_test.dart test/chat_auth_test.dart test/widget_test.dart
flutter test
flutter analyze
```

Vérifie le JWT transmis, l'attente de confirmation, les refus et délais, la
reconnexion avec un jeton renouvelé, l'isolation des canaux, le nom de l'auteur,
les messages et brouillons entre deux comptes et les réponses tardives.
Ces tests simulent le socket et Supabase.

Les commandes de non-régression serveur et lourd se trouvent dans
[le guide d'authentification](auth-session-testing.md#commandes-de-validation).

## Essai entre léger et lourd

1. Lancer le serveur, puis connecter un compte différent dans chaque client.
2. Ouvrir Général et échanger un message dans les deux sens. Vérifier les
   pseudonymes, le contenu et l'absence de messages en double.
3. Naviguer dans le léger : les messages du général restent affichés. Dans une
   partie, vérifier la séparation des canaux et le nom du personnage.
4. Saisir un brouillon, se déconnecter, puis connecter un autre compte : aucun
   message ni brouillon précédent ne réapparaît.
5. Couper le réseau : l'envoi doit se désactiver après détection. Si le suivi de
   présence interrompt la session entière, le retour à l'entrée est attendu ;
   voir les [essais d'interruption](auth-interruption-testing.md).

Ces échanges réels nécessitent deux comptes et ne sont pas effectués par les tests simulés.
