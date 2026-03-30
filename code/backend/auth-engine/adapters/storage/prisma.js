const { PrismaClient } = require('@prisma/client');
const { randomUUID } = require('node:crypto');

const ADJECTIVES = ['brisk', 'calm', 'eager', 'fuzzy', 'lucky', 'mellow', 'noble', 'swift'];
const NOUNS = ['otter', 'falcon', 'panda', 'sparrow', 'fox', 'lynx', 'tiger', 'whale'];

const randomItem = (items) => items[Math.floor(Math.random() * items.length)];

const generateReadableUserId = () => {
    const suffix = Math.random().toString(36).slice(2, 6);
    return `usr_${randomItem(ADJECTIVES)}_${randomItem(NOUNS)}_${suffix}`;
};

class PrismaStorageAdapter {
    constructor() {
        this.prisma = new PrismaClient();
    }

    async generateUniqueUserId() {
        for (let attempt = 0; attempt < 8; attempt += 1) {
            const candidate = generateReadableUserId();
            const existing = await this.prisma.authUser.findUnique({ where: { id: candidate } });
            if (!existing) {
                return candidate;
            }
        }

        return `usr_${randomUUID()}`;
    }

    async createUser(identifier, passwordHash, metadata = {}) {
        try {
            const generatedId = await this.generateUniqueUserId();
            const user = await this.prisma.authUser.create({
                data: {
                    id: generatedId,
                    identifier,
                    passwordHash,
                    metadata: typeof metadata === 'string' ? metadata : JSON.stringify(metadata || {}),
                },
            });

            return {
                ...user,
                password_hash: user.passwordHash,
            };
        } catch (error) {
            if (error?.code === 'P2002') {
                throw new Error('User already exists');
            }
            throw error;
        }
    }

    async findUserByIdentifier(identifier) {
        const user = await this.prisma.authUser.findUnique({
            where: { identifier },
        });

        if (!user) {
            return null;
        }

        return {
            ...user,
            password_hash: user.passwordHash,
            is_active: user.isActive,
            email_verified: user.emailVerified,
        };
    }

    async findUserById(id) {
        const user = await this.prisma.authUser.findUnique({
            where: { id },
        });

        if (!user) {
            return null;
        }

        return {
            ...user,
            password_hash: user.passwordHash,
            is_active: user.isActive,
            email_verified: user.emailVerified,
        };
    }

    async updatePassword(userId, newPasswordHash) {
        await this.prisma.authUser.update({
            where: { id: userId },
            data: {
                passwordHash: newPasswordHash,
            },
        });

        return true;
    }

    async createSession({ sessionId, userId, refreshTokenHash, tenantId, expiresAt }) {
        const session = await this.prisma.authSession.create({
            data: {
                sessionId,
                userId,
                refreshTokenHash,
                tenantId: tenantId || null,
                expiresAt,
            },
        });

        return {
            ...session,
            tenantId: session.tenantId ?? null,
        };
    }

    async findSession(sessionId) {
        const session = await this.prisma.authSession.findUnique({
            where: { sessionId },
        });

        if (!session) {
            return null;
        }

        return {
            ...session,
            tenantId: session.tenantId ?? null,
        };
    }

    async updateSessionToken(sessionId, newRefreshTokenHash, expiresAt) {
        await this.prisma.authSession.update({
            where: { sessionId },
            data: {
                refreshTokenHash: newRefreshTokenHash,
                expiresAt,
            },
        });

        return true;
    }

    async revokeSession(sessionId) {
        await this.prisma.authSession.update({
            where: { sessionId },
            data: {
                revoked: true,
            },
        });

        return true;
    }

    async deleteExpiredSessions() {
        const now = new Date();
        const deleted = await this.prisma.authSession.deleteMany({
            where: {
                expiresAt: {
                    lt: now,
                },
            },
        });
        return deleted.count;
    }

    async createPasswordResetToken(userId, tokenHash, expiresAt) {
        const token = await this.prisma.authPasswordResetToken.create({
            data: {
                id: `reset_${randomUUID()}`,
                userId,
                tokenHash,
                expiresAt,
            },
        });

        return token;
    }

    async findAndConsumePasswordResetToken(tokenHash) {
        const now = new Date();

        const token = await this.prisma.authPasswordResetToken.findFirst({
            where: {
                tokenHash,
                expiresAt: {
                    gt: now,
                },
                usedAt: null,
            },
            orderBy: {
                createdAt: 'desc',
            },
        });

        if (!token) {
            return null;
        }

        await this.prisma.authPasswordResetToken.update({
            where: { id: token.id },
            data: { usedAt: now },
        });

        return { userId: token.userId };
    }

    async createEmailVerificationToken(userId, tokenHash, expiresAt) {
        const token = await this.prisma.authEmailVerificationToken.create({
            data: {
                id: `verify_${randomUUID()}`,
                userId,
                tokenHash,
                expiresAt,
            },
        });

        return token;
    }

    async findAndConsumeEmailVerificationToken(tokenHash) {
        const now = new Date();

        const token = await this.prisma.authEmailVerificationToken.findFirst({
            where: {
                tokenHash,
                expiresAt: {
                    gt: now,
                },
                usedAt: null,
            },
            orderBy: {
                createdAt: 'desc',
            },
        });

        if (!token) {
            return null;
        }

        await this.prisma.authEmailVerificationToken.update({
            where: { id: token.id },
            data: { usedAt: now },
        });

        return { userId: token.userId };
    }

    async markEmailVerified(userId) {
        await this.prisma.authUser.update({
            where: { id: userId },
            data: {
                emailVerified: true,
                emailVerifiedAt: new Date(),
            },
        });

        return true;
    }

    async findPendingRegistrationByIdentifier(identifier) {
        return this.prisma.authPendingRegistration.findUnique({
            where: { identifier },
        });
    }

    async upsertPendingRegistration({
        identifier,
        passwordHash,
        name = null,
        phoneNumber = null,
        metadata = {},
        otpTokenHash,
        otpExpiresAt,
    }) {
        const payload = {
            passwordHash,
            name,
            phoneNumber,
            metadata: typeof metadata === 'string' ? metadata : JSON.stringify(metadata || {}),
            otpTokenHash,
            otpExpiresAt,
        };

        return this.prisma.authPendingRegistration.upsert({
            where: { identifier },
            update: payload,
            create: {
                identifier,
                ...payload,
            },
        });
    }

    async updatePendingRegistrationToken(identifier, otpTokenHash, otpExpiresAt) {
        return this.prisma.authPendingRegistration.update({
            where: { identifier },
            data: {
                otpTokenHash,
                otpExpiresAt,
            },
        });
    }

    async findAndConsumePendingRegistrationToken(otpTokenHash) {
        const now = new Date();
        const pending = await this.prisma.authPendingRegistration.findFirst({
            where: {
                otpTokenHash,
                otpExpiresAt: {
                    gt: now,
                },
            },
        });

        if (!pending) {
            return null;
        }

        await this.prisma.authPendingRegistration.delete({
            where: { id: pending.id },
        });

        return pending;
    }
}

module.exports = PrismaStorageAdapter;
