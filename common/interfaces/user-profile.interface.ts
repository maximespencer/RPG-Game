import { AvatarEnum } from '../enums/avatar.enum';
import { ThemeEnum } from '../enums/theme.enum';

export interface UserProfile {
  id: string;
  username: string;
  avatar: AvatarEnum;
  isOnline: boolean;
  theme: ThemeEnum;
  customAvatarPath?: string | null;
}
