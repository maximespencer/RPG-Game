# Résultats du 2026-11-20

| ID | Nom | Date d'exécution | Statut | Action |
|---|---|---|---|---|
| F-1 | S'authentifier : création de compte, choix d'avatar, connexion, récupération du mot de passe (3.3.1, 3.4.1, 3.11.1) | 2026-11-20 | Réussi | Aucune |
| UI-1 | S'authentifier : interfaces de création de compte, de connexion et de saisie du code de récupération | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/ui.md#ui-1 |
| DI-1 | S'authentifier : unicité du courriel et du pseudonyme, compte persisté correctement | 2026-11-20 | Réussi | Aucune |
| SEC-1 | S'authentifier : accès bloqué avant la connexion, mauvais mot de passe, session unique, code de récupération invalide, réutilisé ou expiré | 2026-11-20 | Réussi | Aucune |
| F-2 | Créer une partie : création, personnage, prix d'entrée (3.5.1, 3.5.6, 3.7.2) | 2026-11-20 | Réussi | Aucune |
| UI-2 | Créer une partie : formulaire du personnage, avatar non disponible, affichage du prix d'entrée | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/ui.md#ui-2 |
| DI-2 | Créer une partie : attributs du personnage persistés | 2026-11-20 | Réussi | Aucune |
| P-2 | Créer une partie : délai de mise à jour de la liste des parties (3.5.1.10) | 2026-11-20 | Réussi | Aucune |
| SEC-2 | Créer une partie : prix d'entrée limité au solde de l'organisateur | 2026-11-20 | Réussi | Aucune |
| F-2.3 | Salle d'attente : gestion par l'organisateur, gestion du prix d'entrée (3.5.2, 3.7.2) | 2026-11-20 | Réussi | Aucune |
| UI-2.3 | Salle d'attente : messages d'exclusion, d'annulation et d'abandon | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/ui.md#ui-23 |
| DI-2.3 | Salle d'attente : remboursements et statistiques restaurées (Drop-in) | 2026-11-20 | Réussi | Aucune |
| SEC-2.3 | Salle d'attente : prix d'entrée débité une seule fois | 2026-11-20 | Réussi | Aucune |
| F-3 | Administrer les jeux : création, gestion, visibilité, propriété et état (3.6.1, 3.6.2) | 2026-11-20 | Réussi | Aucune |
| UI-3 | Administrer les jeux : vue de gestion, conteneur d’objets, messages de validation, jeux affichés ou masqués | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/ui.md#ui-3 |
| DI-3 | Administrer les jeux : duplication, date de modification, sauvegarde sans effet sur les parties en cours | 2026-11-20 | Échoué | Anomalie à ouvrir dans GitLab (voir le journal) |
| P-3 | Administrer les jeux : délais de propagation des changements de jeux (3.6.2.25 à 3.6.2.28) | 2026-11-20 | Échoué | Anomalie à ouvrir dans GitLab (voir le journal) |
| SEC-3 | Administrer les jeux : jeux privés et privés-partagés protégés et masqués | 2026-11-20 | Échoué | Anomalie à ouvrir dans GitLab (voir le journal) |
| F-4 | Joindre une partie : liste, accès, paiement, parties « amis seulement », blocage (3.5.1, 3.7.2, 3.9.2, 3.9.3) | 2026-11-20 | Réussi | Aucune |
| UI-4 | Joindre une partie : informations de la liste des parties, confirmation du prix d'entrée | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/ui.md#ui-4 |
| DI-4 | Joindre une partie : débit du prix d'entrée enregistré correctement | 2026-11-20 | Réussi | Aucune |
| P-4 | Joindre une partie : temps d'accès et de chargement de la partie | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/performance.md#p-4 |
| SEC-4 | Joindre une partie : partie fermée aux non-amis et aux utilisateurs bloqués | 2026-11-20 | Réussi | Aucune |
| F-5 | Jouer une partie : déplacements, interactions, combat, fin de partie, tours (3.5.3, 3.5.4, 3.5.5, 3.5.7) | 2026-11-20 | Réussi | Aucune |
| UI-5 | Jouer une partie : vue de jeu, tuiles accessibles, choix de posture, notification de tour, écran de résultats | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/ui.md#ui-5 |
| DI-5 | Jouer une partie : statistiques de fin de partie exactes, état partagé cohérent entre les clients | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/integrite.md#di-5 |
| P-5 | Jouer une partie : temps de réponse des actions de jeu et propagation aux autres clients | 2026-11-20 | Manuel | remplir manual/performance.md#p-5 |
| F-6 | Clavarder : clavardage intégré et fenêtré, canaux, historique (3.1.1, 3.1.2, 3.2.1 à 3.2.3) | 2026-11-20 | Réussi | Aucune |
| UI-6 | Clavarder : boîte accessible partout et en jeu, filtre et changement de canal | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/ui.md#ui-6 |
| DI-6 | Clavarder : création et suppression des canaux, historique, messages reçus depuis la dernière connexion | 2026-11-20 | Réussi | Aucune |
| P-6 | Clavarder : délai de livraison des messages | 2026-11-20 | Réussi | Aucune |
| SEC-6 | Clavarder : canal général protégé, canal de partie fermé aux personnes extérieures, messages d'un utilisateur bloqué | 2026-11-20 | Réussi | Aucune |
| F-7 | Consulter le profil : paramètres, statistiques, avatar prédéfini, téléversé ou capturé (3.3.2, 3.4.1 à 3.4.3) | 2026-11-20 | Réussi | Aucune |
| UI-7 | Consulter le profil : vue des paramètres, affichage des statistiques et de l'avatar | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/ui.md#ui-7 |
| DI-7 | Consulter le profil : modifications enregistrées, statistiques exactes, avatar persisté | 2026-11-20 | Réussi | Aucune |
| F-8 | Personnaliser l'application : thème et langue (3.8.1, 3.8.2) | 2026-11-20 | Réussi | Aucune |
| UI-8 | Personnaliser l'application : thème et langue appliqués partout, langue choisie avant la connexion | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/ui.md#ui-8 |
| DI-8 | Personnaliser l'application : persistance des configurations entre les sessions | 2026-11-20 | Réussi | Aucune |
| F-9 | Monnaie virtuelle : gains, dépenses, boutique, achats, cagnotte (3.7.1, 3.7.2) | 2026-11-20 | Réussi | Aucune |
| UI-9 | Monnaie virtuelle : affichage du solde, des prix et des articles déjà possédés | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/ui.md#ui-9 |
| DI-9 | Monnaie virtuelle : transactions liées au compte, débits, remboursements, partage de la cagnotte | 2026-11-20 | Réussi | Aucune |
| P-9 | Monnaie virtuelle : délais des opérations sur le solde et des achats (3.7.1.10, 3.7.1.21) | 2026-11-20 | Réussi | Aucune |
| SEC-9 | Monnaie virtuelle : achat refusé si le solde est insuffisant ou l'article déjà possédé, soldes modifiables seulement par le serveur | 2026-11-20 | Réussi | Aucune |
| F-10 | Système d'amis : demandes, recherche de profils, parties « amis seulement », blocage (3.9.1 à 3.9.3) | 2026-11-20 | Réussi | Aucune |
| UI-10 | Système d'amis : demandes reçues pendant la déconnexion, avertissement de blocage, liste des utilisateurs bloqués | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/ui.md#ui-10 |
| DI-10 | Système d'amis : liste d'amis sauvegardée, blocage conservé entre les sessions | 2026-11-20 | Réussi | Aucune |
| P-10 | Système d'amis : délais de recherche de profils et d'effet du blocage (3.9.1.3, 3.9.3.11, 3.9.3.14) | 2026-11-20 | Réussi | Aucune |
| SEC-10 | Système d'amis : effets du blocage sur la recherche, les parties et les messages | 2026-11-20 | Réussi | Aucune |
| F-11 | Tutoriel du client léger (3.10.1) | 2026-11-20 | Échoué | Anomalie à ouvrir dans GitLab (voir le journal) |
| UI-11 | Tutoriel : étapes, texte, images et navigation | 2026-11-20 | Échoué | Anomalie à ouvrir dans GitLab (voir le journal) |
| DI-11 | Tutoriel : progression conservée | 2026-11-20 | Réussi | Aucune |
| Q-UI-4.1 | Utilisabilité : essais auprès de 5 participants, actions en 4 clics au plus, équivalents tactiles | 2026-11-20 | Manuel | remplir manual/utilisabilite.md |
| Q-P-4.1 | Utilisabilité : temps de réponse perçu (4.1.2) | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/performance.md#q-p-41 |
| Q-C-4.2 | Fiabilité sous charge (4.2.2) | 2026-11-20 | Réussi | Aucune |
| Q-DI-4.2 | Fiabilité : intégrité des données (4.2.3, 4.2.4) | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/integrite.md#di-5 |
| Q-ER-4.2 | Fiabilité : échec et récupération, MTTR, MTBF, disponibilité, déconnexion à la fermeture (4.2.1, 4.2.4 à 4.2.7, 3.3.1.15) | 2026-11-20 | Manuel | remplir manual/recuperation.md |
| Q-P-4.3 | Performance : temps de réponse (4.3.1 à 4.3.3) | 2026-11-20 | Réussi (auto) | Partie manuelle : remplir manual/performance.md#p-5 |
| Q-C-4.3 | Performance sous charge : plus de 2 parties actives, 5 messages par seconde, RAM et CPU du serveur (4.3.4 à 4.3.7) | 2026-11-20 | Réussi | Aucune |
| Q-F-4.4 | Maintenabilité : couverture des tests et pipeline (4.4.3, 4.4.4) | 2026-11-20 | Réussi | Aucune |

