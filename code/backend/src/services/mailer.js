import nodemailer from "nodemailer";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function looksLikeEmail(value) {
  return EMAIL_REGEX.test(String(value || "").trim());
}

const getHtmlTemplate = (title, message, token, expiresAt) => `
<div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f4f4f5; padding: 40px 20px; text-align: center;">
  <div style="max-width: 600px; margin: 0 auto; background: #ffffff; padding: 40px; border-radius: 16px; box-shadow: 0 10px 25px rgba(0,0,0,0.05);">
    <h1 style="color: #111827; font-size: 28px; margin-bottom: 20px; font-weight: 700;">${title}</h1>
    <p style="color: #4b5563; font-size: 16px; margin-bottom: 30px; line-height: 1.5;">
      ${message}
    </p>
    <div style="background-color: #f3f4f6; margin: 0 auto; width: fit-content; padding: 20px 40px; border-radius: 12px; font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #4338ca; border: 1px solid #e5e7eb;">
      ${token}
    </div>
    <p style="color: #6b7280; font-size: 14px; margin-top: 30px; line-height: 1.5;">
      This secure code will expire in <strong>${Math.max(1, Math.round((new Date(expiresAt) - Date.now()) / 60000))} minutes</strong>.<br>
      Please do not share this code with anyone.
    </p>
    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
    <p style="color: #9ca3af; font-size: 12px;">
      If you did not request this, you can safely ignore this email.<br>
      &copy; ${new Date().getFullYear()} StyleSync AI
    </p>
  </div>
</div>
`;

export function createMailer(config) {
  const hasPlaceholderSecret = String(config.smtpPass || "").toLowerCase().includes("your-gmail-app-password");
  const isConfigured = Boolean(
    config.smtpHost && config.smtpPort && config.smtpUser && config.smtpPass && config.smtpFrom && !hasPlaceholderSecret,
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
      return false;
    }

    if (!transporter) {
      console.warn("[Mailer] SMTP not configured. Email not sent.");
      return false;
    }

    try {
      await transporter.sendMail({
        from: config.smtpFrom,
        to,
        subject,
        text,
        html,
      });
      return true;
    } catch (error) {
      console.error("[Mailer] Failed to send email:", error?.message || error);
      return false;
    }
  }

  async function sendVerificationEmail({ to, token, expiresAt }) {
    const sent = await sendMail({
      to,
      subject: "Your StyleSync Verification Code",
      text: `Your StyleSync Verification OTP is: ${token}\n\nThis code expires at: ${new Date(expiresAt).toISOString()}`,
      html: getHtmlTemplate(
        "Welcome to StyleSync!",
        "To verify your email address and complete your registration, please enter the following One-Time Password (OTP) in the app.",
        token,
        expiresAt
      ),
    });

    if (!sent) {
      console.log(`[Mailer] Verification OTP for ${to}: ${token}`);
    }
  }

  async function sendPasswordResetEmail({ to, token, expiresAt }) {
    const sent = await sendMail({
      to,
      subject: "Reset your StyleSync Password",
      text: `Your password reset OTP is: ${token}\n\nThis code expires at: ${new Date(expiresAt).toISOString()}`,
      html: getHtmlTemplate(
        "Password Reset Request",
        "We received a request to reset your StyleSync password. Use the secure One-Time Password (OTP) below to create a new password.",
        token,
        expiresAt
      ),
    });

    if (!sent) {
      console.log(`[Mailer] Password reset OTP for ${to}: ${token}`);
    }
  }

  return {
    sendVerificationEmail,
    sendPasswordResetEmail,
  };
}
