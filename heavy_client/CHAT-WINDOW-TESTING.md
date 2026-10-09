# Clavardage intégré et fenêtré

## Fonctionnement et architecture

Le tiroir démarre intégré et replié. « Détacher » ouvre une seule fenêtre Electron indépendante ; le tiroir et sa poignée disparaissent seulement quand cette fenêtre est prête. La croix native et « Réintégrer » réouvrent le tiroir. Dans le navigateur, l'action de détachement est absente.

- `ChatSessionService` est l'unique propriétaire de l'état et des abonnements aux messages, dans la fenêtre principale. Il utilise les services Socket.IO/authentification existants. Les messages proviennent uniquement de l'écho du serveur.
- `ChatboxStateService` conserve l'historique reçu en mémoire et dans le `sessionStorage` de la fenêtre principale. Le stockage est associé à l'identifiant du compte. Les brouillons et le canal sélectionné restent en mémoire dans le service de session.
- `ChatBoxComponent` et `ChatPanelComponent` affichent cet état et émettent les actions. Ils n'injectent aucun service de connexion.
- `ChatWindowService`, `ElectronChatBridgeService` et `electron/chat-window.js` gèrent le mode d'affichage et le relais IPC. `ChatWindowMirrorService` réapplique les frappes non acquittées pour éviter qu'une réponse IPC ancienne écrase une saisie plus récente.
- Le preload choisit un composant racine distinct pour la fenêtre externe. Elle ne démarre ni le routeur principal, ni Supabase, ni Socket.IO. Sa partition Chromium est séparée et non persistante. Aucun jeton d'authentification ne traverse le pont.
- Les expéditeurs IPC sont contrôlés par fenêtre, frame principale et URL locale ; les actions sont limitées et validées. `nodeIntegration: false`, `contextIsolation: true` et le sandbox Electron sont conservés. Les callbacks du preload ne reçoivent jamais l'objet événement Electron et leurs abonnements sont supprimables. Voir les recommandations officielles [IPC](https://www.electronjs.org/docs/latest/tutorial/ipc) et [sécurité](https://www.electronjs.org/docs/latest/tutorial/security).

Le contexte est celui de la fenêtre principale : Général dans les menus et la création de personnage ; Général + Partie en attente, en jeu et aux statistiques. Le bloc distinct des statistiques a été supprimé et les tableaux occupent la largeur libérée. Journal reste désactivé.

Une sortie de la salle/discussion, une expulsion ou une terminaison de partie par abandon retire immédiatement le canal Partie et efface son historique/brouillon. Une fin normale de partie conserve la discussion sur les statistiques. Les actions provenant d'un ancien canal/compte sont rejetées, même si le même identifiant de salle est réutilisé. La déconnexion efface l'état du compte et ferme la fenêtre externe. Le rechargement ou la fermeture de la fenêtre principale ferme aussi le clavardage externe.

La fermeture native attend l'action de réintégration après les dernières frappes ; après 2 secondes sans réponse, elle ferme quand même la fenêtre. Après un plantage du renderer, seules les données déjà relayées à la fenêtre principale peuvent être conservées.

### Plein écran de la fenêtre principale

Le chat détaché reste une fenêtre de 440 × 660 au départ, déplaçable et redimensionnable, sans maximisation ni plein écran propre. `electron/chat-window-presentation.js` gère uniquement sa présentation native et retire ses écouteurs à la fermeture. Aucun changement aux connexions, à l'authentification ou au relais IPC n'est nécessaire.

- **Windows :** fenêtre classique, au-dessus du jeu pendant le plein écran uniquement si le jeu ou le chat a le focus. Passer à une autre application retire cette priorité ; revenir au jeu la rétablit.
- **macOS :** panneau Electron indépendant (`type: 'panel'`), capable de rester dans l'espace du jeu en plein écran sans transformer le processus de l'application ni retirer son icône du Dock. Electron impose à ces panneaux tous les espaces ; le panneau est donc masqué quand ni le jeu ni le chat n'a le focus, même hors plein écran, puis réaffiché sans voler le focus au retour. Voir le [comportement natif du panneau dans Electron 44](https://github.com/electron/electron/blob/v44.3.0/shell/browser/ui/cocoa/electron_ns_panel.mm).

