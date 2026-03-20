const identityEngine = require('../identity');
const tokenEngine = require('../token');

let storageAdapter = null;
let tokenExpiryMs = 24 * 60 * 60 * 1000;

const __init__ = (injectedAdapter, expiryMs) => {
    if (!injectedAdapter) throw new Error('Storage adapter is required');
    storageAdapter = injectedAdapter;
    if (Number.isFinite(expiryMs) && expiryMs > 0) {
        tokenExpiryMs = expiryMs;
    }
};

const requestEmailVerification = async (identifier) => {
    if (!storageAdapter) throw new Error('Email verification layer not initialized');

    const user = await identityEngine.findUserByIdentifier(identifier);
    if (!user) return null;

    if (user.email_verified) {
        return {
            userId: user.id,
            identifier: user.identifier,
            alreadyVerified: true,
        };
    }

    const rawToken = tokenEngine.generateResetToken();
    const tokenHash = tokenEngine.hashResetToken(rawToken);
    const expiresAt = new Date(Date.now() + tokenExpiryMs);

    await storageAdapter.createEmailVerificationToken(user.id, tokenHash, expiresAt);

    return {
        userId: user.id,
        identifier: user.identifier,
        rawToken,
        expiresAt,
        alreadyVerified: false,
    };
};

const verifyEmailWithToken = async (rawToken) => {
    if (!storageAdapter) throw new Error('Email verification layer not initialized');

    const tokenHash = tokenEngine.hashResetToken(rawToken);
    const record = await storageAdapter.findAndConsumeEmailVerificationToken(tokenHash);
    if (!record) throw new Error('INVALID_OR_EXPIRED_VERIFICATION_TOKEN');

    await storageAdapter.markEmailVerified(record.userId);
    return { userId: record.userId };
};

module.exports = {
    __init__,
    requestEmailVerification,
    verifyEmailWithToken,
};
