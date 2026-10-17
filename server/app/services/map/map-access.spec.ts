import { MapState } from '@common/enums/map-state.enum';
import { canChangeState, canDuplicate, canManage, canPlay, canRead, manageableFilter, playableFilter } from './map-access';

const OWNER = 'owner-1';
const OTHER = 'other-1';
const map = (state: MapState, ownerId: string | null) => ({ state, ownerId });

interface AccessCase {
    state: MapState;
    ownerId: string | null;
    userId: string;
    manage: boolean;
    change: boolean;
    play: boolean;
}

const cases: AccessCase[] = [
    { state: MapState.Public, ownerId: OWNER, userId: OWNER, manage: true, change: true, play: true },
    { state: MapState.Public, ownerId: OWNER, userId: OTHER, manage: true, change: false, play: true }, // 3.6.2.5–7
    { state: MapState.Public, ownerId: null, userId: OTHER, manage: true, change: false, play: true }, // legacy ownerless
    { state: MapState.Private, ownerId: OWNER, userId: OWNER, manage: true, change: true, play: true },
    { state: MapState.Private, ownerId: OWNER, userId: OTHER, manage: false, change: false, play: false }, // 3.6.2.8–10
    { state: MapState.Shared, ownerId: OWNER, userId: OWNER, manage: true, change: true, play: true },
    { state: MapState.Shared, ownerId: OWNER, userId: OTHER, manage: false, change: false, play: true }, // 3.6.2.12–14
];

describe('map-access', () => {
    it.each(cases)('$state map owned by $ownerId seen by $userId', ({ state, ownerId, userId, manage, change, play }) => {
        const m = map(state, ownerId);
        expect(canManage(m, userId)).toBe(manage);
        expect(canChangeState(m, userId)).toBe(change);
        expect(canPlay(m, userId)).toBe(play);
        expect(canRead(m, userId)).toBe(manage || play);
    });

    it('never lets anyone change the state of an ownerless map, even with an empty user id', () => {
        expect(canChangeState(map(MapState.Public, null), '')).toBe(false);
    });

    it.each([
        { state: MapState.Public, duplicate: true },
        { state: MapState.Private, duplicate: false },
        { state: MapState.Shared, duplicate: false },
    ])('lets anyone duplicate a $state map: $duplicate (3.6.1.15)', ({ state, duplicate }) => {
        expect(canDuplicate(map(state, OWNER))).toBe(duplicate);
        expect(canDuplicate(map(state, null))).toBe(duplicate);
    });

    it('builds the management filter: public or owned', () => {
        expect(manageableFilter(OWNER)).toEqual({ $or: [{ state: MapState.Public }, { ownerId: OWNER }] });
    });

    it('builds the playable filter: not private, or owned', () => {
        expect(playableFilter(OWNER)).toEqual({ $or: [{ state: { $ne: MapState.Private } }, { ownerId: OWNER }] });
    });
});
