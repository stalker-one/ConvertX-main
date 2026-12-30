import crypto from "node:crypto";

import nodemailer from "nodemailer";

import {
  consumeVerificationRecord,
  createVerificationRecord,
  getLatestVerification,
  incrementVerificationAttempts,
  type VerificationPurpose,
} from "../db/db";
import { BRANDING } from "../helpers/env";

const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS_PER_EMAIL = 5;
const MAX_SENDS_PER_IP = 12;

const emailSendLog = new Map<string, number[]>();
const ipSendLog = new Map<string, number[]>();

export class EmailNotConfiguredError extends Error {
  constructor() {
    super(
      "Email delivery isn't configured yet. Set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS/MAIL_FROM in environment secrets to send verification codes.",
    );
    this.name = "EmailNotConfiguredError";
  }
}

export class RateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RateLimitError";
  }
}

function getMailConfig() {
  const resendApiKey = process.env.RESEND_API_KEY?.trim() || "";
  const smtpHost = process.env.SMTP_HOST?.trim() || "";
  const smtpPort = Number(process.env.SMTP_PORT) || 587;
  const smtpSecure = process.env.SMTP_SECURE?.toLowerCase() === "true" || smtpPort === 465;
  const smtpUser = process.env.SMTP_USER?.trim() || "";
  const smtpPass = process.env.SMTP_PASS || "";
  const mailFrom = process.env.MAIL_FROM?.trim() || "";

  if (resendApiKey) {
    return {
      provider: "resend" as const,
      resendApiKey,
      from: mailFrom || `${BRANDING} <onboarding@resend.dev>`,
    };
  }

  if (smtpHost) {
    return {
      provider: "smtp" as const,
      smtpHost,
      smtpPort,
      smtpSecure,
      smtpUser,
      smtpPass,
      from: mailFrom || smtpUser || `no-reply@${smtpHost}`,
    };
  }

  return null;
}

export function isEmailConfigured(): boolean {
  return getMailConfig() !== null;
}

export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  if (!domain) return email;
  if (local.length <= 2) {
    return `${local.charAt(0)}***@${domain}`;
  }
  return `${local.slice(0, 2)}${"*".repeat(Math.min(4, local.length - 2))}@${domain}`;
}

function hashOtpCode(code: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(code, Buffer.from(salt, "hex"), 32).toString("hex");
  return `${salt}:${derived}`;
}

