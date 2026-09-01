export enum Messages {
    ServerError = 'Erreur interne',
    ClientConnected = 'Client connecté',
    ClientDisconnected = 'Client déconnecté',
    GameLocked = 'La partie est verrouillée.',
    InvalidData = 'Données invalides.',
    GameNotFound = 'Partie introuvable.',
    NotOrganizer = 'Action non autorisée (non-organisateur).',
    PlayerKicked = 'Vous avez été expulsé de la partie.',
    OrganizerLeft = 'L’organisateur a quitté la salle. Partie annulée.',
    MinPlayersRequired = 'Au moins deux joueurs sont nécessaires pour commencer.',
    AvatarNotFound = 'AvatarNotFound',
    PlayerNotFound = 'PlayerNotFound',
    GameStarted = 'La partie a commencé. Vous ne pouvez plus rejoindre cette salle.',
    AbandonGame = 'Tous les autres joueurs ont abandonné. Partie terminée sans gagnant.',
    NoBotAvatarOrNameAvailable = 'Aucun avatar ou nom disponible pour le bot.'
}