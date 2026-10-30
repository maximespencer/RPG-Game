import { ProfileAvatarEnum } from '../enums/profile-avatar.enum';
import { LanguageEnum } from '../enums/language.enum';
import { ThemeEnum } from '../enums/theme.enum';

export interface UserProfile {
    id: string;
    username: string;
    avatar: ProfileAvatarEnum;
    isOnline: boolean;
    theme: ThemeEnum;
    language: LanguageEnum;
    customAvatarPath?: string | null;
    // The equipped username color: a name-color item id, null for the default color.
    nameColor?: string | null;
    /** Not a `profiles` column - lives only in Supabase's own `auth.users`. */
    email?: string;
}
