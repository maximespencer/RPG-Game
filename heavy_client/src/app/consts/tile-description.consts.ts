import { TileType } from '@common/enums/tile-type.enum';

// Values are translation keys (see assets/i18n/*.json), not display text - consumers apply the
// `translate` pipe at the display site (e.g. a matTooltip binding).
export const TILE_DESCRIPTIONS = {
    [TileType.Moon]: 'editor.tileDescriptionMoon',
    [TileType.Ice]: 'editor.tileDescriptionIce',
    [TileType.Teleportation]: 'editor.tileDescriptionTeleportation',
    [TileType.OpenedDoor]: 'editor.tileDescriptionOpenedDoor',
    [TileType.ClosedDoor]: 'editor.tileDescriptionClosedDoor',
    [TileType.Wall]: 'editor.tileDescriptionWall',
    [TileType.Sky]: 'editor.tileDescriptionSky',
};
