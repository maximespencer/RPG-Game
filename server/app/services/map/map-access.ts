import { MapDocument } from '@app/model/schema/map.schema';
import { MapState } from '@common/enums/map-state.enum';
import { FilterQuery } from 'mongoose';

// Single source of truth for SRS 3.6.2. The filters below must stay equivalent to the predicates.
export interface MapAccessFields {
    state: MapState;
    ownerId: string | null;
}

const isOwner = (map: MapAccessFields, userId: string): boolean => map.ownerId !== null && map.ownerId === userId;

export const canManage = (map: MapAccessFields, userId: string): boolean => map.state === MapState.Public || isOwner(map, userId);

export const canChangeState = (map: MapAccessFields, userId: string): boolean => isOwner(map, userId);

export const canPlay = (map: MapAccessFields, userId: string): boolean => map.state !== MapState.Private || isOwner(map, userId);

// 3.6.1.15: only public maps, whoever owns them (the owner of a private map can still edit it directly).
export const canDuplicate = (map: MapAccessFields): boolean => map.state === MapState.Public;

export const canRead =(map: MapAccessFields, userId: string): boolean => canManage(map, userId) || canPlay(map, userId);

export const manageableFilter = (userId: string): FilterQuery<MapDocument> => ({
    $or: [{ state: MapState.Public }, { ownerId: userId }],
});

export const playableFilter = (userId: string): FilterQuery<MapDocument> => ({
    $or: [{ state: { $ne: MapState.Private } }, { ownerId: userId }],
});
