import { AvatarEnum } from '@common/enums/avatar.enum';

/**
 * Either one of the predefined avatars or a photo picked from disk. Distinct from `Avatar`
 * (`profile-picture-selector`'s gallery item), which only ever represents the predefined case.
 */
export type AvatarSelection = { kind: 'predefined'; avatar: AvatarEnum } | { kind: 'uploaded'; file: File };
