import { GameType } from '@common/enums/game-type.enum';
import { gameModeLabel } from './game-mode-label.util';

describe('gameModeLabel', () => {
    it('maps the classic mode to its translation key', () => {
        expect(gameModeLabel(GameType.Classic)).toBe('gameMode.classic');
    });

    it('maps the CTF mode to its translation key', () => {
        expect(gameModeLabel(GameType.Ctf)).toBe('gameMode.ctf');
    });

    it('returns unrecognized values unchanged', () => {
        expect(gameModeLabel('Some future mode')).toBe('Some future mode');
    });
});
