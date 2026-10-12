import { BoardSize } from '../enums/board-size.enum';
import { GameType } from '../enums/game-type.enum';
import { MapState } from '../enums/map-state.enum';
import { Map } from '../interfaces/map.interface';

export const mockMaps: Map[] = [
    {
        _id: '1',
        name: 'Luna Base',
        description: 'Station orbitale en gravité réduite offrant de nombreux points de vue stratégiques.',
        size: BoardSize.Small,
        mode: GameType.Classic,
        image: 'luna-base.png',
        state: MapState.Public,
        ownerId: null,
        lastModified: '10/01/2025',
    },
    {
        _id: '2',
        name: 'Mars Outpost',
        description: 'Avant-poste sur Mars avec de larges zones ouvertes, idéal pour les stratégies d’équipe.',
        size: BoardSize.Medium,
        mode: GameType.Ctf,
        image: 'mars-outpost.png',
        state: MapState.Private,
        ownerId: 'owner-1',
        lastModified: '05/02/2025',
    },
    {
        _id: '3',
        name: 'Orbital Station',
        description: 'Station orbitale en gravité réduite offrant de nombreux points de vue stratégiques.',
        size: BoardSize.Large,
        mode: GameType.Classic,
        image: 'orbital-station.png',
        state: MapState.Shared,
        ownerId: 'owner-1',
        lastModified: '01/03/2025',
    },
    {
        _id: '4',
        name: 'Asteroid Field',
        description: 'Champ d’astéroïdes chaotique avec des abris naturels et des passages risqués.',
        size: BoardSize.Small,
        mode: GameType.Ctf,
        image: 'asteroid-field.png',
        state: MapState.Public,
        ownerId: 'owner-2',
        lastModified: '12/03/2025',
    },
];
