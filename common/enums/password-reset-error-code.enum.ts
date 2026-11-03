export enum PasswordResetErrorCode {
    // A new code was asked for less than PASSWORD_RESET.resendDelayMs after the previous one.
    ResendTooSoon = 'RESEND_TOO_SOON',
    // Wrong code, already used, replaced by a newer one, or none was ever sent.
    InvalidCode = 'INVALID_CODE',
    ExpiredCode = 'EXPIRED_CODE',
    // Too many wrong codes: a new code has to be requested.
    TooManyAttempts = 'TOO_MANY_ATTEMPTS',
    // The token from a verified code is unknown, already used or expired.
    InvalidResetToken = 'INVALID_RESET_TOKEN',
    WeakPassword = 'WEAK_PASSWORD',
}
