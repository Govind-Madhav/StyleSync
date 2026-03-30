import nodemailer from "nodemailer";
import { config } from "../src/config.js";

const required = [
  ["SMTP_HOST", config.smtpHost],
  ["SMTP_PORT", config.smtpPort],
  ["SMTP_USER", config.smtpUser],
  ["SMTP_PASS", config.smtpPass],
  ["SMTP_FROM", config.smtpFrom],
];

const missing = required.filter(([, value]) => !value).map(([name]) => name);
if (missing.length > 0) {
  console.error(`SMTP_MISSING: ${missing.join(", ")}`);
  process.exit(1);
}

const transporter = nodemailer.createTransport({
  host: config.smtpHost,
  port: config.smtpPort,
  secure: config.smtpSecure,
  auth: {
    user: config.smtpUser,
    pass: config.smtpPass,
  },
});

try {
  await transporter.verify();
  console.log("SMTP_VERIFY_OK");
} catch (error) {
  console.error("SMTP_VERIFY_FAIL", error?.message || error);
  process.exit(1);
}
