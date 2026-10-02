import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@app/consts/auth-consts';

export interface PasswordRequirement {
  label: string;
  test: (password: string) => boolean;
}

export const PASSWORD_REQUIREMENTS: PasswordRequirement[] = [
  {
    label: `${PASSWORD_MIN_LENGTH} à ${PASSWORD_MAX_LENGTH} caractères`,
    test: (password) => password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
  },
  { label: 'Une lettre majuscule (A-Z)', test: (password) => /[A-Z]/.test(password) },
  { label: 'Une lettre minuscule (a-z)', test: (password) => /[a-z]/.test(password) },
  { label: 'Un chiffre (0-9)', test: (password) => /[0-9]/.test(password) },
  // A space is not a special character: passwords may not contain any (see isPasswordValid).
  { label: 'Un caractère spécial (!@#$...)', test: (password) => /[^A-Za-z0-9\s]/.test(password) },
];

// The fields keep spaces out (NoWhitespaceDirective), so no checklist line is needed for it; this is
// the backstop for a value that arrives some other way.
export function isPasswordValid(password: string): boolean {
  return !/\s/.test(password) && PASSWORD_REQUIREMENTS.every((requirement) => requirement.test(password));
}
