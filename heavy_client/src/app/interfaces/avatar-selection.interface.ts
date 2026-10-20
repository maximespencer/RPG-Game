import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';

/**
 * Either one of the predefined avatars or a photo picked from disk. Distinct from `Avatar`
 * (`profile-picture-selector`'s gallery item), which only ever represents the predefined case.
 */
export type AvatarSelection = { kind: 'predefined'; avatar: ProfileAvatarEnum } | { kind: 'uploaded'; file: File };
