// Values are translation keys (see assets/i18n/*.json), not display text - resolved by AlertComponent
// via the `translate` pipe, same principle as AuthMessages.
export enum AlertMessage {
    NoMapsAvailable = 'alert.noMapsAvailable',
    MapAlreadyDeleted = 'alert.mapAlreadyDeleted',
    MapDeletedSuccess = 'alert.mapDeletedSuccess',
    MapDeleteError = 'alert.mapDeleteError',
    MapNotFound = 'alert.mapNotFound',
    MapVisibilityUpdated = 'alert.mapVisibilityUpdated',
    MapVisibilityError = 'alert.mapVisibilityError',
    MapFetchError = 'alert.mapFetchError',
    MapCreateSuccess = 'alert.mapCreateSuccess',
    MapSaveSuccess = 'alert.mapSaveSuccess',
    MapNameUnavailable = 'alert.mapNameUnavailable',
    MapSaveError = 'alert.mapSaveError',
    UnknownError = 'alert.unknownError',
    NoGames = 'alert.noGames',
    MapDeleted = 'alert.mapDeleted',
}
