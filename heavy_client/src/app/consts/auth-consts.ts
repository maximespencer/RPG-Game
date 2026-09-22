export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 15;
export const PASSWORD_MIN_LENGTH = 8;
// Supabase Auth hashes passwords with bcrypt, which silently truncates at 72 bytes.
export const PASSWORD_MAX_LENGTH = 72;
// RFC 5321 max length of an email address.
export const EMAIL_MAX_LENGTH = 254;
export const DELETE_CONFIRMATION_KEYWORD = 'SUPPRIMER';
