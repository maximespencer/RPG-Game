# Cas de test du Plan de tests logiciels

Chaque ID du document « Résultats de tests logiciels » (F-1, SEC-9, Q-C-4.3…) est une suite exécutable. Les tests
qui existaient déjà dans `server/`, `heavy_client/` et `light_client/` ne sont **pas réécrits** : `suites.mjs` les
associe à l'ID qu'ils couvrent. Les nouveaux tests couvrent ce que les tests unitaires ne voient pas : la sécurité,
l'intégrité, la performance et la charge, contre le vrai serveur et Supabase.

## Installation (une fois)

```bash
cd test-plan
npm install
cp .env.example .env     # puis remplir les trois comptes test_
```

Créer depuis un client trois comptes réservés aux tests (pseudonymes `test_a`, `test_b`, `test_c`) et mettre leurs
identifiants dans `.env`. Ces comptes ne doivent pas être ouverts dans un client pendant les tests (session unique).
Sans `.env`, les tests live sont marqués **Bloqué** au lieu d'échouer.

Pour les tests live, le serveur doit tourner : `cd server && npm start` (local, `API_URL=http://localhost:3000`) ou
l'instance EC2 (`API_URL=http://<ip>:3000`).

## Lancer

```bash
node run.mjs --date 2026-11-21     # tout ce qui est prévu ce jour-là
node run.mjs F-1 SEC-1             # des IDs précis
node run.mjs --type SEC            # un type : F, UI, DI, P, C, SEC, ER, Q
node run.mjs all
node run.mjs --list                # catalogue : date, parties, nom
node run.mjs --check               # vérifie que chaque fichier référencé existe
node run.mjs F-5 --only server     # une seule partie : server, heavy, electron, light, live, script, coverage
node run.mjs F-1 --dry             # affiche les commandes sans les lancer
```

Chaque exécution met à jour `results/resultats-<date>.md` : le tableau ID | Nom | Date | Statut | Action à copier
dans le document, plus les mesures relevées (délais, couverture) et le chemin du journal complet de chaque partie.

| Statut | Signification |
|---|---|
| Réussi | Toutes les parties automatisées passent |
| Réussi (auto) | Les parties automatisées passent ; il reste la grille manuelle indiquée dans Action |
| Manuel | Aucun test automatisé possible : remplir la grille indiquée |
| Bloqué | Tests live ignorés (configuration `.env` manquante) |
| Échoué | Au moins un test échoue : ouvrir une anomalie dans GitLab avec le journal |

## Contenu

| Dossier | Rôle | IDs |
|---|---|---|
| `suites.mjs` | Catalogue ID → date prévue + tests existants + tests live + grille manuelle | tous |
| `live/auth.test.mjs` | Routes protégées, jetons forgés, mauvais mot de passe, session unique, code de récupération | SEC-1, DI-1 |
| `live/rls.test.mjs` | Ce qu'un client modifié pourrait tenter directement dans Supabase (soldes, articles, amitiés, blocages, messages) | SEC-1, SEC-6, SEC-9, SEC-10 |
| `live/wallet.test.mjs` | Achat : prix exact, débit unique, achats simultanés, solde affiché en < 2 s, persistance | SEC-9, DI-9, P-9 |
| `live/maps.test.mjs` | Jeux privés / privés-partagés, duplication « _copie », mises à jour en < 2 s | SEC-3, DI-3, P-3 |
| `live/waiting-room.test.mjs` | Prix d'entrée, débit unique, remboursement, amis seulement, blocage, organisateur | SEC-2, SEC-2.3, DI-2.3, SEC-4, DI-4, P-2, P-4 |
| `live/friends.test.mjs` | Demandes, persistance, effets du blocage et de sa levée en < 2 s | DI-10, SEC-10, P-10 |
| `live/chat.test.mjs` | Historique, canaux utilisateurs, accès refusés, messages masqués par le blocage, latence | DI-6, SEC-6, SEC-10, P-6 |
| `live/profile.test.mjs` | Thème, langue, tutoriel, avatar, statistiques conservés après reconnexion | DI-7, DI-8, DI-11, Q-DI-4.2 |
| `live/performance.test.mjs` | Temps de réponse moyen < 500 ms, recherche de profil < 2 s | Q-P-4.1, Q-P-4.3 |
| `load/load.mjs` | Référence, puis 3 parties lancées + 5 messages/s ; écart ≤ 10 % | Q-C-4.2, Q-C-4.3 |
| `recovery/probe.mjs` | Sonde de disponibilité : pannes, MTTR, MTBF | Q-ER-4.2 |
| `recovery/snapshot.mjs` | Données de compte avant/après une panne | Q-ER-4.2, DI-5 |
| `manual/*.md` | Grilles manuelles : interfaces, utilisabilité, rendu client, cohérence en partie, pannes | UI-x, Q-UI-4.1, P-5, DI-5, Q-ER-4.2 |

## Effets sur les comptes de test

Les tests live remettent les comptes dans leur état de départ (amitiés, blocages, préférences, jeux dupliqués,
prix d'entrée remboursés). Deux exceptions volontaires : `wallet.test.mjs` **achète réellement** jusqu'à deux
articles, les moins chers, avec le premier compte (A, B puis C) qui en a encore un abordable à acheter (c'est ce qui prouve le débit exact et le débit unique), et `load.mjs` lance des parties qui se
terminent par abandon, ce qui peut changer les statistiques et le solde des comptes de test.
