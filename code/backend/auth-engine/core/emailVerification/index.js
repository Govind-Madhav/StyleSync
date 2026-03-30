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

const requestRegistrationVerification = async ({
    identifier,
    password,
    metadata = {},
    name = null,
    phoneNumber = null,
}) => {
    if (!storageAdapter) throw new Error('Email verification layer not initialized');
    if (!identifier || !password) throw new Error('Identifier and password required');

    const existingUser = await identityEngine.findUserByIdentifier(identifier);
    if (existingUser) {
        throw new Error('IDENTIFIER_IN_USE');
    }

    const passwordHash = await identityEngine.hashPassword(password);
    const rawToken = tokenEngine.generateResetToken();
    const tokenHash = tokenEngine.hashResetToken(rawToken);
    const expiresAt = new Date(Date.now() + tokenExpiryMs);

    await storageAdapter.upsertPendingRegistration({
        identifier,
        passwordHash,
        name,
        phoneNumber,
        metadata,
        otpTokenHash: tokenHash,
        otpExpiresAt: expiresAt,
    });

    return {
        identifier,
        rawToken,
        expiresAt,
        alreadyVerified: false,
        pending: true,
    };
};

const resendVerification = async (identifier) => {
    if (!storageAdapter) throw new Error('Email verification layer not initialized');
    if (!identifier) return null;

    const pending = await storageAdapter.findPendingRegistrationByIdentifier(identifier);
    if (pending) {
        const rawToken = tokenEngine.generateResetToken();
        const tokenHash = tokenEngine.hashResetToken(rawToken);
        const expiresAt = new Date(Date.now() + tokenExpiryMs);

        await storageAdapter.updatePendingRegistrationToken(identifier, tokenHash, expiresAt);

        return {
            identifier,
            rawToken,
            expiresAt,
            alreadyVerified: false,
            pending: true,
        };
    }

    return requestEmailVerification(identifier);
};

const verifyEmailWithToken = async (rawToken) => {
    if (!storageAdapter) throw new Error('Email verification layer not initialized');

    const tokenHash = tokenEngine.hashResetToken(rawToken);

    const pending = await storageAdapter.findAndConsumePendingRegistrationToken(tokenHash);
    if (pending) {
        const parsedMetadata = (() => {
            try {
                return JSON.parse(pending.metadata || '{}');
            } catch {
                return {};
            }
        })();

        const userMetadata = {
            ...parsedMetadata,
            name: pending.name || parsedMetadata.name || null,
            phoneNumber: pending.phoneNumber || parsedMetadata.phoneNumber || null,
        };

        const user = await storageAdapter.createUser(pending.identifier, pending.passwordHash, userMetadata);
        await storageAdapter.markEmailVerified(user.id);
        return { userId: user.id, createdFromPending: true };
    }

    const record = await storageAdapter.findAndConsumeEmailVerificationToken(tokenHash);
    if (!record) throw new Error('INVALID_OR_EXPIRED_VERIFICATION_TOKEN');

    await storageAdapter.markEmailVerified(record.userId);
    return { userId: record.userId };
};

module.exports = {
    __init__,
    requestEmailVerification,
    requestRegistrationVerification,
    resendVerification,
    verifyEmailWithToken,
};
