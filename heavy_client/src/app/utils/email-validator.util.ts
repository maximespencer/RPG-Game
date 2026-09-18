import { EMAIL_MAX_LENGTH } from '@app/consts/auth-consts';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function getEmailFormatError(email: string): string | null {
  if (!email) {
    return AuthMessages.EmailRequired;
  }
  if (email.length > EMAIL_MAX_LENGTH) {
    return AuthMessages.EmailTooLong;
  }
  if (!EMAIL_REGEX.test(email)) {
    return AuthMessages.EmailInvalid;
  }

  return null;
}