## Détails

### F-1 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-1-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-1-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\F-1-light.log

### UI-1 (14 h 22 min 04 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\UI-1-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\UI-1-light.log
- manuel : test-plan/manual/ui.md#ui-1

### DI-1 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-1-server.log
- live : fail — journal : test-plan\results\logs\2026-11-20\DI-1-live.log

### SEC-1 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\SEC-1-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\SEC-1-heavy.log
- live : pass — journal : test-plan\results\logs\2026-11-20\SEC-1-live.log

### F-2 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-2-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-2-heavy.log
- light : fail — journal : test-plan\results\logs\2026-11-20\F-2-light.log

### UI-2 (14 h 22 min 04 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\UI-2-heavy.log
- light : fail — journal : test-plan\results\logs\2026-11-20\UI-2-light.log
- manuel : test-plan/manual/ui.md#ui-2

### DI-2 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-2-server.log
- light : pass — journal : test-plan\results\logs\2026-11-20\DI-2-light.log

### P-2 (14 h 22 min 04 s)
- live : pass — journal : test-plan\results\logs\2026-11-20\P-2-live.log
  - P-2 nouvelle partie visible dans la liste (3.5.1.10) : 783 ms
  - P-4 temps pour rejoindre une partie : 471 ms

### SEC-2 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\SEC-2-server.log
- live : pass — journal : test-plan\results\logs\2026-11-20\SEC-2-live.log

