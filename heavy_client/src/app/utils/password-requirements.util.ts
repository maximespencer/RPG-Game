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
  { label: 'Un caractère spécial (!@#$...)', test: (password) => /[^A-Za-z0-9]/.test(password) },
];

export function isPasswordValid(password: string): boolean {
  return PASSWORD_REQUIREMENTS.every((requirement) => requirement.test(password));
}
