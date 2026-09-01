export enum ViolationCode {
    MissingDescription = 'Description manquante',
    MissingGameName = 'Nom manquant',
    TerrainCoverageBelow50 = 'Au moins 50% de la map doit être du terrain.',
    InaccessibleTerrain = 'Certaines tuiles de terrains ne sont pas accessibles.',
    MissingStartPoints = 'Tous les points de départ doivent être placés.',
    DoorNotBetweenWalls = 'Chaque porte doit être placée entre deux murs sur un même axe,\n' +
    '\tles deux autres tuiles dans l\'autre axe ne peuvent pas être des murs ou des portes.',
    DoorOnEdge = 'Une porte ne peut pas être placée sur les bords de la map.',
    TeleportationTileEvenCount = 'Le nombre de tuiles de type téléportation doit être pair.',
    MissingFlag = 'Le drapeau doit être placé sur une tuile de terrain pour les jeux en mode CTF.'
}
