import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from '@app/consts/auth-consts';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';

// Usernames are stored trimmed and compared case-insensitively (see migration 0005), so "John",
// " john " and "JOHN" are the same account. Casing is kept as typed for display.
export function normalizeUsername(username: string): string {
  return username.trim();
}

// Expects an already-normalized username: lengths are counted without the surrounding whitespace.
export function getUsernameFormatError(username: string): string | null {
  if (!username) return AuthMessages.UsernameRequired;
  if (/\s/.test(username)) return AuthMessages.UsernameHasWhitespace;
  if (username.length < USERNAME_MIN_LENGTH) return AuthMessages.UsernameTooShort;
  if (username.length > USERNAME_MAX_LENGTH) return AuthMessages.UsernameTooLong;
  return null;
}

export function isSameUsername(a: string, b: string): boolean {
  return normalizeUsername(a).toLowerCase() === normalizeUsername(b).toLowerCase();
}
