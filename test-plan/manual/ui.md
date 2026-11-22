# Tests d'interface usager (UI-x) — vérification manuelle

Les tests de widgets/composants associés à chaque UI-x tournent avec `node run.mjs UI-x`. Cette grille couvre ce
qu'un test automatisé ne voit pas : le parcours réel sur les deux clients (plan, section 3.1.2).

**Comment remplir** : pour chaque ligne, exécuter l'étape sur le client lourd (Windows 11, 1920 × 1080) et sur la
tablette (Galaxy Tab S6 Lite). Inscrire ✅, ❌ (+ numéro d'anomalie GitLab) ou s.o. Un UI-x est « Réussi » si
toutes ses lignes sont ✅ ou s.o.

Testeur : __________ Date : __________ Version (commit) : __________

<a id="ui-1"></a>
## UI-1 — S'authentifier (3.3.1.1, 3.3.1.2, 3.4.1.3 à 3.4.1.7, 3.11.1.3, 3.11.1.13, 3.11.1.14)

| # | Étape | Résultat attendu | Lourd | Léger |
|---|---|---|---|---|
| 1 | Ouvrir l'application sans être connecté | Seules les vues de connexion/création de compte sont accessibles | | |
| 2 | Ouvrir « Créer un compte » | Champs courriel, pseudonyme, mot de passe, choix d'avatar ; liste de critères du mot de passe | | |
| 3 | Saisir un mot de passe faible | Les critères non respectés sont signalés, la création est bloquée | | |
| 4 | Créer le compte `test_ui_<date>` | Connexion automatique ; avatar affiché à côté du pseudonyme dans l'en-tête | | |
| 5 | Se déconnecter puis se connecter avec un mauvais mot de passe | Message d'erreur clair, aucun accès | | |
| 6 | « Mot de passe oublié » → saisir le courriel | Vue de saisie du code à 6 chiffres | | |
| 7 | Saisir un code erroné | Message d'erreur (3.11.1.14), on reste sur la vue | | |
| 8 | Saisir le bon code puis un nouveau mot de passe | Redirection vers la connexion (3.11.1.13) | | |

<a id="ui-2"></a>
## UI-2 — Créer une partie (3.5.6.1, 3.5.6.15, 3.7.2.4)

| # | Étape | Résultat attendu | Lourd | Léger |
|---|---|---|---|---|
| 1 | Menu principal → Créer une partie | Liste des jeux (publics, privés-partagés, les siens) avec aperçu | | |
| 2 | Choisir un jeu | Formulaire du personnage : avatars, bonus +2 (vie/rapidité), dé (attaque/défense) | | |
| 3 | Définir un prix d'entrée > solde | Refus avec message | | |
| 4 | Définir un prix d'entrée valide et créer | Arrivée dans la salle d'attente, solde diminué | | |
| 5 | Un 2ᵉ joueur ouvre le formulaire de la même partie | L'avatar déjà pris est grisé / non sélectionnable (3.5.6.15) | | |

<a id="ui-23"></a>
## UI-2.3 — Salle d'attente (3.5.2.22, 3.5.2.25, 3.5.2.27)

| # | Étape | Résultat attendu | Lourd | Léger |
|---|---|---|---|---|
| 1 | L'organisateur exclut un joueur | Le joueur exclu voit un message d'exclusion et revient au menu | | |
| 2 | L'organisateur quitte la salle | Les autres voient un message d'annulation | | |
| 3 | Un joueur abandonne une partie en cours | Les autres voient un message d'abandon | | |

<a id="ui-3"></a>
## UI-3 — Administrer les jeux (3.6.1.2 à 3.6.1.7, 3.6.1.66 à 3.6.1.69, 3.6.1.82, 3.6.2.15 à 3.6.2.21, 3.6.2.24)

| # | Étape | Résultat attendu | Lourd | Léger |
|---|---|---|---|---|
| 1 | Ouvrir la vue de gestion | Jeux publics + les siens ; nom, mode, taille, aperçu, date, état, propriétaire | | s.o. |
| 2 | Créer un jeu, placer des objets | Conteneur d'objets avec quantités restantes | | s.o. |
| 3 | Sauvegarder un jeu invalide | Messages de validation précis (points de départ, accessibilité, etc.) | | s.o. |
| 4 | Changer l'état d'un de ses jeux (public / privé / privé-partagé) | Badge d'état mis à jour | | s.o. |
| 5 | Avec un 2ᵉ compte : jeux privés et privés-partagés de l'autre | Absents de la vue de gestion ; privés-partagés présents à la création de partie | | |

<a id="ui-4"></a>
## UI-4 — Joindre une partie (3.5.1.1 à 3.5.1.5, 3.7.2.4 à 3.7.2.6)

| # | Étape | Résultat attendu | Lourd | Léger |
|---|---|---|---|---|
| 1 | Ouvrir la liste des parties | Jeu, mode, nombre de joueurs, organisateur, prix d'entrée, accès (amis seulement) | | |
| 2 | Choisir une partie payante | Le prix est affiché avant d'entrer ; boutons Confirmer et Annuler | | |
| 3 | Annuler | Aucun débit, retour à la liste | | |
| 4 | Confirmer | Entrée dans la salle d'attente, solde diminué | | |

<a id="ui-5"></a>
## UI-5 — Jouer une partie (3.5.3.2 à 3.5.3.13, 3.5.3.35, 3.5.3.36, 3.5.3.48 à 3.5.3.50, 3.5.4.3, 3.5.4.4, 3.5.5.1, 3.5.7.2)

| # | Étape | Résultat attendu | Lourd | Léger |
|---|---|---|---|---|
| 1 | Entrer en jeu | Carte, joueurs, tour actif, minuterie, points de mouvement, inventaire | | |
| 2 | Début de son tour | Notification de changement de tour | | |
| 3 | Pendant son tour | Tuiles accessibles mises en évidence | | |
| 4 | Consulter une tuile (clic droit / appui long) | Information de la tuile et de son contenu | | |
| 5 | Engager un combat | Choix de la posture (attaque/évasion), détails du combat | | |
| 6 | Fin de partie | Écran de résultats avec statistiques | | |

<a id="ui-6"></a>
## UI-6 — Clavarder (3.1.1.1 à 3.1.1.3, 3.1.2, 3.2.2.3, 3.2.2.6)

| # | Étape | Résultat attendu | Lourd | Léger |
|---|---|---|---|---|
| 1 | Vérifier la boîte de clavardage dans chaque vue, y compris en jeu | Toujours accessible | | |
| 2 | Client lourd : détacher la boîte en fenêtre, puis la réintégrer | Les messages restent synchronisés | | s.o. |
| 3 | Filtrer la liste des canaux par nom | Seuls les canaux correspondants s'affichent | | |
| 4 | Changer de canal | L'historique du canal choisi s'affiche | | |

<a id="ui-7"></a>
## UI-7 — Consulter le profil (3.3.2.1, 3.3.2.1.6 à 3.3.2.1.10, 3.4.2.1, 3.4.3.1)

| # | Étape | Résultat attendu | Lourd | Léger |
|---|---|---|---|---|
| 1 | Ouvrir les paramètres du compte | Pseudonyme, courriel, avatar, statistiques (parties jouées, gagnées, durée moyenne) | | |
| 2 | Téléverser une image comme avatar | Nouvel avatar affiché partout | | s.o. |
| 3 | Prendre une photo avec la caméra comme avatar | Nouvel avatar affiché partout | s.o. | |

<a id="ui-8"></a>
## UI-8 — Personnaliser l'application (3.8.1.2, 3.8.1.6, 3.8.1.9)

| # | Étape | Résultat attendu | Lourd | Léger |
|---|---|---|---|---|
| 1 | Changer de thème | Appliqué à toutes les vues, y compris le jeu et la fenêtre de clavardage | | |
| 2 | Changer de langue | Tous les textes traduits, y compris les messages du serveur | | |
| 3 | Se déconnecter, choisir la langue sur l'écran de connexion | La langue est appliquée avant la connexion | | |

<a id="ui-9"></a>
## UI-9 — Monnaie virtuelle (3.7.1.2, 3.7.1.3, 3.7.1.15, 3.7.1.19)

| # | Étape | Résultat attendu | Lourd | Léger |
|---|---|---|---|---|
| 1 | Menu principal | Solde visible | | |
| 2 | Ouvrir la boutique | Prix de chaque article ; articles possédés marqués « possédé » et non achetables | | |

<a id="ui-10"></a>
## UI-10 — Système d'amis (3.9.1.2, 3.9.3.5 à 3.9.3.7, 3.9.3.12)

| # | Étape | Résultat attendu | Lourd | Léger |
|---|---|---|---|---|
| 1 | Envoyer une demande à un compte déconnecté, puis le connecter | La demande est présentée à la connexion | | |
| 2 | Entrer dans une salle d'attente où se trouve un utilisateur bloqué | Avertissement avec choix Entrer ou Refuser | | |
| 3 | Ouvrir la liste des utilisateurs bloqués | Tous les utilisateurs bloqués avec le bouton Débloquer | | |

<a id="ui-11"></a>
## UI-11 — Tutoriel (3.10.1.9 à 3.10.1.13) — client léger seulement

| # | Étape | Résultat attendu | Léger |
|---|---|---|---|
| 1 | Première connexion d'un nouveau compte | Le tutoriel démarre | |
| 2 | Parcourir les étapes | Chaque étape a un texte et une image ; Suivant, Précédent et Quitter fonctionnent | |

## Exigences 4.1.3 et 4.1.4 (à relever pendant la grille)

| Action fréquente (4.1.3) | Clics / appuis depuis le menu principal (≤ 4) | Lourd | Léger |
|---|---|---|---|
| Envoyer un message | | | |
| Rejoindre une partie | | | |
| Consulter son solde | | | |

| Action souris/clavier du client lourd (4.1.4) | Équivalent tactile (≤ 2 gestes) | OK ? |
|---|---|---|
| Clic droit sur une tuile (information) | Appui long | |
| Déplacement (clic) | Appui | |