### F-2.3 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-2_3-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-2_3-heavy.log
- light : fail — journal : test-plan\results\logs\2026-11-20\F-2_3-light.log

### UI-2.3 (14 h 22 min 04 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\UI-2_3-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\UI-2_3-light.log
- manuel : test-plan/manual/ui.md#ui-23

### DI-2.3 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-2_3-server.log
- live : fail — journal : test-plan\results\logs\2026-11-20\DI-2_3-live.log

### SEC-2.3 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\SEC-2_3-server.log
- live : fail — journal : test-plan\results\logs\2026-11-20\SEC-2_3-live.log

### F-3 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-3-server.log
- heavy : fail — journal : test-plan\results\logs\2026-11-20\F-3-heavy.log

### UI-3 (14 h 22 min 04 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\UI-3-heavy.log
- manuel : test-plan/manual/ui.md#ui-3

### DI-3 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-3-server.log
- live : fail — journal : test-plan\results\logs\2026-11-20\DI-3-live.log

### P-3 (14 h 22 min 04 s)
- live : fail — journal : test-plan\results\logs\2026-11-20\P-3-live.log

### SEC-3 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\SEC-3-server.log
- live : fail — journal : test-plan\results\logs\2026-11-20\SEC-3-live.log

### F-4 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-4-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-4-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\F-4-light.log

