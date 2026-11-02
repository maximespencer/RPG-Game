import { Game } from './game.interface';

// A game as the "join a game" lists receive it: the room plus its map's preview image (3.5.1.3).
// The image stays off Game itself, which every in-game event carries.
export interface JoinableGame extends Game {
    // The map's preview (a data URL) as it was when the game was created; null when the map had none.
    mapImage: string | null;
    // No seat left (3.5.1.5): the game stays listed but cannot be joined.
    isFull: boolean;
}
