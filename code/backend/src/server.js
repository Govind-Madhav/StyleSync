import express from "express";
import cors from "cors";
import helmet from "helmet";
import tryonRouter from "./routes/tryon.js";
import { prisma } from "./lib/prisma.js";
import { config } from "./config.js";
import { apiRateLimiter } from "./middleware/requestGuards.js";
import { createAuthSystem } from "./authEngine.js";
import { createMailer } from "./services/mailer.js";

const app = express();
const authSystem = createAuthSystem(config);
const mailer = createMailer(config);

function isAllowedCorsOrigin(origin) {
  if (!origin) {
    return true;
  }

  if (config.corsOrigin === "*") {
    return true;
  }

  if (origin === config.corsOrigin) {
    return true;
  }

  try {
    const requestOrigin = new URL(origin);
    const configuredOrigin = new URL(config.corsOrigin);

    const isLocalRequestHost =
      requestOrigin.hostname === "localhost" ||
      requestOrigin.hostname === "127.0.0.1";

    const isLocalConfiguredHost =
      configuredOrigin.hostname === "localhost" ||
      configuredOrigin.hostname === "127.0.0.1";

    // In local dev, allow Vite fallback ports (5173, 5174, 5175, ...).
    if (
      isLocalRequestHost &&
      isLocalConfiguredHost &&
      requestOrigin.protocol === configuredOrigin.protocol
    ) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

authSystem.onEmailVerificationRequested(({ identifier, rawToken, expiresAt }) => {
  void mailer.sendVerificationEmail({
    to: identifier,
    token: rawToken,
    expiresAt,
  });
});

authSystem.onPasswordResetRequested(({ identifier, rawToken, expiresAt }) => {
  void mailer.sendPasswordResetEmail({
    to: identifier,
    token: rawToken,
    expiresAt,
  });
});

if (!config.jwtSecret) {
  throw new Error("JWT_SECRET is required to run the backend auth engine");
}

app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedCorsOrigin(origin)) {
        return callback(null, true);
      }

      return callback(new Error("CORS_ORIGIN_NOT_ALLOWED"));
    },
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(apiRateLimiter);
app.use(
  "/output",
  express.static(config.outputDir, {
    setHeaders: (res) => {
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    },
  }),
);

app.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const [queued, processing] = await Promise.all([
      prisma.tryOnJob.count({ where: { status: "QUEUED" } }),
      prisma.tryOnJob.count({ where: { status: "PROCESSING" } }),
    ]);

    res.json({
      status: "ok",
      service: "stylesync-api",
      database: "connected",
      queue: {
        queued,
        processing,
      },
    });
  } catch {
    res.status(503).json({
      status: "degraded",
      service: "stylesync-api",
      database: "unreachable",
    });
  }
});

app.use("/auth", authSystem.router);
app.use("/api/tryon", authSystem.authenticate, tryonRouter);

app.use((req, res) => {
  res.status(404).json({
    error: "NOT_FOUND",
    path: req.originalUrl,
    method: req.method,
  });
});

app.use((err, _req, res, _next) => {
  // Handle malformed JSON payloads from express.json
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({ error: "INVALID_JSON_PAYLOAD" });
  }

  const status = Number.isInteger(err?.status) ? err.status : 500;
  const message =
    status >= 500
      ? "INTERNAL_SERVER_ERROR"
      : err?.message || "REQUEST_FAILED";

  return res.status(status).json({ error: message });
});

const server = app.listen(config.port, () => {
  console.log(`StyleSync API listening on port ${config.port}`);
});

async function shutdown() {
  await prisma.$disconnect();
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => {
  void shutdown();
});

process.on("SIGTERM", () => {
  void shutdown();
});
