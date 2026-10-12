export const MAP_ROUTES = {
    manageable: '/api/maps/manageable',
    playable: '/api/maps/playable',
    id: (id: string) => `/api/maps/${id}`,
    available: (name: string) => `/api/maps/${encodeURIComponent(name)}/name-validation`,
    saveNew: '/api/maps/new',
    saveExisting: (id: string) => `/api/maps/${id}/edit`,
    delete: (id: string) => `/api/maps/${id}`,
    state: (id: string) => `/api/maps/${id}/state`,
    duplicate: (id: string) => `/api/maps/${id}/duplicate`,
};
