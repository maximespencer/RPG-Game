import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { getEmailFormatError } from './email-validator.util';

describe('getEmailFormatError', () => {
  it('should return null for a valid email', () => {
    expect(getEmailFormatError('nom@domaine.com')).toBeNull();
  });

  it('should require an email', () => {
    expect(getEmailFormatError('')).toBe(AuthMessages.EmailRequired);
  });

  it('should reject emails containing spaces', () => {
    expect(getEmailFormatError('nom prenom@domaine.com')).toBe(AuthMessages.EmailInvalid);
  });

  it('should report a missing @ symbol', () => {
    expect(getEmailFormatError('not-an-email')).toBe(AuthMessages.EmailInvalid);
  });

  it('should report more than one @ symbol', () => {
    expect(getEmailFormatError('nom@sous@domaine.com')).toBe(AuthMessages.EmailInvalid);
  });

  it('should report a missing name before the @', () => {
    expect(getEmailFormatError('@domaine.com')).toBe(AuthMessages.EmailInvalid);
  });

  it('should report a missing domain after the @', () => {
    expect(getEmailFormatError('nom@')).toBe(AuthMessages.EmailInvalid);
  });

  it('should report a missing domain extension', () => {
    expect(getEmailFormatError('nom@domaine')).toBe(AuthMessages.EmailInvalid);
  });

  it('should report an invalid extension when the domain ends with a dot', () => {
    expect(getEmailFormatError('nom@domaine.')).toBe(AuthMessages.EmailInvalid);
  });
});
