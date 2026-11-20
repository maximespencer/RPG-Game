# Intégrité des données en partie (DI-5, Q-DI-4.2 / 4.2.3)

<a id="di-5"></a>
## DI-5 — État partagé identique chez tous les clients, statistiques de fin de partie exactes

Montage : une partie à 3 joueurs (client lourd, tablette, émulateur Android 14 à 2000 × 1200), comptes `test_`.

| # | Moment | Vérification sur les 3 clients | OK ? |
|---|---|---|---|
| 1 | Début de partie | Même position de chaque joueur, mêmes PV, même joueur actif | |
| 2 | Après 3 déplacements | Positions identiques | |
| 3 | Pendant et après un combat | PV identiques après le combat ; les détails ne sont visibles que pour les combattants (exception prévue par 4.2.3) | |
| 4 | Ramassage d'un objet / du drapeau (CTF) | Inventaire et porteur du drapeau identiques | |
| 5 | Un joueur quitte (Drop-out) puis revient (Drop-in) | Ses statistiques sont restaurées (3.5.2.12, 3.5.2.13, 3.5.2.16, 3.5.2.17) | |
| 6 | Fin de partie | Écran de statistiques identique (tours, durée, combats, victoires, PV perdus/infligés, objets, tuiles visitées) | |
| 7 | Après la partie | Dans Supabase (table `user_game_statistics`), `games_played` +1 pour chaque joueur présent, `games_won` +1 pour le gagnant | |
| 8 | Après la partie | Le solde de chaque joueur a reçu le prix de victoire ou de consolation et sa part de la cagnotte (3.7.2.10 à 3.7.2.18) | |

Noter, avant la partie, le solde et les statistiques de chaque compte (`node recovery/snapshot.mjs save` le fait pour
TEST_A, TEST_B et TEST_C), puis comparer après.