### UI-4 (14 h 22 min 04 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\UI-4-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\UI-4-light.log
- manuel : test-plan/manual/ui.md#ui-4

### DI-4 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-4-server.log
- live : fail — journal : test-plan\results\logs\2026-11-20\DI-4-live.log

### P-4 (14 h 22 min 04 s)
- live : fail — journal : test-plan\results\logs\2026-11-20\P-4-live.log
- manuel : test-plan/manual/performance.md#p-4

### SEC-4 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\SEC-4-server.log
- live : fail — journal : test-plan\results\logs\2026-11-20\SEC-4-live.log

### F-5 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-5-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-5-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\F-5-light.log

### UI-5 (14 h 22 min 04 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\UI-5-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\UI-5-light.log
- manuel : test-plan/manual/ui.md#ui-5

### DI-5 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-5-server.log
- manuel : test-plan/manual/integrite.md#di-5

### P-5 (14 h 22 min 04 s)
- manuel : test-plan/manual/performance.md#p-5

### F-6 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-6-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-6-heavy.log
- electron : fail — journal : test-plan\results\logs\2026-11-20\F-6-electron.log
- light : pass — journal : test-plan\results\logs\2026-11-20\F-6-light.log

### UI-6 (14 h 22 min 04 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\UI-6-heavy.log
- electron : pass — journal : test-plan\results\logs\2026-11-20\UI-6-electron.log
- light : pass — journal : test-plan\results\logs\2026-11-20\UI-6-light.log
- manuel : test-plan/manual/ui.md#ui-6

### DI-6 (14 h 22 min 04 s)
- live : pass — journal : test-plan\results\logs\2026-11-20\DI-6-live.log

### P-6 (14 h 22 min 04 s)
- live : pass — journal : test-plan\results\logs\2026-11-20\P-6-live.log
  - P-6 latence du clavardage : moyenne 235 ms, p95 302 ms, max 346 ms (n=30)

### SEC-6 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\SEC-6-server.log
- light : pass — journal : test-plan\results\logs\2026-11-20\SEC-6-light.log
- live : pass — journal : test-plan\results\logs\2026-11-20\SEC-6-live.log

### F-7 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-7-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-7-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\F-7-light.log

### UI-7 (14 h 22 min 04 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\UI-7-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\UI-7-light.log
- manuel : test-plan/manual/ui.md#ui-7

### DI-7 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-7-server.log
- live : pass — journal : test-plan\results\logs\2026-11-20\DI-7-live.log

### F-8 (14 h 22 min 04 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-8-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\F-8-light.log

### UI-8 (14 h 22 min 04 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\UI-8-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\UI-8-light.log
- manuel : test-plan/manual/ui.md#ui-8

### DI-8 (14 h 22 min 04 s)
- live : pass — journal : test-plan\results\logs\2026-11-20\DI-8-live.log

### F-9 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-9-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-9-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\F-9-light.log

### UI-9 (14 h 22 min 04 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\UI-9-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\UI-9-light.log
- manuel : test-plan/manual/ui.md#ui-9

### DI-9 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-9-server.log
- live : pass (1 test(s) ignoré(s), voir le journal) — journal : test-plan\results\logs\2026-11-20\DI-9-live.log

### P-9 (14 h 22 min 04 s)
- live : blocked (tests live ignorés : configurer test-plan/.env) — journal : test-plan\results\logs\2026-11-20\P-9-live.log

### SEC-9 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\SEC-9-server.log
- live : pass (3 test(s) ignoré(s), voir le journal) — journal : test-plan\results\logs\2026-11-20\SEC-9-live.log

### F-10 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-10-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-10-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\F-10-light.log

### UI-10 (14 h 22 min 04 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\UI-10-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\UI-10-light.log
- manuel : test-plan/manual/ui.md#ui-10

### DI-10 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-10-server.log
- live : pass — journal : test-plan\results\logs\2026-11-20\DI-10-live.log
  - P-10 demande d’amitié reçue (3.9.1.3) : 277 ms
  - P-10 effets du blocage appliqués (3.9.3.11) : 516 ms

