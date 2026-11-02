export const SECOND_MS = 1000;
export const MINUTE_MS = 60_000;

export const PASSWORD_RESET = {
    codeLength: 6,
    // 10^codeLength: the number of possible codes.
    codeSpace: 1_000_000,
    // A code is refused from this long after it was sent.
    codeTtlMinutes: 5,
    // No new code until this long after the previous one.
    resendDelayMinutes: 2,
    // Wrong codes allowed per code: without a limit, 5 minutes is enough to try all of them.
    maxFailedAttempts: 5,
    // How long the reset page stays usable once the code is verified.
    resetTokenTtlMinutes: 10,
    resetTokenBytes: 32,
} as const;
