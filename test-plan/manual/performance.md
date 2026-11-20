# Mesures de performance côté client (P-4, P-5, Q-P-4.1, Q-P-4.3)

`node run.mjs --date 2026-11-23` mesure automatiquement la part serveur (REST, socket.io). Cette grille couvre ce qui
dépend du rendu des clients : Chrome DevTools sur le client lourd (Ctrl+Maj+I dans Electron), Flutter DevTools sur
la tablette. Noter le réseau utilisé (débit mesuré avec un test de vitesse) : __________

<a id="p-4"></a>
## P-4 / Q-P-4.3 (4.3.3) — Chargement de la partie < 4 s

Mesure : du clic sur « Lancer la partie » (organisateur) jusqu'à l'affichage complet de la carte (tuiles, objets,
joueurs) chez chaque joueur. DevTools → onglet Performance → Enregistrer, lancer, arrêter quand la carte est complète ;
lire le délai entre l'événement de clic et la dernière image peinte. Sur la tablette : vidéo à 60 i/s, compter les images.

| Essai | Jeu (taille) | Lourd (s) | Léger (s) |
|---|---|---|---|
| 1 | 10 × 10 | | |
| 2 | 15 × 15 | | |
| 3 | 20 × 20 | | |
| 4 | 20 × 20 | | |
| 5 | 20 × 20 | | |

Critère : chaque mesure < 4 s.

<a id="p-5"></a>
## P-5 / Q-P-4.3 (4.3.1) — Actions de jeu répercutées chez tous en < 300 ms dans 95 % des cas

Deux clients (lourd + léger, ou deux lourds) dans la même partie, horloges synchronisées (NTP Windows / Android).
Dans DevTools → Network → WS, noter l'heure d'émission de l'action (déplacement, combat, porte) chez le joueur
actif et l'heure de réception de l'événement correspondant chez l'autre joueur. Faire 20 actions.

| # | Action | Émission (hh:mm:ss.mmm) | Réception (hh:mm:ss.mmm) | Délai (ms) |
|---|---|---|---|---|
| 1 | | | | |
| … | | | | |
| 20 | | | | |

Critère : au moins 19 délais sur 20 sous 300 ms.

<a id="q-p-41"></a>
## Q-P-4.1 (4.1.2) — Réaction moyenne < 500 ms

DevTools → Performance : 10 clics (menus, boutons), 5 déplacements et 5 soumissions de formulaire ; pour chacun, noter
le délai entre l'entrée et la première image qui montre la réaction. Moyenne : __________ ms (critère < 500 ms).
La part serveur est mesurée automatiquement par le test live `[Q-P-4.1]`.
