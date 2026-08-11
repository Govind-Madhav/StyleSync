const request = require('supertest');
const express = require('express');
const Auth = require('../../index');
const MockStorageAdapter = require('../../adapters/storage/mock');

describe('Security Integrations & Attack Resistance', () => {
    let app, authSystem, mockAdapter, sessionId, oldRefreshToken, currentRefreshToken;
    let verificationTokens;

    beforeAll(() => {
        app = express();
        app.use(express.json());

        mockAdapter = new MockStorageAdapter();
        const mockClaimsResolver = async () => ({ roles: [] });
        const mockPolicyResolver = async () => true;

        authSystem = Auth.init({
            storageAdapter: mockAdapter,
            claimsResolver: mockClaimsResolver,
            policyResolver: mockPolicyResolver,
            jwtSecret: 'super-secret'
        });

        verificationTokens = new Map();
        authSystem.onEmailVerificationRequested(({ identifier, rawToken }) => {
            verificationTokens.set(identifier, rawToken);
        });

        app.use('/auth', authSystem.router);
    });

    test('Setup: Register and Login', async () => {
        const registerRes = await request(app).post('/auth/register').send({
            email: 'sec@test.com',
            password: 'secure_pass_123',
            name: 'Security Tester',
            phoneNumber: '+15557654321',
        });
        expect(registerRes.statusCode).toBe(201);

        const verificationToken = verificationTokens.get('sec@test.com');
        expect(verificationToken).toBeDefined();

        const verifyRes = await request(app)
            .post('/auth/verify-email')
            .send({ token: verificationToken });
        expect(verifyRes.statusCode).toBe(200);

        const loginRes = await request(app)
            .post('/auth/login')
            .send({ email: 'sec@test.com', password: 'secure_pass_123' });

        expect(loginRes.statusCode).toBe(200);
        oldRefreshToken = loginRes.body.refreshToken;
        sessionId = loginRes.body.sessionId;
        expect(sessionId).toBeDefined();
        expect(oldRefreshToken).toBeDefined();
    });

    test('1. Refresh Token Rotation (Happy Path)', async () => {
        const res = await request(app)
            .post('/auth/refresh')
            .send({ refreshToken: oldRefreshToken, sessionId });

        expect(res.statusCode).toBe(200);
        currentRefreshToken = res.body.refreshToken;
    });

    test('2. Replay Attack Detection (Reusing old token)', async () => {
        // Attack: Try to use the oldRefreshToken again after it was rotated
        const res = await request(app)
            .post('/auth/refresh')
            .send({ refreshToken: oldRefreshToken, sessionId });

        expect(res.statusCode).toBe(401);
        expect(res.body.error).toBe('INVALID_REFRESH_TOKEN');

        // In a highly advanced system, detecting this could trigger automatic revocation
        // of the active session as well, as it implies token theft. For now, it just rejects.
    });

    test('3. Revoked session prevents refresh', async () => {
        // Manually revoke the session
        await mockAdapter.revokeSession(sessionId);

        // Attacker tries to refresh with the currently valid token
        const res = await request(app)
            .post('/auth/refresh')
            .send({ refreshToken: currentRefreshToken, sessionId });

        expect(res.statusCode).toBe(401);
        expect(res.body.error).toBe('SESSION_REVOKED');
    });

    test('4. Token Tampering on Protected Route', async () => {
        // Standard JWT tampering
        const tamperedToken = 'REDACTED';

        app.get('/api/secret', authSystem.authenticate, (req, res) => res.json({ access: true }));

        const res = await request(app)
            .get('/api/secret')
            .set('Authorization', `Bearer ${tamperedToken}`);

        expect(res.statusCode).toBe(401);
        expect(res.body.error).toBe('INVALID_TOKEN');
    });
});
