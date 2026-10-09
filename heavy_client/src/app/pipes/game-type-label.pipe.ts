import { Pipe, PipeTransform } from '@angular/core';
import { GameType } from '@common/enums/game-type.enum';

const GAME_TYPE_TRANSLATION_KEYS: Record<GameType, string> = {
    [GameType.Classic]: 'editor.gameTypeClassic',
    [GameType.Ctf]: 'editor.gameTypeCtf',
};

// Maps the game mode stored in DB to its i18n key, to be chained with the translate pipe.
@Pipe({ name: 'gameTypeLabel' })
export class GameTypeLabelPipe implements PipeTransform {
    transform(mode: string): string {
        return GAME_TYPE_TRANSLATION_KEYS[mode as GameType] ?? mode;
    }
}
