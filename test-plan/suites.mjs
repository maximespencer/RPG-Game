// Catalogue des cas de test du plan (tableaux 2 et 3) : pour chaque ID, la date prévue au document
// « Résultats de tests logiciels » et les tests qui le couvrent.
//
//   server : specs Jest du serveur (chemins relatifs à server/app/)
//   heavy  : specs Karma du client lourd (relatifs à heavy_client/src/app/)
//   electron : tests node:test du processus Electron (relatifs à heavy_client/electron/)
//   light  : tests Flutter du client léger (relatifs à light_client/test/)
//   live   : tests contre le vrai serveur, sélectionnés par l'étiquette [ID] dans leur nom (test-plan/live/)
//   script : commande à lancer depuis test-plan/ (charge, couverture)
//   manual : section de la grille manuelle à remplir (test-plan/manual/)
//
// Les tests existants ne sont pas réécrits : ils sont seulement associés à l'ID qu'ils couvrent.

const AUTH_SERVER = [
    'services/auth/auth.service.spec.ts',
    'controllers/auth/auth.controller.spec.ts',
    'guards/supabase-auth.guard.spec.ts',
    'services/password-reset/password-reset.service.spec.ts',
    'controllers/password-reset/password-reset.controller.spec.ts',
    'services/mailer/mailer.service.spec.ts',
    'services/session-presence/session-presence.service.spec.ts',
    'gateway/presence/presence.gateway.spec.ts',
    'adapters/presence-io.adapter.spec.ts',
];

const GAME_SERVER = [
    'gateway/game/game.gateway.spec.ts',
    'services/game/game.service.spec.ts',
    'gateway/action/action.gateway.spec.ts',
    'services/action/action.service.spec.ts',
    'gateway/movement/movement.gateway.spec.ts',
    'gateway/combat/combat.gateway.spec.ts',
    'services/combat/combat.service.spec.ts',
    'services/combat-coordinator/combat-coordinator.service.spec.ts',
    'services/combat-state/combat-state.service.spec.ts',
    'services/combat-timer/combat-timer.service.spec.ts',
    'gateway/turn/turn.gateway.spec.ts',
    'services/turn/turn.service.spec.ts',
    'services/timer/timer.service.spec.ts',
    'services/interaction/interaction.service.spec.ts',
    'services/flag-transfer/flag-transfer.service.spec.ts',
    'gateway/stats/stats.gateway.spec.ts',
    'services/stats-handler/stats-handler.service.spec.ts',
    'services/stats-state/stats-state.service.spec.ts',
    'gateway/virtual-player/virtual-player.gateway.spec.ts',
    'services/virtual-player/virtual-player.service.spec.ts',
    'services/virtual-player-turn/virtual-player-turn.service.spec.ts',
    'services/virtual-player-movement/virtual-player-movement.service.spec.ts',
    'services/virtual-player-utilities/virtual-player-utilities.service.spec.ts',
    'services/aggressive-virtual-player/aggressive-virtual-player.service.spec.ts',
    'services/defensive-virtual-player/defensive-virtual-player.service.spec.ts',
    'services/game-ai/game-ai.service.spec.ts',
    'services/virtual-player-services/movement-helper/movement-helper.service.spec.ts',
    'services/virtual-player-services/movement-simulation/movement-simulation.service.spec.ts',
    'services/virtual-player-services/path-finder/path-finder.service.spec.ts',
];

