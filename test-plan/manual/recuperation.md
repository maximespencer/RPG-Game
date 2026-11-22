# Q-ER-4.2 — Échec et récupération (SRS 3.3.1.15, 4.2.1, 4.2.4 à 4.2.7)

Responsable : Eliass Dawiss. À faire hors des heures où l'équipe utilise le serveur (plan, section 3.1.7).

## Outils

- `node recovery/probe.mjs` : à laisser tourner **pendant toute la séance**. Il note chaque panne et calcule à la fin
  (Ctrl+C) la disponibilité, le MTTR et le MTBF sur la période observée. Journal dans `recovery/logs/`.
- `node recovery/snapshot.mjs save` / `compare` : capture les données des comptes de test avant une panne et les
  compare après le redémarrage (4.2.4).
- Disponibilité sur toute la période d'évaluation (4.2.1, 4.2.6) : CloudWatch, métrique `StatusCheckFailed` de
  l'instance EC2 et le journal de pm2 (`pm2 logs server`, `pm2 describe server` → nombre de redémarrages).

## Scénarios

| # | Panne provoquée | Étapes | Résultat attendu | Temps de rétablissement | OK ? |
|---|---|---|---|---|---|
| 1 | Arrêt brusque du serveur pendant une salle d'attente | `snapshot save` ; créer une partie payante avec 2 joueurs ; sur l'EC2 `pm2 stop server` (ou `kill -9`) ; `pm2 start server` | Les clients affichent un message clair et permettent de se reconnecter ; `snapshot compare` : soldes cohérents (prix d'entrée remboursé ou jamais perdu) | | |
| 2 | Arrêt brusque pendant une partie | Partie à 2 joueurs en cours ; `kill -9` ; redémarrer | Message clair, retour au menu, comptes intacts | | |
| 3 | Arrêt après la validation du formulaire de personnage (4.2.5) | Valider le formulaire ; `kill -9` ; redémarrer ; revenir à la partie | L'avatar et les attributs n'ont pas à être ressaisis | | |
| 4 | Arrêt pendant un achat | Lancer un achat et arrêter le serveur au même moment | `snapshot compare` : soit l'achat est complet (article + débit), soit rien n'a changé | | |
| 5 | Coupure réseau d'un client | Wi-Fi coupé / mode avion sur la tablette pendant 30 s, puis rétabli | Message de perte de connexion ; reconnexion sans perte de données | | |
| 6 | Fermeture forcée du client (3.3.1.15) | Gestionnaire des tâches → fin de tâche sur le client lourd ; fermer l'application depuis les applications récentes sur la tablette | Le compte apparaît hors ligne pour ses amis en ≤ 10 s ; on peut se reconnecter tout de suite ailleurs | | |
| 7 | Service externe inaccessible | Sur un poste de test, bloquer `*.supabase.co` (fichier hosts) ou couper l'accès réseau de MongoDB Atlas pour l'IP de l'EC2 | Message d'erreur clair, pas de plantage du serveur ; tout revient quand le service revient | | |

## Calcul

- MTTR (4.2.7) : moyenne des temps de rétablissement des scénarios 1 à 4 (relevés par la sonde) → **< 30 min**.
- Disponibilité (4.2.1) et MTBF (4.2.6) : sur la période d'évaluation (du __________ au __________), à partir de
  CloudWatch et de pm2. Préciser la période dans le rapport, comme le demande le plan.

Q-ER-4.2 est **Réussi** si les 7 scénarios sont OK, MTTR < 30 min, disponibilité ≥ 99 % et MTBF ≥ 168 h sur la période.
