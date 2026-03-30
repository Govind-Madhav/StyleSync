import dotenv from "dotenv";
import { resolve } from "node:path";

dotenv.config();

const rootDir = process.cwd();

export const config = {
  rootDir,
  port: Number(process.env.PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || "*",
  publicBaseUrl: process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 4000}`,
  appBaseUrl: process.env.APP_BASE_URL || process.env.CORS_ORIGIN || "http://localhost:5173",
  apiKey: process.env.API_KEY || "",
  jwtSecret: process.env.JWT_SECRET || "",
  accessExpiry: process.env.ACCESS_EXPIRY || "15m",
  refreshExpiryMs: Number(process.env.REFRESH_EXPIRY_MS || 7 * 24 * 60 * 60 * 1000),
  emailVerificationExpiryMs: Number(process.env.EMAIL_VERIFICATION_EXPIRY_MS || 24 * 60 * 60 * 1000),
  passwordResetExpiryMs: Number(process.env.PASSWORD_RESET_EXPIRY_MS || 60 * 60 * 1000),
  trustJwtClaims: String(process.env.TRUST_JWT_CLAIMS || "true").toLowerCase() === "true",
  smtpHost: process.env.SMTP_HOST || "",
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: String(process.env.SMTP_SECURE || "false").toLowerCase() === "true",
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  smtpFrom: process.env.SMTP_FROM || "",
  replicateApiToken: process.env.REPLICATE_API_TOKEN || "",
  replicateModel: process.env.REPLICATE_MODEL || "",
  replicateVersion: process.env.REPLICATE_VERSION || "",
  replicatePollMs: Number(process.env.REPLICATE_POLL_MS || 1500),
  replicatePersonInputKey: process.env.REPLICATE_PERSON_INPUT_KEY || "human_img",
  replicateClothInputKey: process.env.REPLICATE_CLOTH_INPUT_KEY || "garm_img",
  replicateCategory: process.env.REPLICATE_CATEGORY || "upper_body",
  replicateForceDc: String(process.env.REPLICATE_FORCE_DC || "").toLowerCase() === "true",
  replicateGarmentDescription: process.env.REPLICATE_GARMENT_DESCRIPTION || "",
  replicateCrop: String(process.env.REPLICATE_CROP || "false").toLowerCase() === "true",
  inferenceTimeoutMs: Number(process.env.INFERENCE_TIMEOUT_MS || 60000),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 10),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60000),
  rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 120),
  workerPollMs: Number(process.env.WORKER_POLL_MS || 1200),
  workerName: process.env.WORKER_NAME || "worker-default",
  maxJobAttempts: Number(process.env.MAX_JOB_ATTEMPTS || 3),
  processingTimeoutMs: Number(process.env.PROCESSING_TIMEOUT_MS || 120000),
  defaultListLimit: Number(process.env.DEFAULT_LIST_LIMIT || 20),
  maxListLimit: Number(process.env.MAX_LIST_LIMIT || 100),
  uploadsDir: resolve(rootDir, "uploads"),
  outputDir: resolve(rootDir, "output"),
};