### P-10 (14 h 22 min 04 s)
- live : pass — journal : test-plan\results\logs\2026-11-20\P-10-live.log
  - P-10 demande d’amitié reçue (3.9.1.3) : 235 ms
  - P-10 effets du blocage appliqués (3.9.3.11) : 507 ms
  - P-10 levée du blocage appliquée (3.9.3.14) : 376 ms

### SEC-10 (14 h 22 min 04 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\SEC-10-server.log
- live : pass — journal : test-plan\results\logs\2026-11-20\SEC-10-live.log
  - P-10 effets du blocage appliqués (3.9.3.11) : 617 ms

### F-11 (14 h 22 min 04 s)
- light : fail — journal : test-plan\results\logs\2026-11-20\F-11-light.log

### UI-11 (14 h 22 min 04 s)
- light : fail — journal : test-plan\results\logs\2026-11-20\UI-11-light.log
- manuel : test-plan/manual/ui.md#ui-11

### DI-11 (14 h 22 min 04 s)
- light : pass — journal : test-plan\results\logs\2026-11-20\DI-11-light.log
- live : pass — journal : test-plan\results\logs\2026-11-20\DI-11-live.log

### Q-UI-4.1 (14 h 22 min 04 s)
- manuel : test-plan/manual/utilisabilite.md

### Q-P-4.1 (14 h 22 min 04 s)
- live : pass — journal : test-plan\results\logs\2026-11-20\Q-P-4_1-live.log
  - Q-P-4.1 consulter le solde : moyenne 139 ms, p95 196 ms
  - Q-P-4.1 liste d’amis : moyenne 164 ms, p95 490 ms
  - Q-P-4.1 jeux jouables : moyenne 221 ms, p95 308 ms
  - Q-P-4.1 vue de gestion des jeux : moyenne 139 ms, p95 152 ms
  - Q-P-4.1 statistiques : moyenne 118 ms, p95 125 ms
  - Q-P-4.1 recherche de profil : moyenne 264 ms, p95 294 ms
  - Q-P-4.1 toutes actions : moyenne 174 ms, p95 294 ms (n=120)
- manuel : test-plan/manual/performance.md#q-p-41

### Q-C-4.2 (14 h 22 min 04 s)
- script : pass — journal : test-plan\results\logs\2026-11-20\Q-C-4_2-script.log
  - REST (4.2.2, 4.3.7)    réf. médiane  153 ms  charge médiane  154 ms  (moy. 175 ms → 181 ms)  écart 0.9 %  OK
  - Clavardage (4.3.4)     réf. médiane  163 ms  charge médiane  174 ms  (moy. 164 ms → 178 ms)  écart 7.0 %  OK
  - Fenêtre à consulter dans CloudWatch (RAM < 50 %, CPU < 50 %, 4.3.5–4.3.6) :
  - du 2026-11-20T19:14:08.519Z au 2026-11-20T19:15:20.044Z

### Q-DI-4.2 (14 h 22 min 04 s)
- live : pass — journal : test-plan\results\logs\2026-11-20\Q-DI-4_2-live.log
- manuel : test-plan/manual/integrite.md#di-5

### Q-ER-4.2 (14 h 22 min 04 s)
- manuel : test-plan/manual/recuperation.md

### Q-P-4.3 (14 h 22 min 04 s)
- live : pass — journal : test-plan\results\logs\2026-11-20\Q-P-4_3-live.log
  - Q-P-4.3 recherche de profil (4.3.2) : moyenne 283 ms, max 379 ms
- manuel : test-plan/manual/performance.md#p-5

### Q-C-4.3 (14 h 22 min 04 s)
- script : pass — journal : test-plan\results\logs\2026-11-20\Q-C-4_2-script.log
  - REST (4.2.2, 4.3.7)    réf. médiane  153 ms  charge médiane  154 ms  (moy. 175 ms → 181 ms)  écart 0.9 %  OK
  - Clavardage (4.3.4)     réf. médiane  163 ms  charge médiane  174 ms  (moy. 164 ms → 178 ms)  écart 7.0 %  OK
  - Fenêtre à consulter dans CloudWatch (RAM < 50 %, CPU < 50 %, 4.3.5–4.3.6) :
  - du 2026-11-20T19:14:08.519Z au 2026-11-20T19:15:20.044Z

