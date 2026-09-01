export const MAP_ROUTES = {
    list: '/api/maps',
    id: (id: string) => `/api/maps/${id}`,
    available: (name: string) => `/api/maps/${encodeURIComponent(name)}/name-validation`,
    saveNew: '/api/maps/new',
    saveExisting: (id: string) => `/api/maps/${id}/edit`,
    getAllVisible: '/api/maps/visible',
    deleteExisting: (id: string) => `/api/maps/${id}`,
    toggleVisibility: (id: string) => `/api/maps/${id}/visibility`,
    getAll: `/api/maps/`,
};
