import { AvatarEnum } from '../enums/avatar.enum';

export interface UserProfile {
  id: string;
  username: string;
  avatar: AvatarEnum;
  isOnline: boolean;
  customAvatarPath?: string | null;
}
