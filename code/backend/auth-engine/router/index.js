const express = require('express');
const identityEngine = require('../core/identity');
const sessionEngine = require('../core/session');
const tokenEngine = require('../core/token');
const claimsEngine = require('../core/claims');
const passwordResetEngine = require('../core/passwordReset');
const emailVerificationEngine = require('../core/emailVerification');
const events = require('../core/events');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?\d{7,15}$/;

const looksLikeEmail = (value) => EMAIL_REGEX.test(String(value || '').trim());

const getContext = (req) => ({
    requestIp: req.headers['x-forwarded-for'] || req.socket?.remoteAddress,
    userAgent: req.headers['user-agent'],
    tenant: req.headers['x-tenant-id'] || null
});

const handleLoginSuccess = async (user, req, res) => {
    try {
        const deviceInfo = { userAgent: req.headers['user-agent'] };
        const ipAddress = req.headers['x-forwarded-for'] || req.socket?.remoteAddress;
        const tenantId = req.headers['x-tenant-id'] || null;

        const { session, rawRefreshToken } = await sessionEngine.createSession({
            userId: user.id,
            deviceInfo,
            ipAddress,
            tenantId
        });

        const context = getContext(req);
        const claims = await claimsEngine.resolveClaims({
            userId: user.id,
            sessionId: session.sessionId,
            context
        });

        const payload = {
            sub: user.id,
            sid: session.sessionId,
            claims,
            tenant: tenantId
        };
        const accessToken = tokenEngine.generateAccessToken(payload);

        events.emit(events.EVENTS.LOGIN_SUCCESS, { userId: user.id, sessionId: session.sessionId });

        return res.json({
            accessToken,
            refreshToken: rawRefreshToken,
            sessionId: session.sessionId,
            expiresIn: tokenEngine.ACCESS_EXPIRY
        });
    } catch (err) {
        console.error('Login Logic Error:', err);
        return res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
    }
};

