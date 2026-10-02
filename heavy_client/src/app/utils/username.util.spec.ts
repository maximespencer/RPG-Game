import { USERNAME_MAX_LENGTH } from '@app/consts/auth-consts';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { getUsernameFormatError, isSameUsername, normalizeUsername } from './username.util';

describe('username.util', () => {
  describe('normalizeUsername', () => {
    it('should trim surrounding whitespace and keep the casing', () => {
      expect(normalizeUsername('  John  ')).toBe('John');
      expect(normalizeUsername('john   ')).toBe('john');
    });
  });

  describe('getUsernameFormatError', () => {
    it('should reject empty and whitespace-only usernames once normalized', () => {
      expect(getUsernameFormatError(normalizeUsername(''))).toBe(AuthMessages.UsernameRequired);
      expect(getUsernameFormatError(normalizeUsername('     '))).toBe(AuthMessages.UsernameRequired);
    });

    it('should reject whitespace between characters', () => {
      expect(getUsernameFormatError('jo hn')).toBe(AuthMessages.UsernameHasWhitespace);
      expect(getUsernameFormatError('jo\thn')).toBe(AuthMessages.UsernameHasWhitespace);
    });

    it('should apply the length limits to the normalized value', () => {
      expect(getUsernameFormatError(normalizeUsername('  ab  '))).toBe(AuthMessages.UsernameTooShort);
      expect(getUsernameFormatError('a'.repeat(USERNAME_MAX_LENGTH + 1))).toBe(AuthMessages.UsernameTooLong);
      expect(getUsernameFormatError('abc')).toBeNull();
      expect(getUsernameFormatError('a'.repeat(USERNAME_MAX_LENGTH))).toBeNull();
    });
  });

  describe('isSameUsername', () => {
    it('should match the same name regardless of casing and surrounding whitespace', () => {
      for (const variant of ['John', 'john', ' JOHN ', 'John ', 'john   ']) {
        expect(isSameUsername(variant, 'John')).withContext(JSON.stringify(variant)).toBeTrue();
      }
      expect(isSameUsername('Johnny', 'John')).toBeFalse();
    });
  });
});
