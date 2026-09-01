import { TileType } from '@common/enums/tile-type.enum';

export const TILE_DESCRIPTIONS = {
    [TileType.Moon]: 'Surface lunaire : c\'est la tuile de base. (Coût de mouvement: 1)',
    [TileType.Ice]: 'Glace intergalactique : attention ça glisse! (Aucun coût de mouvement)',
    [TileType.Teleportation]: 'Un trou noir : il en faut 2 pour se téléporter. (Coût de mouvement: 0)',
    [TileType.OpenedDoor]: 'Porte hermétique : elle doit être ouverte pour pouvoir passer. (Coût de mouvement: 1)',
    [TileType.ClosedDoor]: 'Porte hermétique : elle doit être ouverte pour pouvoir passer.(Si ouverte, coût de mouvement: 1)',
    [TileType.Wall]: 'Asteroide : infranchissable, il bloque le passage comme un mur.',
    [TileType.Sky]: 'Espace : la gravité est réduite. (Coût de mouvement: 2)',
};