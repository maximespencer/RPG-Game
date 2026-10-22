import { Pipe, PipeTransform } from '@angular/core';
import { BOUTIQUE_CATALOG } from '@app/models/boutique/boutique-catalog';

const COLOR_BY_ITEM = new Map(BOUTIQUE_CATALOG.filter((item) => item.colorValue).map((item) => [item.id, item.colorValue as string]));

// Turns an equipped name-color item id into its CSS color, to bind on [style.color]. Null (the
// default color, or an id this client does not know) leaves the name in its usual color.
@Pipe({ name: 'nameColor' })
export class NameColorPipe implements PipeTransform {
    transform(itemId: string | null | undefined): string | null {
        return (itemId && COLOR_BY_ITEM.get(itemId)) || null;
    }
}