### Q-F-4.4 (14 h 22 min 04 s)
- coverage : pass
  - couverture server : 88.3 % (cible 80 %)
  - couverture heavy : 93.7 % (cible 50 %)
  - couverture light : 81.3 % (cible 50 %)

### DI-1 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-1-server.log
- live : pass — journal : test-plan\results\logs\2026-11-20\DI-1-live.log

### F-2 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-2-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-2-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\F-2-light.log

### UI-2 (14 h 40 min 10 s)
- heavy : pass — journal : test-plan\results\logs\2026-11-20\UI-2-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\UI-2-light.log
- manuel : test-plan/manual/ui.md#ui-2

### F-2.3 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-2_3-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-2_3-heavy.log
- light : pass — journal : test-plan\results\logs\2026-11-20\F-2_3-light.log

### DI-2.3 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-2_3-server.log
- live : pass — journal : test-plan\results\logs\2026-11-20\DI-2_3-live.log
  - P-2 nouvelle partie visible dans la liste (3.5.1.10) : 1065 ms
  - P-4 temps pour rejoindre une partie : 513 ms

### SEC-2.3 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\SEC-2_3-server.log
- live : pass — journal : test-plan\results\logs\2026-11-20\SEC-2_3-live.log
  - P-2 nouvelle partie visible dans la liste (3.5.1.10) : 731 ms
  - P-4 temps pour rejoindre une partie : 429 ms

### F-3 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-3-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-3-heavy.log

### DI-3 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-3-server.log
- live : fail — journal : test-plan\results\logs\2026-11-20\DI-3-live.log
  - P-3 avis de changement reçu par un autre client : 200 ms
  - P-3 nouveau jeu visible dans la vue de gestion (3.6.2.25) : 461 ms
  - P-3 jeu supprimé retiré chez un autre utilisateur (3.6.2.27) : 322 ms

### P-3 (14 h 40 min 10 s)
- live : fail — journal : test-plan\results\logs\2026-11-20\P-3-live.log
  - P-3 avis de changement reçu par un autre client : 145 ms
  - P-3 nouveau jeu visible dans la vue de gestion (3.6.2.25) : 308 ms
  - P-3 jeu supprimé retiré chez un autre utilisateur (3.6.2.27) : 305 ms

### SEC-3 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\SEC-3-server.log
- live : fail — journal : test-plan\results\logs\2026-11-20\SEC-3-live.log

### DI-4 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-4-server.log
- live : pass — journal : test-plan\results\logs\2026-11-20\DI-4-live.log
  - P-2 nouvelle partie visible dans la liste (3.5.1.10) : 858 ms
  - P-4 temps pour rejoindre une partie : 394 ms

### P-4 (14 h 40 min 10 s)
- live : pass — journal : test-plan\results\logs\2026-11-20\P-4-live.log
  - P-2 nouvelle partie visible dans la liste (3.5.1.10) : 643 ms
  - P-4 temps pour rejoindre une partie : 422 ms
- manuel : test-plan/manual/performance.md#p-4

### SEC-4 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\SEC-4-server.log
- live : pass — journal : test-plan\results\logs\2026-11-20\SEC-4-live.log

### F-6 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\F-6-server.log
- heavy : pass — journal : test-plan\results\logs\2026-11-20\F-6-heavy.log
- electron : pass — journal : test-plan\results\logs\2026-11-20\F-6-electron.log
- light : pass — journal : test-plan\results\logs\2026-11-20\F-6-light.log

### P-9 (14 h 40 min 10 s)
- live : pass — journal : test-plan\results\logs\2026-11-20\P-9-live.log
  - P-9 délai de mise à jour du solde (3.7.1.21) : 228 ms

### SEC-9 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\SEC-9-server.log
- live : pass (1 test(s) ignoré(s), voir le journal) — journal : test-plan\results\logs\2026-11-20\SEC-9-live.log
  - P-9 délai de mise à jour du solde (3.7.1.21) : 260 ms

### DI-9 (14 h 40 min 10 s)
- server : pass — journal : test-plan\results\logs\2026-11-20\DI-9-server.log
- live : pass — journal : test-plan\results\logs\2026-11-20\DI-9-live.log
  - P-9 délai de mise à jour du solde (3.7.1.21) : 225 ms
