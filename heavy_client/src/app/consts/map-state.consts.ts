import { MapState } from '@common/enums/map-state.enum';

// Labels are translation keys (see assets/i18n/*.json).
export const MAP_STATE_DISPLAY: Record<MapState, { label: string; icon: string }> = {
    [MapState.Public]: { label: 'mapState.public', icon: 'public' },
    [MapState.Private]: { label: 'mapState.private', icon: 'lock' },
    [MapState.Shared]: { label: 'mapState.shared', icon: 'group' },
};

export const MAP_STATE_OPTIONS: MapState[] = [MapState.Public, MapState.Private, MapState.Shared];
