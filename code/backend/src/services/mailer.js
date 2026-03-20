import nodemailer from "nodemailer";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function looksLikeEmail(value) {
  return EMAIL_REGEX.test(String(value || "").trim());
}

export function createMailer(config) {
  const isConfigured = Boolean(
    config.smtpHost && config.smtpPort && config.smtpUser && config.smtpPass && config.smtpFrom,
  );

  const transporter = isConfigured
    ? nodemailer.createTransport({
        host: config.smtpHost,
        port: config.smtpPort,
        secure: config.smtpSecure,
        auth: {
          user: config.smtpUser,
          pass: config.smtpPass,
        },
      })
    : null;

  async function sendMail({ to, subject, text, html }) {
    if (!looksLikeEmail(to)) {
      return;
    }

    if (!transporter) {
      console.warn("[Mailer] SMTP not configured. Email not sent.");
      console.warn("[Mailer] Intended recipient:", to);
      console.warn("[Mailer] Subject:", subject);
      return;
    }

    await transporter.sendMail({
      from: config.smtpFrom,
      to,
      subject,
      text,
      html,
    });
  }

  async function sendVerificationEmail({ to, token, expiresAt }) {
    const verifyUrl = `${config.appBaseUrl}/verify-email?token=${encodeURIComponent(token)}`;

    await sendMail({
      to,
      subject: "Verify your StyleSync account",
      text: `Welcome to StyleSync! Verify your account by visiting: ${verifyUrl}\n\nThis link expires at: ${new Date(expiresAt).toISOString()}`,
      html: `<p>Welcome to <strong>StyleSync</strong>!</p><p>Verify your account by clicking <a href="${verifyUrl}">this link</a>.</p><p>This link expires at: ${new Date(expiresAt).toISOString()}</p>`,
    });
  }

  async function sendPasswordResetEmail({ to, token, expiresAt }) {
    const resetUrl = `${config.appBaseUrl}/reset-password?token=${encodeURIComponent(token)}`;

    await sendMail({
      to,
      subject: "Reset your StyleSync password",
      text: `Reset your password by visiting: ${resetUrl}\n\nThis link expires at: ${new Date(expiresAt).toISOString()}`,
      html: `<p>We received a password reset request.</p><p>Reset your password by clicking <a href="${resetUrl}">this link</a>.</p><p>This link expires at: ${new Date(expiresAt).toISOString()}</p>`,
    });
  }

  return {
    sendVerificationEmail,
    sendPasswordResetEmail,
  };
}
