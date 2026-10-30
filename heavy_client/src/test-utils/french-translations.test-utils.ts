import { Provider } from '@angular/core';
import { provideTranslateLoader, provideTranslateService, TranslateLoader, TranslationObject } from '@ngx-translate/core';
import { Observable, of } from 'rxjs';
import fr from 'src/assets/i18n/fr.json';

class FrenchTranslationLoader implements TranslateLoader {
    getTranslation(): Observable<TranslationObject> {
        return of(fr);
    }
}

// The app's real French translations, loaded synchronously, for specs that check the text shown.
export const provideFrenchTranslations = (): Provider[] =>
    provideTranslateService({ lang: 'fr', loader: provideTranslateLoader(FrenchTranslationLoader) });