function verifyOtpHash(code: string, storedHash: string): boolean {
  const [saltHex, expectedHex] = storedHash.split(":");
  if (!saltHex || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(code, Buffer.from(saltHex, "hex"), 32);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function pruneAndCheckLimit(map: Map<string, number[]>, key: string, maxCount: number): boolean {
  const now = Date.now();
  const recent = (map.get(key) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= maxCount) {
    map.set(key, recent);
    return false;
  }
  recent.push(now);
  map.set(key, recent);
  if (map.size > 2000) {
    const oldestKey = map.keys().next().value;
    if (oldestKey) map.delete(oldestKey);
  }
  return true;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildEmailContent(code: string, purpose: VerificationPurpose) {
  const safeBrand = escapeHtml(BRANDING);
  const title =
    purpose === "signup"
      ? "Verify your email address"
      : purpose === "email_change"
        ? "Confirm your new email address"
        : "Your sign-in verification code";
  const lead =
    purpose === "signup"
      ? `Use this 6-digit code to activate your ${BRANDING} account.`
      : purpose === "email_change"
        ? `Use this 6-digit code to confirm your new email address for ${BRANDING}.`
        : `Use this 6-digit code to complete signing in to ${BRANDING}.`;

  const subject = `${code} is your ${BRANDING} verification code`;
  const text = [
    `${title}`,
    "",
    lead,
    "",
    `Verification code: ${code}`,
    "",
    "This code expires in 10 minutes and can only be used once.",
    "If you did not request this email, you can safely ignore it.",
  ].join("\n");

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#060714;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f4f5ff;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background:#101128;border:1px solid rgba(148,163,255,0.22);border-radius:20px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 12px 28px;">
          <div style="font-size:18px;font-weight:800;letter-spacing:-0.02em;color:#f4f5ff;">
            ${safeBrand}
          </div>
          <h1 style="margin:16px 0 8px;font-size:22px;line-height:1.25;color:#ffffff;">${escapeHtml(title)}</h1>
          <p style="margin:0;font-size:14px;line-height:1.55;color:#a8add4;">${escapeHtml(lead)}</p>
        </td>
      </tr>
      <tr>
        <td style="padding:12px 28px 16px 28px;">
          <div style="background:#060714;border:1px solid rgba(34,211,238,0.4);border-radius:14px;padding:18px;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:0.28em;color:#22d3ee;">
            ${escapeHtml(code)}
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:4px 28px 28px 28px;font-size:12px;line-height:1.5;color:#7f85b2;">
          This code expires in <strong style="color:#f4f5ff;">10 minutes</strong> and works only once. If you didn't request this, you can safely ignore this email.
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

async function deliverEmail(to: string, subject: string, text: string, html: string): Promise<void> {
  const cfg = getMailConfig();
  if (!cfg) {
    throw new EmailNotConfiguredError();
  }

  if (cfg.provider === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: cfg.from,
        to: [to],
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      throw new Error(`Email service returned HTTP ${res.status}. Check RESEND_API_KEY and MAIL_FROM.`);
    }
    return;
  }

  const transporter = nodemailer.createTransport({
    host: cfg.smtpHost,
    port: cfg.smtpPort,
    secure: cfg.smtpSecure,
    auth: cfg.smtpUser ? { user: cfg.smtpUser, pass: cfg.smtpPass } : undefined,
  });

  await transporter.sendMail({
    from: cfg.from,
    to,
    subject,
    text,
    html,
  });
}

export function getResendCooldownSeconds(
  userId: number,
  email: string,
  purpose: VerificationPurpose,
): number {
  const latest = getLatestVerification(userId, email, purpose);
  if (!latest || latest.consumed === 1) return 0;
  const elapsed = Date.now() - new Date(latest.created_at).getTime();
  const remaining = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
  return remaining > 0 ? remaining : 0;
}

export async function issueAndSendVerificationCode(input: {
  userId: number;
  email: string;
  purpose: VerificationPurpose;
  clientIp?: string;
}): Promise<{ cooldownSeconds: number }> {
  if (!isEmailConfigured()) {
    throw new EmailNotConfiguredError();
  }

  const normEmail = input.email.trim().toLowerCase();
  const cooldown = getResendCooldownSeconds(input.userId, normEmail, input.purpose);
  if (cooldown > 0) {
    throw new RateLimitError(`Please wait ${cooldown}s before requesting another code.`);
  }

  if (!pruneAndCheckLimit(emailSendLog, normEmail, MAX_SENDS_PER_EMAIL)) {
    throw new RateLimitError("Too many verification codes sent to this email. Try again in 15 minutes.");
  }

  if (input.clientIp && !pruneAndCheckLimit(ipSendLog, input.clientIp, MAX_SENDS_PER_IP)) {
    throw new RateLimitError("Too many verification requests from this connection. Try again shortly.");
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  const codeHash = hashOtpCode(code);
  const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();

  const record = createVerificationRecord({
    userId: input.userId,
    email: normEmail,
    purpose: input.purpose,
    codeHash,
    expiresAt,
  });

  const { subject, text, html } = buildEmailContent(code, input.purpose);
  try {
    await deliverEmail(normEmail, subject, text, html);
  } catch (err) {
    consumeVerificationRecord(record.id);
    throw err;
  }

  return { cooldownSeconds: Math.ceil(RESEND_COOLDOWN_MS / 1000) };
}

export type VerifyOtpResult =
  | { ok: true }
  | { ok: false; error: string; expired?: boolean };

export function verifySubmittedCode(input: {
  userId: number;
  email: string;
  purpose: VerificationPurpose;
  code: string;
}): VerifyOtpResult {
  const cleaned = input.code.replace(/\s+/g, "").trim();
  if (!/^\d{6}$/.test(cleaned)) {
    return { ok: false, error: "Enter the 6-digit numeric code from your email." };
  }

  const record = getLatestVerification(input.userId, input.email, input.purpose);
  if (!record || record.consumed === 1) {
    return {
      ok: false,
      error: "No active verification code found. Request a new code below.",
      expired: true,
    };
  }

  if (Date.now() > new Date(record.expires_at).getTime()) {
    consumeVerificationRecord(record.id);
    return {
      ok: false,
      error: "That verification code has expired. Request a new code below.",
      expired: true,
    };
  }

  if (record.attempts >= MAX_ATTEMPTS) {
    consumeVerificationRecord(record.id);
    return {
      ok: false,
      error: "Too many incorrect attempts. Request a new code below.",
      expired: true,
    };
  }

  if (!verifyOtpHash(cleaned, record.code_hash)) {
    const used = incrementVerificationAttempts(record.id, MAX_ATTEMPTS);
    const left = Math.max(0, MAX_ATTEMPTS - used);
    if (left === 0) {
      return {
        ok: false,
        error: "Too many incorrect attempts. Please request a new verification code.",
        expired: true,
      };
    }
    return {
      ok: false,
      error: `Incorrect code. ${left} attempt${left === 1 ? "" : "s"} remaining.`,
    };
  }

  consumeVerificationRecord(record.id);
  return { ok: true };
}