Une brève temporisation à la perte du focus évite de masquer le panneau pendant un clic entre le jeu et le chat. Une minimisation manuelle du chat est respectée. Le détachement fonctionne avant comme après l'entrée en plein écran.

## Vérifications automatisées

Depuis `heavy_client` :

```sh
npm test -- --watch=false --browsers=ChromeHeadless --include='src/app/services/chat*/**/*.spec.ts' --include='src/app/components/chat*/**/*.spec.ts' --include=src/app/services/active-game-room/active-game-room.service.spec.ts --include=src/app/services/general-chat-session/general-chat-session.service.spec.ts --include=src/app/services/electron-bridge/electron-bridge.service.spec.ts --include=src/app/pages/stats-page/stats-page.component.spec.ts --include=src/app/pages/app/app.component.spec.ts
npm run test:electron
npm run build -- --configuration=development --base-href ./index.html
npm run test:electron:smoke
```

Pour vérifier également les transitions natives de plein écran et de focus, avec des fenêtres **visibles** :

```sh
npm run test:electron:smoke -- --fullscreen
```

Ce test entre en plein écran, détache le chat, vérifie sa taille et sa priorité, active une troisième fenêtre Electron, revient au jeu, quitte puis réactive le plein écran. Il poursuit ensuite les vérifications de clavardage habituelles. Il ne remplace pas un essai de Cmd+Tab/Alt+Tab vers une autre application ni une validation sur un autre système.

Si l'environnement définit `ELECTRON_RUN_AS_NODE`, le retirer avant le test natif (macOS/Linux : `env -u ELECTRON_RUN_AS_NODE npm run test:electron:smoke`).

Les tests Angular couvrent les brouillons, les canaux, le nettoyage, les actions obsolètes, les acquittements, le repli intégré et Journal. Les tests Node utilisent des fenêtres simulées pour vérifier les permissions IPC et le cycle de vie. Le test natif utilise réellement Electron et le bundle Angular de développement avec un profil temporaire, des fenêtres cachées, des messages fictifs et les requêtes réseau bloquées. Il vérifie détachement, réception de l'état, saisie suivie d'une fermeture native, réouverture, envoi unique via le propriétaire, changements de contexte, réintégration explicite, déconnexion, fermeture du parent et absence de requêtes Supabase/Socket.IO de la fenêtre détachée.

Ces tests ne constituent pas une partie complète avec deux comptes ni une validation du paquet Windows.

## Vérifier le plein écran dans l'application Electron

1. Quitter complètement l'ancienne instance (Cmd+Q sur Mac), puis lancer `npm run start:electron` depuis `heavy_client`. Les changements du processus Electron nécessitent ce redémarrage.
2. Se connecter, ouvrir le tiroir et écrire un brouillon. Mettre **la fenêtre principale** en plein écran : bouton vert sur macOS ; F11 ou le menu View/Affichage → Toggle Full Screen/Plein écran sur Windows.
3. Cliquer sur **Détacher**. Le jeu doit rester en plein écran, le tiroir disparaître et le chat apparaître dans une petite fenêtre. Vérifier qu'il est possible de la déplacer/redimensionner et de saisir un message.
4. Cliquer dans le jeu puis dans le chat : le chat doit rester visible et utilisable au-dessus du jeu. Vérifier les messages dans les deux sens avec un deuxième client connecté.
5. Passer à une autre application avec Cmd+Tab/Alt+Tab. Sur Mac, le chat se masque ; sur Windows, il ne doit plus rester imposé au-dessus de l'autre application. Revenir au jeu : le chat redevient visible au-dessus du jeu, avec le brouillon conservé. Vérifier aussi un changement d'espace macOS et un second écran si disponible.
6. Quitter le plein écran de la principale, puis y revenir avec le chat déjà détaché. En mode normal, le chat n'est plus forcé au premier plan ; sur Mac, il se masque toujours lors du passage à une autre application. Minimiser volontairement le chat puis cliquer dans le jeu : il ne doit pas se restaurer tout seul.
7. Fermer le chat avec sa croix : le tiroir revient, sans déconnexion ni perte du brouillon. Détacher à nouveau et utiliser **Réintégrer**. Vérifier également la déconnexion et la fermeture de la principale avec le chat détaché.
8. Refaire ces étapes sur **Windows 11**, idéalement avec le paquet produit par `npm run build:electron`. Les simulations Node de Windows et l'exécution native macOS ne valident pas le comportement réel de Windows.

