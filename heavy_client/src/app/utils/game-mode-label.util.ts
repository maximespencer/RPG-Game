import { GameType } from '@common/enums/game-type.enum';

// The server stores a map/game's mode as the literal display string (see
// GameType), not a locale-neutral code - there is no translation layer on
// the way in. This maps the known values to a translation key for the
// `translate` pipe; anything unrecognized (including user-authored content,
// were that ever the case) is returned as-is.
export function gameModeLabel(rawMode: string): string {
    switch (rawMode) {
        case GameType.Classic:
            return 'gameMode.classic';
        case GameType.Ctf:
            return 'gameMode.ctf';
        default:
            return rawMode;
    }
}
