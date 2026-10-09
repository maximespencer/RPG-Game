// Values are translation keys (see assets/i18n/*.json), not display text - resolved via the
// `translate` pipe at the display site, same principle as AuthMessages/AlertMessage.
export enum ViolationCode {
    MissingDescription = 'editor.violationMissingDescription',
    MissingGameName = 'editor.violationMissingGameName',
    TerrainCoverageBelow50 = 'editor.violationTerrainCoverageBelow50',
    InaccessibleTerrain = 'editor.violationInaccessibleTerrain',
    MissingStartPoints = 'editor.violationMissingStartPoints',
    DoorNotBetweenWalls = 'editor.violationDoorNotBetweenWalls',
    DoorOnEdge = 'editor.violationDoorOnEdge',
    TeleportationTileEvenCount = 'editor.violationTeleportationTileEvenCount',
    MissingFlag = 'editor.violationMissingFlag',
}
