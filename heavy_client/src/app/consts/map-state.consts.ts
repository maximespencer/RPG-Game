import { MapState } from '@common/enums/map-state.enum';

export const MAP_STATE_DISPLAY: Record<MapState, { label: string; icon: string }> = {
    [MapState.Public]: { label: 'Public', icon: 'public' },
    [MapState.Private]: { label: 'Privé', icon: 'lock' },
    [MapState.Shared]: { label: 'Privé-partagé', icon: 'group' },
};

export const MAP_STATE_OPTIONS: MapState[] = [MapState.Public, MapState.Private, MapState.Shared];