const GAME_HEAVY = [
    'pages/game-page/game-page.component.spec.ts',
    'components/board/board.component.spec.ts',
    'components/game-board/game-board.component.spec.ts',
    'components/game-tile/game-tile.component.spec.ts',
    'components/tile-info-menu/tile-info-menu.component.spec.ts',
    'components/character-info/character-info.component.spec.ts',
    'components/combat/combat.component.spec.ts',
    'components/combat-timer/combat-timer.component.spec.ts',
    'components/timer/timer.component.spec.ts',
    'services/game-board-state/game-board-state.service.spec.ts',
    'services/game-coordinator/game-coordinator.service.spec.ts',
    'services/game-ops-handler/game-ops-handler.service.spec.ts',
    'services/game-orchestrator/game-event-orchestrator.service.spec.ts',
    'services/game-sockets/game-socket.service.spec.ts',
    'services/game-state-facade/game-state-facade.service.spec.ts',
    'services/game-actions/action.service.spec.ts',
    'services/actions-sockets/actions-sockets.service.spec.ts',
    'services/combat/combat.service.spec.ts',
    'services/combat-sockets/combat-socket.service.spec.ts',
    'services/movement-sockets/movement-socket.service.spec.ts',
    'services/turn-sockets/turn-socket.service.spec.ts',
    'services/turn-state/turn-state.service.spec.ts',
    'services/player-moves/player-moves.service.spec.ts',
    'services/player-state/player-state.service.spec.ts',
    'services/flag-transfer/flag-transfer.service.spec.ts',
    'services/equipment/equipment.service.spec.ts',
    'services/active-game-room/active-game-room.service.spec.ts',
    'services/stats/stats.service.spec.ts',
    'pages/stats-page/stats-page.component.spec.ts',
];

const EDITOR_HEAVY = [
    'pages/admin-page/admin-page.component.spec.ts',
    'pages/edition-page/edition-page.component.spec.ts',
    'services/admin/admin.service.spec.ts',
    'services/map-storage/map-storage.service.spec.ts',
    'services/map-sockets/map-socket.service.spec.ts',
    'services/editor-service/editor.service.spec.ts',
    'services/editor-validation/editor-validation.service.spec.ts',
    'services/editor-validation/editor-validation.service.dfs.spec.ts',
    'services/editor-popup/editor-popup.service.spec.ts',
    'components/editor-popup/editor-popup-content.component.spec.ts',
    'services/advanced-editor/advanced-editor.service.spec.ts',
    'services/advanced-editor/teleportation-indices.spec.ts',
    'services/tile-application/tile-application.service.spec.ts',
    'services/tile-service/tile.service.spec.ts',
    'services/object-item-services/object-item.service.spec.ts',
    'services/board-services/board.service.spec.ts',
    'components/tile/tile.component.spec.ts',
    'components/tile-palette/tile-palette.component.spec.ts',
    'components/object-palette/object-palette.component.spec.ts',
    'components/object-item/object-item.component.spec.ts',
    'components/map/map.component.spec.ts',
    'components/map-state-badge/map-state-badge.component.spec.ts',
    'components/game-settings/game-settings.component.spec.ts',
    'components/toolbox-title/toolbox-title.component.spec.ts',
];

const CHAT_HEAVY = [
    'components/chatbox/chatbox.component.spec.ts',
    'components/chat-shell/chat-shell.component.spec.ts',
    'pages/chat-window/chat-window.component.spec.ts',
    'services/chat-session/chat-session.service.spec.ts',
    'services/chat-window/chat-window.service.spec.ts',
    'services/chat-window/electron-chat-bridge.service.spec.ts',
    'services/chatbox-socket/chatbox-socket.service.spec.ts',
    'services/chatbox-state/chatbox-state.service.spec.ts',
    'services/general-chat-session/general-chat-session.service.spec.ts',
    'services/electron-bridge/electron-bridge.service.spec.ts',
    'pipes/name-color.pipe.spec.ts',
];

