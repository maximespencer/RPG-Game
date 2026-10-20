import { ProfileAvatarEnum } from '../enums/profile-avatar.enum';

// An account avatar in a picker. Distinct from Avatar, a game character's.
export interface ProfileAvatar {
  avatar: ProfileAvatarEnum;
  isTaken: boolean;
}
