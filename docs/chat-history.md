# Historique de clavardage

Le serveur est l'unique source officielle des messages. Il valide l'accès au canal, résout
l'identité du compte, assigne l'identifiant et l'heure, enregistre le message dans PostgreSQL,
puis le diffuse. Les caches des clients ne sont jamais utilisés pour autoriser ou reconstruire
l'historique d'un autre appareil.

## Événements Socket.IO

### `sendMessage`

Requête `{ roomId, message: { content, ... } }`. Le socket doit appartenir au canal et, pour une
partie active, correspondre à un joueur. Le contenu vide ou de plus de 200 caractères est refusé.
Les champs d'identité transmis par le client ne sont pas considérés comme fiables. Seul
`sender_id` est conservé avec le message; le pseudonyme et l'avatar courants sont lus depuis
`profiles` lors de chaque consultation.

### `receiveMessage`

Diffusion `{ roomId, message }` après la sauvegarde. `message` contient notamment `id`, `senderId`,
`sender`, `senderAvatar`, `content`, `createdAt` et `time`. `id` permet aux clients de dédupliquer
un message présent à la fois dans une page d'historique et dans le flux direct.

### `getChatHistory`

Requête `{ roomId, beforeId?, visibilityVersion? }`. Sans curseur, le serveur retourne la page la plus récente. Avec
`beforeId`, il retourne la page antérieure. La taille serveur est de 100 messages. L'autorisation
est vérifiée à chaque page.

### `chatHistoryPage`

Réponse `{ roomId, messages, isFirstPage, hasMore, nextBeforeId?, visibilityVersion? }`. Les messages de la page sont
en ordre chronologique. Lorsque `hasMore` vaut `true`, le client demande automatiquement la page
`nextBeforeId`.

### `chatHistoryRejected`

Réponse `{ roomId }` lorsque le socket n'a pas accès au canal ou que la lecture persistante échoue.

### `leaveGameChatChannel`

Requête `roomId` envoyée en quittant la vue de résultats. Une partie encore active conserve son
canal. Lorsque la partie est terminée, le dernier participant qui quitte provoque la suppression du
canal `game`; la suppression en cascade efface son historique.

### `chatSenderDeleted`

Notification `{ userId }`. Les messages persistés ont déjà été anonymisés avec le pseudonyme
`[supprimé]`, sans avatar ni identifiant de compte. La notification met à jour les vues ouvertes.
La clé étrangère utilise `ON DELETE SET NULL`, ce qui conserve le contenu sans conserver le lien
vers le profil supprimé.

## Canaux utilisateur

Les canaux `user` réutilisent `chat_messages`, `getChatHistory` et la pagination existante. La
migration `0017_user_chat_channels.sql` relie propriétaires et membres aux profils et ajoute les
index de recherche. Le créateur est membre automatiquement; les adhésions sont restaurées après
authentification. Seul le créateur peut supprimer le canal, avec suppression en cascade de ses
membres et messages.

Événements : `listUserChatChannels`, `createUserChatChannel`, `joinUserChatChannel`,
`leaveUserChatChannel`, `deleteUserChatChannel`, `userChatChannels`, `userChatChannelChanged`,
`userChatChannelDeleted` et `userChatChannelRejected`.

## Base de données

La migration `0016_chat_history.sql` crée `chat_channels`, `chat_channel_members` et
`chat_messages`, ainsi que l'index `(channel_id, id desc)`. Les politiques RLS sont activées et
les clients `anon` et `authenticated` n'ont aucun accès direct; seul le serveur utilise la clé de
service. Le canal système `general` est créé par la migration.

## Masquage et démasquage lors d’un blocage

Appliquer `0019_current_block_chat_visibility.sql` après `0018_user_blocks.sql`.
L’historique et le flux direct utilisent les blocages actuellement actifs, dans les deux sens.
Un blocage masque tous les messages de l’autre compte, y compris les messages antérieurs au
blocage. Le déblocage les rend visibles à nouveau, sauf si un blocage réciproque reste actif.
Les messages restent enregistrés; aucune suppression n’est nécessaire pour les masquer.

À réception de `friendsChanged` avec `kind: 'blockingChanged'`, les clients effacent leurs
caches de messages et rechargent les canaux autorisés, sans effacer les brouillons. Le même
rafraîchissement s’applique après une reconnexion authentifiée. Chaque chargement porte une
`visibilityVersion`, recopiée par le serveur, pour ignorer les anciennes réponses qui pourraient
réintroduire des messages masqués. La fenêtre Electron détachée reçoit le nouvel état du client
principal.