export const SUITES = {
    // ---------------- CU 1.0 — S'authentifier ----------------
    'F-1': {
        name: "S'authentifier : création de compte, choix d'avatar, connexion, récupération du mot de passe (3.3.1, 3.4.1, 3.11.1)",
        date: '2026-11-18',
        server: AUTH_SERVER,
        heavy: [
            'classes-and-functions/guards/auth.guard.spec.ts',
            'classes-and-functions/guards/guest-only.guard.spec.ts',
            'classes-and-functions/guards/session.guard.spec.ts',
            'classes-and-functions/interceptors/auth-token.interceptor.spec.ts',
            'pages/login-page/login-page.component.spec.ts',
            'pages/signup-page/signup-page.component.spec.ts',
            'pages/forgot-password-page/forgot-password-page.component.spec.ts',
            'pages/welcome-page/welcome-page.component.spec.ts',
            'services/auth-state/auth-state.service.spec.ts',
            'services/supabase/supabase.service.spec.ts',
            'services/password-reset-api/password-reset-api.service.spec.ts',
            'services/session-presence/session-presence.service.spec.ts',
            'services/session-storage/session-storage.service.spec.ts',
            'components/avatar-selector/avatar-selector.component.spec.ts',
            'components/password-checklist/password-checklist.component.spec.ts',
            'utils/email-validator.util.spec.ts',
            'utils/username.util.spec.ts',
            'directives/no-whitespace/no-whitespace.directive.spec.ts',
            'directives/trim-on-paste/trim-on-paste.directive.spec.ts',
        ],
        light: [
            'auth_service_test.dart',
            'auth_state_test.dart',
            'registration_rules_test.dart',
            'registration_service_test.dart',
            'password_reset_test.dart',
            'session_keep_alive_test.dart',
            'session_presence_test.dart',
            'supabase_connection_test.dart',
            'supabase_initialization_test.dart',
        ],
    },
    'UI-1': {
        name: "S'authentifier : interfaces de création de compte, de connexion et de saisie du code de récupération",
        date: '2026-11-18',
        heavy: [
            'pages/login-page/login-page.component.spec.ts',
            'pages/signup-page/signup-page.component.spec.ts',
            'pages/forgot-password-page/forgot-password-page.component.spec.ts',
            'components/password-checklist/password-checklist.component.spec.ts',
            'components/avatar-selector/avatar-selector.component.spec.ts',
        ],
        light: ['auth_pages_test.dart', 'auth_visual_test.dart'],
        manual: 'ui.md#ui-1',
    },
    'DI-1': {
        name: "S'authentifier : unicité du courriel et du pseudonyme, compte persisté correctement",
        date: '2026-11-18',
        server: ['services/auth/auth.service.spec.ts'],
        live: true,
    },
    'SEC-1': {
        name: "S'authentifier : accès bloqué avant la connexion, mauvais mot de passe, session unique, code de récupération invalide, réutilisé ou expiré",
        date: '2026-11-18',
        server: ['guards/supabase-auth.guard.spec.ts', 'services/password-reset/password-reset.service.spec.ts', 'services/session-presence/session-presence.service.spec.ts'],
        heavy: ['classes-and-functions/guards/auth.guard.spec.ts', 'classes-and-functions/guards/session.guard.spec.ts'],
        live: true,
    },

    // ---------------- CU 2.0 — Créer une partie ----------------
    'F-2': {
        name: "Créer une partie : création, personnage, prix d'entrée (3.5.1, 3.5.6, 3.7.2)",
        date: '2026-11-19',
        server: [
            'services/character-form/character-form.service.spec.ts',
            'services/rooms/rooms.service.spec.ts',
            'gateway/waiting-room/waiting-room.gateway.spec.ts',
            'services/entry-fee/entry-fee.service.spec.ts',
            'gateway/map/map.gateway.spec.ts',
        ],
        heavy: [
            'pages/creation-page/creation-page.component.spec.ts',
            'components/character-form/character-form.component.spec.ts',
            'services/character-form/character-form.service.spec.ts',
            'services/character-form-socket/character-form-socket.service.spec.ts',
            'components/attribute/attribute.component.spec.ts',
            'services/attributes/attribute.service.spec.ts',
            'components/visible-maps-list/visible-maps-list.spec.ts',
            'services/visible-maps-list/visible-maps-list.service.spec.ts',
            'utils/game-mode-label.util.spec.ts',
        ],
        light: [
            'creation_page_test.dart',
            'character_form_page_test.dart',
            'character_draft_test.dart',
            'character_game_service_test.dart',
            'visible_maps_service_test.dart',
            'game_selection_scaffold_test.dart',
            'entry_fee_test.dart',
        ],
    },
    'UI-2': {
        name: "Créer une partie : formulaire du personnage, avatar non disponible, affichage du prix d'entrée",
        date: '2026-11-19',
        heavy: ['pages/creation-page/creation-page.component.spec.ts', 'components/character-form/character-form.component.spec.ts'],
        light: ['creation_page_test.dart', 'character_form_page_test.dart'],
        manual: 'ui.md#ui-2',
    },
    'DI-2': {
        name: 'Créer une partie : attributs du personnage persistés',
        date: '2026-11-19',
        server: ['services/character-form/character-form.service.spec.ts', 'services/rooms/rooms.service.spec.ts'],
        light: ['character_draft_test.dart'],
    },
    'P-2': {
        name: 'Créer une partie : délai de mise à jour de la liste des parties (3.5.1.10)',
        date: '2026-11-19',
        live: true,
    },
    'SEC-2': {
        name: "Créer une partie : prix d'entrée limité au solde de l'organisateur",
        date: '2026-11-19',
        server: ['services/entry-fee/entry-fee.service.spec.ts', 'services/wallet/wallet.service.spec.ts'],
        live: true,
    },

    // ---------------- CU 2.3 — Salle d'attente ----------------
    'F-2.3': {
        name: "Salle d'attente : gestion par l'organisateur, gestion du prix d'entrée (3.5.2, 3.7.2)",
        date: '2026-11-19',
        server: [
            'gateway/waiting-room/waiting-room.gateway.spec.ts',
            'services/waiting-room/waiting-room.service.spec.ts',
            'services/drop-in-drop-out/drop-in-drop-out.service.spec.ts',
            'services/entry-fee/entry-fee.service.spec.ts',
        ],
        heavy: [
            'pages/wait-page/wait-page.component.spec.ts',
            'services/waiting-room-sockets/waiting-room-socket.service.spec.ts',
            'components/virtual-player-form/virtual-player-form.component.spec.ts',
            'components/player-card/player-card.component.spec.ts',
        ],
        light: ['waiting_room_page_test.dart', 'waiting_room_bot_test.dart', 'drop_in_drop_out_test.dart', 'entry_fee_test.dart'],
    },
    'UI-2.3': {
        name: "Salle d'attente : messages d'exclusion, d'annulation et d'abandon",
        date: '2026-11-19',
        heavy: ['pages/wait-page/wait-page.component.spec.ts', 'components/alert-modal/alert-modal.component.spec.ts', 'pipes/server-message.pipe.spec.ts'],
        light: ['waiting_room_page_test.dart'],
        manual: 'ui.md#ui-23',
    },
    'DI-2.3': {
        name: "Salle d'attente : remboursements et statistiques restaurées (Drop-in)",
        date: '2026-11-19',
        server: ['services/drop-in-drop-out/drop-in-drop-out.service.spec.ts', 'services/entry-fee/entry-fee.service.spec.ts'],
        live: true,
    },
    'SEC-2.3': {
        name: "Salle d'attente : prix d'entrée débité une seule fois",
        date: '2026-11-19',
        server: ['services/waiting-room/waiting-room.service.spec.ts', 'services/entry-fee/entry-fee.service.spec.ts'],
        live: true,
    },

    // ---------------- CU 3.0 — Administrer les jeux ----------------
    'F-3': {
        name: 'Administrer les jeux : création, gestion, visibilité, propriété et état (3.6.1, 3.6.2)',
        date: '2026-11-20',
        server: ['services/map/map.service.spec.ts', 'services/map/map-access.spec.ts', 'controllers/map/map.controller.spec.ts', 'gateway/map/map.gateway.spec.ts'],
        heavy: EDITOR_HEAVY,
    },
    'UI-3': {
        name: 'Administrer les jeux : vue de gestion, conteneur d’objets, messages de validation, jeux affichés ou masqués',
        date: '2026-11-20',
        heavy: [
            'pages/admin-page/admin-page.component.spec.ts',
            'pages/edition-page/edition-page.component.spec.ts',
            'components/map-state-badge/map-state-badge.component.spec.ts',
            'components/object-palette/object-palette.component.spec.ts',
            'components/editor-popup/editor-popup-content.component.spec.ts',
        ],
        manual: 'ui.md#ui-3',
    },
    'DI-3': {
        name: 'Administrer les jeux : duplication, date de modification, sauvegarde sans effet sur les parties en cours',
        date: '2026-11-20',
        server: ['services/map/map.service.spec.ts'],
        live: true,
    },
    'P-3': {
        name: 'Administrer les jeux : délais de propagation des changements de jeux (3.6.2.25 à 3.6.2.28)',
        date: '2026-11-23',
        live: true,
    },
    'SEC-3': {
        name: 'Administrer les jeux : jeux privés et privés-partagés protégés et masqués',
        date: '2026-11-20',
        server: ['services/map/map-access.spec.ts', 'controllers/map/map.controller.spec.ts'],
        live: true,
    },

    // ---------------- CU 4.0 — Joindre une partie ----------------
    'F-4': {
        name: 'Joindre une partie : liste, accès, paiement, parties « amis seulement », blocage (3.5.1, 3.7.2, 3.9.2, 3.9.3)',
        date: '2026-11-19',
        server: ['services/game-access/game-access.service.spec.ts', 'gateway/waiting-room/waiting-room.gateway.spec.ts', 'services/entry-fee/entry-fee.service.spec.ts'],
        heavy: [
            'pages/join-game-page/join-game-page.component.spec.ts',
            'services/join-game-socket/join-game-socket.service.spec.ts',
            'components/block-entry-warning/block-entry-warning.component.spec.ts',
        ],
        light: ['join_game_card_test.dart', 'join_block_warning_test.dart', 'available_game_test.dart', 'block_entry_warning_test.dart'],
    },
    'UI-4': {
        name: "Joindre une partie : informations de la liste des parties, confirmation du prix d'entrée",
        date: '2026-11-19',
        heavy: ['pages/join-game-page/join-game-page.component.spec.ts'],
        light: ['join_game_card_test.dart', 'available_game_test.dart'],
        manual: 'ui.md#ui-4',
    },
    'DI-4': {
        name: "Joindre une partie : débit du prix d'entrée enregistré correctement",
        date: '2026-11-19',
        server: ['services/entry-fee/entry-fee.service.spec.ts'],
        live: true,
    },
    'P-4': {
        name: "Joindre une partie : temps d'accès et de chargement de la partie",
        date: '2026-11-23',
        live: true,
        manual: 'performance.md#p-4',
    },
    'SEC-4': {
        name: 'Joindre une partie : partie fermée aux non-amis et aux utilisateurs bloqués',
        date: '2026-11-19',
        server: ['services/game-access/game-access.service.spec.ts'],
        live: true,
    },

    // ---------------- CU 5.0 — Jouer une partie ----------------
    'F-5': {
        name: 'Jouer une partie : déplacements, interactions, combat, fin de partie, tours (3.5.3, 3.5.4, 3.5.5, 3.5.7)',
        date: '2026-11-21',
        server: GAME_SERVER,
        heavy: GAME_HEAVY,
        light: ['game_session_controller_test.dart', 'game_models_test.dart', 'game_player_identity_test.dart', 'flag_transfer_request_test.dart', 'stats_page_test.dart'],
    },
    'UI-5': {
        name: 'Jouer une partie : vue de jeu, tuiles accessibles, choix de posture, notification de tour, écran de résultats',
        date: '2026-11-21',
        heavy: [
            'pages/game-page/game-page.component.spec.ts',
            'components/game-board/game-board.component.spec.ts',
            'components/tile-info-menu/tile-info-menu.component.spec.ts',
            'components/combat/combat.component.spec.ts',
            'pages/stats-page/stats-page.component.spec.ts',
        ],
        light: ['stats_page_test.dart'],
        manual: 'ui.md#ui-5',
    },
    'DI-5': {
        name: 'Jouer une partie : statistiques de fin de partie exactes, état partagé cohérent entre les clients',
        date: '2026-11-21',
        server: [
            'services/stats-handler/stats-handler.service.spec.ts',
            'services/stats-state/stats-state.service.spec.ts',
            'services/user-statistics/user-statistics.service.spec.ts',
            'services/user-statistics/user-statistics.repository.spec.ts',
        ],
        manual: 'integrite.md#di-5',
    },
    'P-5': {
        name: 'Jouer une partie : temps de réponse des actions de jeu et propagation aux autres clients',
        date: '2026-11-23',
        manual: 'performance.md#p-5',
    },

    // ---------------- CU 6.0 — Clavarder ----------------
    'F-6': {
        name: 'Clavarder : clavardage intégré et fenêtré, canaux, historique (3.1.1, 3.1.2, 3.2.1 à 3.2.3)',
        date: '2026-11-21',
        server: ['gateway/chatbox/chatbox.gateway.spec.ts', 'gateway/presence/presence.gateway.spec.ts'],
        heavy: CHAT_HEAVY,
        electron: ['chat-window.test.js', 'chat-window-presentation.test.js'],
        light: [
            'chat_auth_test.dart',
            'chat_avatar_test.dart',
            'chat_service_time_test.dart',
            'chat_visibility_test.dart',
            'general_chat_session_test.dart',
            'user_chat_channels_test.dart',
        ],
    },
    'UI-6': {
        name: 'Clavarder : boîte accessible partout et en jeu, filtre et changement de canal',
        date: '2026-11-21',
        heavy: ['components/chatbox/chatbox.component.spec.ts', 'components/chat-shell/chat-shell.component.spec.ts', 'pages/chat-window/chat-window.component.spec.ts'],
        electron: ['chat-window-presentation.test.js'],
        light: ['chat_visibility_test.dart', 'user_chat_channels_test.dart'],
        manual: 'ui.md#ui-6',
    },
    'DI-6': {
        name: 'Clavarder : création et suppression des canaux, historique, messages reçus depuis la dernière connexion',
        date: '2026-11-21',
        live: true,
    },
    'P-6': {
        name: 'Clavarder : délai de livraison des messages',
        date: '2026-11-23',
        live: true,
    },
    'SEC-6': {
        name: "Clavarder : canal général protégé, canal de partie fermé aux personnes extérieures, messages d'un utilisateur bloqué",
        date: '2026-11-21',
        server: ['gateway/chatbox/chatbox.gateway.spec.ts'],
        light: ['chat_auth_test.dart'],
        live: true,
    },

    // ---------------- CU 7.0 — Consulter le profil ----------------
    'F-7': {
        name: 'Consulter le profil : paramètres, statistiques, avatar prédéfini, téléversé ou capturé (3.3.2, 3.4.1 à 3.4.3)',
        date: '2026-11-20',
        server: [
            'controllers/user-statistics/user-statistics.controller.spec.ts',
            'services/user-statistics/user-statistics.service.spec.ts',
            'services/user-statistics/user-statistics.repository.spec.ts',
        ],
        heavy: [
            'pages/account-page/account-page.component.spec.ts',
            'services/user-statistics/user-statistics.service.spec.ts',
            'components/profile-picture-selector/profile-picture-selector.component.spec.ts',
            'services/capture/capture.service.spec.ts',
            'components/delete-account-dialog/delete-account-dialog.component.spec.ts',
            'components/destructive-dialog/destructive-dialog.component.spec.ts',
            'components/user-badge/user-badge.component.spec.ts',
        ],
        light: ['account_page_test.dart', 'account_service_test.dart', 'user_profile_test.dart', 'user_statistics_service_test.dart', 'friend_avatar_test.dart'],
    },
    'UI-7': {
        name: "Consulter le profil : vue des paramètres, affichage des statistiques et de l'avatar",
        date: '2026-11-20',
        heavy: ['pages/account-page/account-page.component.spec.ts', 'components/user-badge/user-badge.component.spec.ts', 'components/page-header/page-header.component.spec.ts'],
        light: ['account_page_test.dart'],
        manual: 'ui.md#ui-7',
    },
    'DI-7': {
        name: 'Consulter le profil : modifications enregistrées, statistiques exactes, avatar persisté',
        date: '2026-11-20',
        server: ['services/user-statistics/user-statistics.repository.spec.ts'],
        live: true,
    },

    // ---------------- CU 8.0 — Personnaliser l'application ----------------
    'F-8': {
        name: "Personnaliser l'application : thème et langue (3.8.1, 3.8.2)",
        date: '2026-11-18',
        heavy: ['services/theme/theme.service.spec.ts', 'services/language/language.service.spec.ts'],
        light: ['app_locale_sync_test.dart', 'orbital_theme_test.dart'],
    },
    'UI-8': {
        name: "Personnaliser l'application : thème et langue appliqués partout, langue choisie avant la connexion",
        date: '2026-11-18',
        heavy: ['pages/welcome-page/welcome-page.component.spec.ts', 'pages/main-page/main-page.component.spec.ts', 'pages/app/app.component.spec.ts'],
        light: ['orbital_theme_test.dart', 'widget_test.dart'],
        manual: 'ui.md#ui-8',
    },
    'DI-8': {
        name: "Personnaliser l'application : persistance des configurations entre les sessions",
        date: '2026-11-18',
        live: true,
    },

    // ---------------- CU 9.0 — Monnaie virtuelle ----------------
    'F-9': {
        name: 'Monnaie virtuelle : gains, dépenses, boutique, achats, cagnotte (3.7.1, 3.7.2)',
        date: '2026-11-20',
        server: ['services/wallet/wallet.service.spec.ts', 'controllers/wallet/wallet.controller.spec.ts', 'services/entry-fee/entry-fee.service.spec.ts'],
        heavy: [
            'pages/boutique-page/boutique-page.component.spec.ts',
            'services/boutique-store/boutique-store.service.spec.ts',
            'services/wallet-api/wallet-api.service.spec.ts',
            'services/wallet-store/wallet-store.service.spec.ts',
            'components/wallet-balance/wallet-balance.component.spec.ts',
        ],
        light: ['boutique_page_test.dart', 'boutique_state_test.dart', 'boutique_navigation_test.dart', 'wallet_state_test.dart', 'name_effect_text_test.dart'],
    },
    'UI-9': {
        name: 'Monnaie virtuelle : affichage du solde, des prix et des articles déjà possédés',
        date: '2026-11-20',
        heavy: ['pages/boutique-page/boutique-page.component.spec.ts', 'components/wallet-balance/wallet-balance.component.spec.ts'],
        light: ['boutique_page_test.dart', 'boutique_navigation_test.dart'],
        manual: 'ui.md#ui-9',
    },
    'DI-9': {
        name: 'Monnaie virtuelle : transactions liées au compte, débits, remboursements, partage de la cagnotte',
        date: '2026-11-20',
        server: ['services/wallet/wallet.service.spec.ts', 'services/entry-fee/entry-fee.service.spec.ts'],
        live: true,
    },
    'P-9': {
        name: 'Monnaie virtuelle : délais des opérations sur le solde et des achats (3.7.1.10, 3.7.1.21)',
        date: '2026-11-23',
        live: true,
    },
    'SEC-9': {
        name: "Monnaie virtuelle : achat refusé si le solde est insuffisant ou l'article déjà possédé, soldes modifiables seulement par le serveur",
        date: '2026-11-20',
        server: ['services/wallet/wallet.service.spec.ts', 'controllers/wallet/wallet.controller.spec.ts'],
        live: true,
    },

    // ---------------- CU 10.0 — Système d'amis ----------------
    'F-10': {
        name: "Système d'amis : demandes, recherche de profils, parties « amis seulement », blocage (3.9.1 à 3.9.3)",
        date: '2026-11-21',
        server: [
            'services/friendships/friendships.service.spec.ts',
            'services/friendships/friendships.repository.spec.ts',
            'controllers/friendships/friendships.controller.spec.ts',
            'services/blocks/blocks.service.spec.ts',
            'controllers/blocks/blocks.controller.spec.ts',
            'services/game-access/game-access.service.spec.ts',
        ],
        heavy: [
            'pages/friends-page/friends-page.component.spec.ts',
            'services/friendship-store/friendship-store.service.spec.ts',
            'services/friendships-api/friendships-api.service.spec.ts',
            'components/friend-request-toast/friend-request-toast.component.spec.ts',
        ],
        light: ['friends_api_test.dart', 'friends_state_test.dart', 'friends_ui_test.dart'],
    },
    'UI-10': {
        name: "Système d'amis : demandes reçues pendant la déconnexion, avertissement de blocage, liste des utilisateurs bloqués",
        date: '2026-11-21',
        heavy: [
            'pages/friends-page/friends-page.component.spec.ts',
            'components/friend-request-toast/friend-request-toast.component.spec.ts',
            'components/block-entry-warning/block-entry-warning.component.spec.ts',
        ],
        light: ['friends_ui_test.dart', 'block_entry_warning_test.dart', 'join_block_warning_test.dart'],
        manual: 'ui.md#ui-10',
    },
    'DI-10': {
        name: "Système d'amis : liste d'amis sauvegardée, blocage conservé entre les sessions",
        date: '2026-11-21',
        server: ['services/friendships/friendships.repository.spec.ts'],
        live: true,
    },
    'P-10': {
        name: "Système d'amis : délais de recherche de profils et d'effet du blocage (3.9.1.3, 3.9.3.11, 3.9.3.14)",
        date: '2026-11-23',
        live: true,
    },
    'SEC-10': {
        name: "Système d'amis : effets du blocage sur la recherche, les parties et les messages",
        date: '2026-11-21',
        server: ['services/blocks/blocks.service.spec.ts', 'services/game-access/game-access.service.spec.ts'],
        live: true,
    },

    // ---------------- CU 11.0 — Tutoriel ----------------
    'F-11': {
        name: 'Tutoriel du client léger (3.10.1)',
        date: '2026-11-18',
        light: ['tutorial_auto_show_test.dart', 'tutorial_demo_pages_test.dart', 'tutorial_overlay_test.dart'],
    },
    'UI-11': {
        name: 'Tutoriel : étapes, texte, images et navigation',
        date: '2026-11-18',
        light: ['tutorial_overlay_test.dart', 'tutorial_demo_pages_test.dart'],
        manual: 'ui.md#ui-11',
    },
    'DI-11': {
        name: 'Tutoriel : progression conservée',
        date: '2026-11-18',
        light: ['tutorial_auto_show_test.dart'],
        live: true,
    },

    // ---------------- Exigences non fonctionnelles ----------------
    'Q-UI-4.1': {
        name: 'Utilisabilité : essais auprès de 5 participants, actions en 4 clics au plus, équivalents tactiles',
        date: '2026-11-22',
        manual: 'utilisabilite.md',
    },
    'Q-P-4.1': {
        name: 'Utilisabilité : temps de réponse perçu (4.1.2)',
        date: '2026-11-23',
        live: true,
        manual: 'performance.md#q-p-41',
    },
    'Q-C-4.2': {
        name: 'Fiabilité sous charge (4.2.2)',
        date: '2026-11-24',
        script: 'node load/load.mjs',
    },
    'Q-DI-4.2': {
        name: 'Fiabilité : intégrité des données (4.2.3, 4.2.4)',
        date: '2026-11-21',
        live: true,
        manual: 'integrite.md#di-5',
    },
    'Q-ER-4.2': {
        name: 'Fiabilité : échec et récupération, MTTR, MTBF, disponibilité, déconnexion à la fermeture (4.2.1, 4.2.4 à 4.2.7, 3.3.1.15)',
        date: '2026-11-25',
        manual: 'recuperation.md',
    },
    'Q-P-4.3': {
        name: 'Performance : temps de réponse (4.3.1 à 4.3.3)',
        date: '2026-11-23',
        live: true,
        manual: 'performance.md#p-5',
    },
    'Q-C-4.3': {
        name: 'Performance sous charge : plus de 2 parties actives, 5 messages par seconde, RAM et CPU du serveur (4.3.4 à 4.3.7)',
        date: '2026-11-24',
        script: 'node load/load.mjs',
    },
    'Q-F-4.4': {
        name: 'Maintenabilité : couverture des tests et pipeline (4.4.3, 4.4.4)',
        date: '2026-11-18',
        coverage: true,
    },
};
