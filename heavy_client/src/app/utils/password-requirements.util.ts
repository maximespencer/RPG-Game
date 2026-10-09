import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@app/consts/auth-consts';

export interface PasswordRequirement {
    // A translation key (see assets/i18n/*.json), not display text - PASSWORD_MIN_LENGTH/MAX_LENGTH
    // never change at runtime, so the key's translation bakes the numbers in directly instead of
    // interpolating them.
    label: string;
    test: (password: string) => boolean;
}

export const PASSWORD_REQUIREMENTS: PasswordRequirement[] = [
    {
        label: 'auth.passwordRuleLength',
        test: (password) => password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    },
    { label: 'auth.passwordRuleUppercase', test: (password) => /[A-Z]/.test(password) },
    { label: 'auth.passwordRuleLowercase', test: (password) => /[a-z]/.test(password) },
    { label: 'auth.passwordRuleDigit', test: (password) => /[0-9]/.test(password) },
    // A space is not a special character: passwords may not contain any (see isPasswordValid).
    { label: 'auth.passwordRuleSpecial', test: (password) => /[^A-Za-z0-9\s]/.test(password) },
];

// The fields keep spaces out (NoWhitespaceDirective), so no checklist line is needed for it; this is
// the backstop for a value that arrives some other way.
export function isPasswordValid(password: string): boolean {
    return !/\s/.test(password) && PASSWORD_REQUIREMENTS.every((requirement) => requirement.test(password));
}
