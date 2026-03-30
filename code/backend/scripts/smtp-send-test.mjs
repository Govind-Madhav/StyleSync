import nodemailer from "nodemailer";
import { config } from "../src/config.js";

const to = process.argv[2] || config.smtpUser;

const transporter = nodemailer.createTransport({
  host: config.smtpHost,
  port: config.smtpPort,
  secure: config.smtpSecure,
  auth: {
    user: config.smtpUser,
    pass: config.smtpPass,
  },
});

await transporter.sendMail({
  from: config.smtpFrom,
  to,
  subject: "StyleSync SMTP test",
  text: "SMTP test email from StyleSync backend.",
});

console.log(`SMTP_SEND_OK to ${to}`);
