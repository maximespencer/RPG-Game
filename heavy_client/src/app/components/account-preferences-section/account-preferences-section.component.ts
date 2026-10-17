import { Component, EventEmitter, Input, Output } from '@angular/core';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-account-preferences-section',
    imports: [TranslatePipe],
    templateUrl: './account-preferences-section.component.html',
    styleUrl: './account-preferences-section.component.scss',
})
export class AccountPreferencesSectionComponent {
    @Input() themeOptions: readonly { value: ThemeEnum; label: string }[] = [];
    @Input() languageOptions: readonly { value: LanguageEnum; label: string }[] = [];
    @Input() currentTheme: ThemeEnum | null = null;
    @Input() currentLanguage: LanguageEnum = LanguageEnum.French;

    @Output() themeSelected = new EventEmitter<ThemeEnum>();
    @Output() languageSelected = new EventEmitter<LanguageEnum>();
}
