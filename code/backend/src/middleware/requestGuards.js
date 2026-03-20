import rateLimit from "express-rate-limit";
import { config } from "../config.js";

export const apiRateLimiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  limit: config.rateLimitMaxRequests,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error: "Too many requests, slow down.",
  },
});
