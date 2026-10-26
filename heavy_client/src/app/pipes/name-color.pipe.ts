import { Pipe, PipeTransform } from '@angular/core';
import { BOUTIQUE_CATALOG } from '@app/models/boutique/boutique-catalog';

const EFFECT_BY_ITEM = new Map(BOUTIQUE_CATALOG.filter((item) => item.effectClass).map((item) => [item.id, item.effectClass as string]));

// Turns an equipped name-effect item id into the class that draws its effect (styles.scss), to bind
// on [class]. Null (no effect, or an id this client does not know) leaves the name as it is.
@Pipe({ name: 'nameColor' })
export class NameColorPipe implements PipeTransform {
    transform(itemId: string | null | undefined): string | null {
        return (itemId && EFFECT_BY_ITEM.get(itemId)) || null;
    }
}
