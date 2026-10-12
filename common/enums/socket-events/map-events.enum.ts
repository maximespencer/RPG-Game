export enum MapEvents {
    Created = 'map.created',
    Deleted = 'map.deleted',
    Edited = 'map.edited',
    StateChanged = 'map.stateChanged',
    OwnerMapsDeleted = 'map.ownerMapsDeleted',
    // Wire event, no payload: clients refetch their own filtered list.
    Changed = 'maps.changed',
}