## Procédure manuelle avec deux clients

Préparer un serveur accessible, une carte jouable et deux comptes distincts A et B. Utiliser A dans Electron (`npm run start:electron`) et B dans le client léger, ou dans un navigateur avec le client lourd pour les étapes de jeu que le léger ne permet pas encore. Ne pas lancer deux instances Electron partageant le même profil : le verrou existant l'interdit.

1. **Menus et général.** Connecter A et B. Ouvrir le tiroir de A, envoyer un message dans chaque sens et vérifier une seule apparition par destinataire. Écrire un brouillon sur A, détacher, vérifier le brouillon et l'historique. Vérifier que le tiroir et sa poignée ont disparu de la fenêtre principale.
2. **Navigation et fenêtre unique.** Garder le chat détaché et naviguer entre accueil, choix de carte, compte et création de personnage : Général seul. Continuer à échanger. Déplacer et redimensionner la fenêtre externe, minimiser la principale et vérifier la réception. Répéter les détachements/réintégrations : aucune seconde fenêtre ni doublon de message.
3. **Salle d'attente.** Créer/rejoindre la même salle avec A et B. Vérifier que Partie apparaît aussi dans la fenêtre détachée de A. Envoyer dans les deux canaux. Écrire un brouillon différent dans chacun, sélectionner Partie, fermer la fenêtre avec sa croix : le tiroir revient ouvert sur Partie et les deux brouillons sont conservés. Refaire avec « Réintégrer », puis rouvrir la fenêtre externe.
4. **Confidentialité.** Faire quitter la salle à B tout en restant connecté au général. Un message Partie de A ne doit plus apparaître chez B ; Général doit continuer à fonctionner. Faire rejoindre B pour la suite.
5. **Partie et statistiques.** Démarrer une partie selon les règles existantes. Vérifier la conservation des messages/brouillons entre attente et jeu. Terminer normalement (mode classique : trois combats gagnés par un joueur) ; sur les statistiques, vérifier le tiroir unique Général / Partie et l'absence de bloc de chat supplémentaire. Continuer à discuter en Partie. Journal reste désactivé dans les deux modes.
6. **Sortie et expulsion.** Quitter les statistiques vers les menus : retour à Général, état de Partie effacé. Dans une nouvelle salle, détacher le chat du participant et l'expulser depuis l'organisateur : Partie disparaît dès l'expulsion, sans attendre la fermeture de l'alerte. Le général et son brouillon restent utilisables. Vérifier aussi le départ de l'organisateur.
7. **Dernière frappe et fermeture.** Taper rapidement puis fermer immédiatement la fenêtre externe : le dernier caractère apparaît dans le brouillon réintégré. Fermer uniquement le chat doit laisser A connecté et visible chez B.
8. **Déconnexion et compte suivant.** Détacher, conserver des messages/brouillons dans les deux canaux, puis déconnecter A : fermeture immédiate du chat externe. Reconnecter un autre compte dans la principale : aucun ancien message ni brouillon. Répéter une connexion/déconnexion pour rechercher des abonnements accumulés.
9. **Fermeture de l'application.** Avec le chat détaché, fermer la principale, puis refaire avec Quitter l'application : aucune fenêtre orpheline. Vérifier aussi F5 sur la principale : le chat externe se ferme et le mode intégré est restauré.
10. **Navigateur et Windows.** Dans `npm start`, vérifier l'absence du bouton Détacher et le fonctionnement du chat intégré. Refaire les fermetures/réouvertures et redimensionnements sur le client Electron Windows packagé.
