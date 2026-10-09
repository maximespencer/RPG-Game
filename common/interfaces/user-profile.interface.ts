import { AvatarEnum } from '../enums/avatar.enum';
import { LanguageEnum } from '../enums/language.enum';
import { ThemeEnum } from '../enums/theme.enum';

export interface UserProfile {
    id: string;
    username: string;
    avatar: AvatarEnum;
    isOnline: boolean;
    theme: ThemeEnum;
    language: LanguageEnum;
    customAvatarPath?: string | null;
}