module.exports = function createRouter(options = {}) {
    const { externalAuthResolver } = options;
    const router = express.Router();

    // --- Register ---
    router.post('/register', async (req, res) => {
        try {
            const { email, identifier, password, metadata, name, phoneNumber } = req.body;
            const resolvedIdentifier = String(identifier || email || '').trim().toLowerCase();
            const normalizedName = String(name || '').trim();
            const normalizedPhone = String(phoneNumber || '').trim();

            if (!resolvedIdentifier || !password || !normalizedName || !normalizedPhone) {
                return res.status(400).json({ error: 'Email, password, name and phone number are required' });
            }

            if (!looksLikeEmail(resolvedIdentifier)) {
                return res.status(400).json({ error: 'A valid email address is required' });
            }

            if (!PHONE_REGEX.test(normalizedPhone)) {
                return res.status(400).json({ error: 'A valid phone number is required (7-15 digits, optional +)' });
            }

            if (String(password).length < 8) {
                return res.status(400).json({ error: 'Password must be at least 8 characters' });
            }

            const verification = await emailVerificationEngine.requestRegistrationVerification({
                identifier: resolvedIdentifier,
                password,
                metadata,
                name: normalizedName,
                phoneNumber: normalizedPhone,
            });
            if (verification && !verification.alreadyVerified) {
                events.emit(events.EVENTS.EMAIL_VERIFICATION_REQUESTED, {
                    userId: verification.userId || null,
                    identifier: verification.identifier,
                    rawToken: verification.rawToken,
                    expiresAt: verification.expiresAt
                });
            }

            return res.status(201).json({
                message: 'OTP sent. Please verify your email before login.'
            });
        } catch (err) {
            if (err.message === 'IDENTIFIER_IN_USE') {
                return res.status(409).json({ error: 'Identifier already exists' });
            }
            res.status(500).json({ error: err.message });
        }
    });

    // --- Login ---
    router.post('/login', async (req, res) => {
        try {
            const { email, identifier, password } = req.body;
            const resolvedIdentifier = identifier || email;

            if (!resolvedIdentifier || !password) {
                return res.status(400).json({ error: 'Identifier and password required' });
            }

            const user = await identityEngine.findUserByIdentifier(resolvedIdentifier);

            if (!user) {
                events.emit(events.EVENTS.LOGIN_FAILURE, { identifier: resolvedIdentifier, reason: 'USER_NOT_FOUND' });
                return res.status(401).json({ error: 'Invalid credentials' });
            }

            const isValid = await identityEngine.verifyPassword(user, password);
            if (!isValid) {
                events.emit(events.EVENTS.LOGIN_FAILURE, { userId: user.id, reason: 'INVALID_PASSWORD' });
                return res.status(401).json({ error: 'Invalid credentials' });
            }

            if (looksLikeEmail(user.identifier) && !user.email_verified) {
                return res.status(403).json({ error: 'EMAIL_NOT_VERIFIED' });
            }

            await handleLoginSuccess(user, req, res);
        } catch (err) {
            res.status(500).json({ error: err.message });
        }
    });

    // --- External auth (e.g. OAuth/SAML) – universal integration
    if (typeof externalAuthResolver === 'function') {
        router.post('/external', async (req, res) => {
            try {
                const { provider, token, profile } = req.body;
                if (!provider || !token) {
                    return res.status(400).json({ error: 'provider and token required' });
                }

                const result = await externalAuthResolver({ provider, token, profile, req });
                if (!result?.userId) {
                    return res.status(401).json({ error: 'Invalid or expired external token' });
                }

                const user = await identityEngine.findUserById(result.userId);
                if (!user) {
                    return res.status(401).json({ error: 'User not found' });
                }

                await handleLoginSuccess(user, req, res);
            } catch (err) {
                res.status(500).json({ error: err.message });
            }
        });
    }

    // --- Refresh ---
    router.post('/refresh', async (req, res) => {
        try {
            const { refreshToken, sessionId } = req.body;

            if (!refreshToken || !sessionId) {
                return res.status(400).json({ error: 'sessionId and refreshToken required' });
            }

            const { session, newRawRefreshToken } = await sessionEngine.rotateRefreshToken(sessionId, refreshToken);

            const user = await identityEngine.findUserById(session.userId);
            if (!user || (user.is_active === false && user.is_active !== undefined)) {
                await sessionEngine.revokeSession(sessionId);
                return res.status(403).json({ error: 'USER_DISABLED' });
            }

            const context = getContext(req);
            const claims = await claimsEngine.resolveClaims({
                userId: user.id,
                sessionId: session.sessionId,
                context
            });

            const tenant = session.tenantId == null ? context.tenant : session.tenantId;
            const payload = {
                sub: user.id,
                sid: session.sessionId,
                claims,
                tenant
            };
            const newAccessToken = tokenEngine.generateAccessToken(payload);

            return res.json({
                accessToken: newAccessToken,
                refreshToken: newRawRefreshToken,
                sessionId: session.sessionId
            });
        } catch (err) {
            return res.status(401).json({ error: err.message });
        }
    });

    // --- Logout ---
    router.post('/logout', async (req, res) => {
        try {
            const { sessionId } = req.body;
            if (!sessionId) {
                return res.status(400).json({ error: 'sessionId required' });
            }

            await sessionEngine.revokeSession(sessionId);
            return res.json({ message: 'Session revoked successfully' });
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    });

    // --- Forgot password ---
    router.post('/forgot-password', async (req, res) => {
        try {
            const { email, identifier } = req.body;
            const resolvedIdentifier = identifier || email;

            if (!resolvedIdentifier) {
                return res.status(400).json({ error: 'Identifier or email required' });
            }

            const result = await passwordResetEngine.requestPasswordReset(resolvedIdentifier);

            // Always return 200 to avoid leaking whether the user exists
            if (result) {
                events.emit(events.EVENTS.PASSWORD_RESET_REQUESTED, {
                    userId: result.userId,
                    identifier: result.identifier,
                    rawToken: result.rawToken,
                    expiresAt: result.expiresAt
                });
            }

            return res.json({
                message: 'If an account exists for this identifier, a reset link has been sent.'
            });
        } catch (err) {
            res.status(500).json({ error: err.message });
        }
    });

    // --- Resend email verification ---
    router.post('/resend-verification', async (req, res) => {
        try {
            const { email, identifier } = req.body;
            const resolvedIdentifier = identifier || email;

            if (!resolvedIdentifier) {
                return res.status(400).json({ error: 'Identifier or email required' });
            }

            const verification = await emailVerificationEngine.resendVerification(resolvedIdentifier);
            if (verification && !verification.alreadyVerified) {
                events.emit(events.EVENTS.EMAIL_VERIFICATION_REQUESTED, {
                    userId: verification.userId || null,
                    identifier: verification.identifier,
                    rawToken: verification.rawToken,
                    expiresAt: verification.expiresAt
                });
            }

            return res.json({
                message: 'If an unverified account exists for this identifier, a verification link has been sent.'
            });
        } catch (err) {
            res.status(500).json({ error: err.message });
        }
    });

    // --- Verify email ---
    router.post('/verify-email', async (req, res) => {
        try {
            const { token } = req.body;

            if (!token) {
                return res.status(400).json({ error: 'token required' });
            }

            const result = await emailVerificationEngine.verifyEmailWithToken(token);
            events.emit(events.EVENTS.EMAIL_VERIFIED, { userId: result.userId });

            return res.json({ message: 'Email verified successfully' });
        } catch (err) {
            if (err.message === 'INVALID_OR_EXPIRED_VERIFICATION_TOKEN') {
                return res.status(400).json({ error: err.message });
            }

            res.status(500).json({ error: err.message });
        }
    });

    // --- Reset password (with token from email link) ---
    router.post('/reset-password', async (req, res) => {
        try {
            const { token, newPassword } = req.body;

            if (!token || !newPassword) {
                return res.status(400).json({ error: 'token and newPassword required' });
            }

            if (newPassword.length < 8) {
                return res.status(400).json({ error: 'Password must be at least 8 characters' });
            }

            await passwordResetEngine.resetPasswordWithToken(token, newPassword);
            events.emit(events.EVENTS.PASSWORD_RESET_COMPLETED, {});

            return res.json({ message: 'Password has been reset successfully' });
        } catch (err) {
            if (err.message === 'INVALID_OR_EXPIRED_RESET_TOKEN') {
                return res.status(400).json({ error: err.message });
            }
            res.status(500).json({ error: err.message });
        }
    });

    return router;
};
