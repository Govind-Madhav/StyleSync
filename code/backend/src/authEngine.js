import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Auth = require("../auth-engine/index.js");
const PrismaStorageAdapter = require("../auth-engine/adapters/storage/prisma.js");

export function createAuthSystem(config) {
  const storageAdapter = new PrismaStorageAdapter();

  const claimsResolver = async ({ userId, context }) => ({
    roles: ["user"],
    tenant: context?.tenant || "default",
    userId,
  });

  const policyResolver = async () => true;

  return Auth.init({
    storageAdapter,
    claimsResolver,
    policyResolver,
    jwtSecret: config.jwtSecret,
    accessExpiry: config.accessExpiry,
    refreshExpiryMs: config.refreshExpiryMs,
    emailVerificationExpiryMs: config.emailVerificationExpiryMs,
    trustJwtClaims: config.trustJwtClaims,
  });
}
