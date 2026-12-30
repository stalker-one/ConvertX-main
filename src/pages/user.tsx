import crypto from "node:crypto";

import bcrypt from "bcryptjs";
import type { FastifyInstance, FastifyRequest } from "fastify";

import { BaseHtml } from "../components/base";
import { Header } from "../components/header";
import db, { setUserEmailVerified, type VerificationPurpose } from "../db/db";
import { User } from "../db/types";
import { clearCookieOptions, getCookieOptions } from "../helpers/cookies";
import {
  ACCOUNT_REGISTRATION,
  ALLOW_UNAUTHENTICATED,
  BRANDING,
  HIDE_HISTORY,
  WEBROOT,
} from "../helpers/env";
import {
  EmailNotConfiguredError,
  getResendCooldownSeconds,
  isEmailConfigured,
  issueAndSendVerificationCode,
  maskEmail,
  RateLimitError,
  verifySubmittedCode,
} from "../services/emailOtp";
import { verifyFirebaseIdToken } from "../services/firebaseVerify";
import { requireAuth, sendHtml, verifyAuthToken } from "../services/user";

export let FIRST_RUN = db.query("SELECT * FROM users").get() === null || false;

const ANON_ID_THRESHOLD = 2 ** 24;
const PENDING_COOKIE_NAME = "cx_pending";
const PENDING_TTL_SECONDS = 15 * 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface PendingChallenge {
  uid: string;
  email: string;
  purpose: VerificationPurpose;
}

function isRegisteredUserId(id: string | undefined): boolean {
  if (!id) return false;
  const numericId = Number.parseInt(id, 10);
  return Number.isFinite(numericId) && numericId > 0 && numericId < ANON_ID_THRESHOLD;
}

function readPendingChallenge(req: FastifyRequest): PendingChallenge | null {
  const token = req.cookies[PENDING_COOKIE_NAME];
  if (!token) return null;
  try {
    const payload = req.server.jwt.verify<Partial<PendingChallenge> & { kind?: string }>(token);
    if (
      payload?.kind !== "email_otp" ||
      typeof payload.uid !== "string" ||
      typeof payload.email !== "string" ||
      (payload.purpose !== "signup" && payload.purpose !== "login" && payload.purpose !== "email_change")
    ) {
      return null;
    }
    return {
      uid: payload.uid,
      email: payload.email.trim().toLowerCase(),
      purpose: payload.purpose,
    };
  } catch {
    return null;
  }
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      class="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-200"
      role="alert"
    >
      <p safe>{message}</p>
    </div>
  );
}

function InfoBanner({ message }: { message: string }) {
  return (
    <div
      class="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-4 py-2.5 text-sm text-cyan-800 dark:text-cyan-200"
      role="status"
    >
      <p safe>{message}</p>
    </div>
  );
}

function SuccessBanner({ message }: { message: string }) {
  return (
    <div
      class="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200"
      role="status"
    >
      <p safe>{message}</p>
    </div>
  );
}

function MailSetupNotice() {
  if (isEmailConfigured()) return null;
  return (
    <p class="rounded-xl border border-line bg-subtle px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
      Email verification codes require a mail provider (<span class="font-mono text-[11px]">RESEND_API_KEY</span> or SMTP secrets).
      To sign in right now without configuring email, use the Google button above.
    </p>
  );
}

function GoogleSignInBlock({
  label = "Continue with Google",
  showDivider = true,
}: {
  label?: string;
  showDivider?: boolean;
}) {
  return (
    <div class="space-y-3">
      <div
        id="firebase-auth-error"
        class="hidden rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-200"
        role="alert"
      />
      <button
        type="button"
        data-firebase-google-login="true"
        data-default-label={label}
        class="flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-line bg-canvas px-4 text-sm font-semibold text-ink shadow-sm transition-colors hover:border-line-strong hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
      >
        <svg class="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        <span>{label}</span>
      </button>
      <p class="text-center text-xs text-ink-muted">
        Verified automatically by Google — no mail setup required.
      </p>
      {showDivider ? (
        <div class="relative flex items-center py-1">
          <div class="grow border-t border-line" />
          <span class="mx-3 shrink-0 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            or use email &amp; password
          </span>
          <div class="grow border-t border-line" />
        </div>
      ) : null}
    </div>
  );
}

function AuthShell({
  title,
  accent,
  subtitle,
  badge,
  children,
}: {
  title: string;
  accent?: string;
  subtitle: string;
  badge: string;
  children: JSX.Element;
}) {
  return (
    <main class="relative flex w-full flex-1 items-center justify-center overflow-hidden bg-subtle px-4 py-10 sm:py-16">
      <div
        aria-hidden="true"
        class="pointer-events-none absolute left-1/2 top-[-6rem] h-80 w-[40rem] -translate-x-1/2 rounded-full bg-violet-600/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        class="pointer-events-none absolute bottom-0 right-[12%] h-56 w-64 rounded-full bg-cyan-500/12 blur-3xl"
      />
      <div class="cx-glass relative w-full max-w-md space-y-6 rounded-3xl p-6 shadow-2xl shadow-violet-950/25 sm:p-8">
        <div class="space-y-3 text-center">
          <div class="mx-auto cx-grad grid h-12 w-12 place-items-center rounded-2xl text-white shadow-lg shadow-violet-600/35">
            <svg
              class="h-6 w-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2.2"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
              />
            </svg>
          </div>
          <div class="inline-flex items-center gap-2 rounded-full border border-line bg-canvas/50 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-accent">
            {badge}
          </div>
          <h1 class="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {title}
            {accent ? (
              <>
                {" "}
                <span class="cx-grad-text">{accent}</span>
              </>
            ) : null}
          </h1>
          <p class="text-sm leading-relaxed text-ink-secondary" safe>
            {subtitle}
          </p>
        </div>
        {children}
      </div>
    </main>
  );
}

function LoginPage({ error, info, email = "" }: { error?: string; info?: string; email?: string }) {
  const emailReady = isEmailConfigured();
  const loginForm = (
    <form method="post" class="flex flex-col gap-4">
      <MailSetupNotice />
      {info ? <InfoBanner message={info} /> : null}
      {error ? <ErrorBanner message={error} /> : null}
      <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
        Email
        <input
          type="email"
          name="email"
          class="input-field h-11"
          placeholder="you@example.com"
          autocomplete="email"
          value={email}
          required
        />
      </label>
      <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
        Password
        <input
          type="password"
          name="password"
          class="input-field h-11"
          placeholder="Enter your password"
          autocomplete="current-password"
          required
        />
      </label>
      <button type="submit" class="btn-primary mt-1 h-11 w-full">
        Continue with verification code
      </button>
    </form>
  );

  return (
    <BaseHtml webroot={WEBROOT} title="ConvertX — Sign in">
      <>
        <Header
          webroot={WEBROOT}
          branding={BRANDING}
          accountRegistration={ACCOUNT_REGISTRATION}
          allowUnauthenticated={ALLOW_UNAUTHENTICATED}
          hideHistory={HIDE_HISTORY}
          isRegisteredUser={false}
        />
        <AuthShell
          badge="Verified Account Sign In"
          title="Welcome"
          accent="back"
          subtitle="Continue with Google for instant verified access across ConvertX."
        >
          <div class="flex flex-col gap-4">
            <GoogleSignInBlock label="Continue with Google" showDivider={emailReady} />
            {emailReady ? (
              loginForm
            ) : (
              <details
                open={Boolean(error || info)}
                class="group rounded-xl border border-line bg-subtle/50 px-3.5 py-2.5"
              >
                <summary class="cursor-pointer list-none text-center text-xs font-medium text-ink-secondary transition-colors hover:text-ink">
                  Email &amp; password sign-in (optional)
                </summary>
                <div class="mt-3 pt-3 border-t border-line">{loginForm}</div>
              </details>
            )}
            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-ink-secondary">
              {ACCOUNT_REGISTRATION ? (
                <a href={`${WEBROOT}/register`} class="font-semibold text-cyan-accent hover:underline">
                  Create account
                </a>
              ) : (
                <span />
              )}
              <a href={`${WEBROOT}/`} class="hover:text-ink hover:underline">
                Back to converter →
              </a>
            </div>
          </div>
        </AuthShell>
        <script src={`${WEBROOT}/firebaseAuth.js`} defer />
      </>
    </BaseHtml>
  );
}

function RegisterPage({ error, email = "" }: { error?: string; email?: string }) {
  const emailReady = isEmailConfigured();
  const registerForm = (
    <form method="post" class="flex flex-col gap-4">
      <MailSetupNotice />
      {error ? <ErrorBanner message={error} /> : null}
      <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
        Email
        <input
          type="email"
          name="email"
          class="input-field h-11"
          placeholder="you@example.com"
          autocomplete="email"
          value={email}
          required
        />
      </label>
      <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
        Password
        <input
          type="password"
          name="password"
          class="input-field h-11"
          placeholder="At least 6 characters"
          autocomplete="new-password"
          minlength={6}
          required
        />
      </label>
      <button type="submit" class="btn-primary mt-1 h-11 w-full">
        Create account &amp; send code
      </button>
    </form>
  );

  return (
    <BaseHtml webroot={WEBROOT} title="ConvertX — Register">
      <>
        <Header
          webroot={WEBROOT}
          branding={BRANDING}
          accountRegistration={ACCOUNT_REGISTRATION}
          allowUnauthenticated={ALLOW_UNAUTHENTICATED}
          hideHistory={HIDE_HISTORY}
          isRegisteredUser={false}
        />
        <AuthShell
          badge="Create Verified Account"
          title="Join"
          accent="ConvertX"
          subtitle="Create your verified account instantly with Google — no extra configuration needed."
        >
          <div class="flex flex-col gap-4">
            <GoogleSignInBlock label="Sign up with Google" showDivider={emailReady} />
            {emailReady ? (
              registerForm
            ) : (
              <details
                open={Boolean(error)}
                class="group rounded-xl border border-line bg-subtle/50 px-3.5 py-2.5"
              >
                <summary class="cursor-pointer list-none text-center text-xs font-medium text-ink-secondary transition-colors hover:text-ink">
                  Sign up with email &amp; password (optional)
                </summary>
                <div class="mt-3 pt-3 border-t border-line">{registerForm}</div>
              </details>
            )}
            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-ink-secondary">
              <a href={`${WEBROOT}/login`} class="font-semibold text-cyan-accent hover:underline">
                Already have an account?
              </a>
              <a href={`${WEBROOT}/`} class="hover:text-ink hover:underline">
                Back to converter →
              </a>
            </div>
          </div>
        </AuthShell>
        <script src={`${WEBROOT}/firebaseAuth.js`} defer />
      </>
    </BaseHtml>
  );
}

function VerifyEmailPage({
  email,
  purpose,
  error,
  notice,
  cooldownSeconds = 0,
}: {
  email: string;
  purpose: VerificationPurpose;
  error?: string;
  notice?: string;
  cooldownSeconds?: number;
}) {
  const masked = maskEmail(email);
  const badge =
    purpose === "signup"
      ? "Verify New Account"
      : purpose === "email_change"
        ? "Confirm New Email"
        : "Verify Sign In";
  const subtitle = `Enter the 6-digit code we sent to ${masked}. It expires in 10 minutes.`;

  return (
    <BaseHtml webroot={WEBROOT} title="ConvertX — Verify Email">
      <>
        <Header
          webroot={WEBROOT}
          branding={BRANDING}
          accountRegistration={ACCOUNT_REGISTRATION}
          allowUnauthenticated={ALLOW_UNAUTHENTICATED}
          hideHistory={HIDE_HISTORY}
          isRegisteredUser={purpose === "email_change"}
          loggedIn={purpose === "email_change"}
        />
        <AuthShell badge={badge} title="Check your" accent="email" subtitle={subtitle}>
          <div class="flex flex-col gap-4">
            {notice ? <SuccessBanner message={notice} /> : null}
            {error ? <ErrorBanner message={error} /> : null}

            <form method="post" action={`${WEBROOT}/verify-email`} class="flex flex-col gap-4">
              <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
                6-digit verification code
                <input
                  type="text"
                  name="code"
                  inputmode="numeric"
                  autocomplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxlength={6}
                  minlength={6}
                  class="input-field h-12 text-center font-mono text-2xl font-bold tracking-[0.45em] text-ink"
                  placeholder="000000"
                  autofocus
                  required
                />
              </label>
              <button type="submit" class="btn-primary h-11 w-full">
                {purpose === "signup"
                  ? "Verify & activate account"
                  : purpose === "email_change"
                    ? "Verify & update email"
                    : "Verify & sign in"}
              </button>
            </form>

            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-ink-secondary">
              <form method="post" action={`${WEBROOT}/verify-email/resend`}>
                <button
                  type="submit"
                  class="cursor-pointer font-semibold text-cyan-accent hover:underline"
                >
                  {cooldownSeconds > 0 ? `Resend code (${cooldownSeconds}s)` : "Resend code"}
                </button>
              </form>
              <form method="post" action={`${WEBROOT}/verify-email/cancel`}>
                <button type="submit" class="cursor-pointer hover:text-ink hover:underline">
                  Cancel
                </button>
              </form>
            </div>
          </div>
        </AuthShell>
      </>
    </BaseHtml>
  );
}

function AccountPage({
  email,
  emailVerified,
  error,
  notice,
}: {
  email: string;
  emailVerified: boolean;
  error?: string | undefined;
  notice?: string | undefined;
}) {
  return (
    <BaseHtml webroot={WEBROOT} title="ConvertX — Account">
      <>
        <Header
          webroot={WEBROOT}
          branding={BRANDING}
          accountRegistration={ACCOUNT_REGISTRATION}
          allowUnauthenticated={ALLOW_UNAUTHENTICATED}
          hideHistory={HIDE_HISTORY}
          loggedIn
          isRegisteredUser
        />
        <AuthShell
          badge={emailVerified ? "Verified Account" : "Account Settings"}
          title="Manage"
          accent="profile"
          subtitle="Update your email (verified with a 6-digit code) or change your password."
        >
          <form method="post" class="flex flex-col gap-4">
            {notice ? <SuccessBanner message={notice} /> : null}
            {error ? <ErrorBanner message={error} /> : null}
            <div class="flex items-center justify-between rounded-xl border border-line bg-canvas/50 px-3.5 py-2.5 text-xs">
              <span class="font-medium text-ink-secondary">Email status</span>
              <span
                class={
                  emailVerified
                    ? "font-semibold text-emerald-600 dark:text-emerald-400"
                    : "font-semibold text-amber-600 dark:text-amber-400"
                }
              >
                {emailVerified ? "Verified" : "Unverified"}
              </span>
            </div>
            <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
              Email
              <input
                type="email"
                name="email"
                class="input-field h-11"
                placeholder="you@example.com"
                autocomplete="email"
                value={email}
                required
              />
            </label>
            <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
              New password (optional)
              <input
                type="password"
                name="newPassword"
                class="input-field h-11"
                placeholder="Leave blank to keep current"
                autocomplete="new-password"
              />
            </label>
            <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
              Current password
              <input
                type="password"
                name="password"
                class="input-field h-11"
                placeholder="Confirm with current password"
                autocomplete="current-password"
                required
              />
            </label>
            <button type="submit" class="btn-primary mt-1 h-11 w-full">
              Save changes
            </button>
            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs">
              <a
                href={`${WEBROOT}/history`}
                class="font-medium text-ink-secondary hover:text-ink hover:underline"
              >
                Conversion history
              </a>
              <a
                href={`${WEBROOT}/logoff`}
                data-firebase-signout="true"
                class="font-semibold text-rose-600 hover:underline dark:text-rose-400"
              >
                Sign out
              </a>
            </div>
          </form>
        </AuthShell>
        <script src={`${WEBROOT}/firebaseAuth.js`} defer />
      </>
    </BaseHtml>
  );
}

export async function userRoutes(fastify: FastifyInstance) {
  fastify.post<{ Body: { idToken?: string } }>("/api/auth/firebase", async (req, reply) => {
    const requestedWith = req.headers["x-requested-with"];
    if (requestedWith !== "ConvertX") {
      return reply.status(403).send({ ok: false, error: "Invalid request origin." });
    }

    const idToken = typeof req.body?.idToken === "string" ? req.body.idToken.trim() : "";
    if (!idToken) {
      return reply.status(400).send({ ok: false, error: "Missing Google sign-in token." });
    }

    let fbUser;
    try {
      fbUser = await verifyFirebaseIdToken(idToken);
    } catch {
      return reply.status(401).send({ ok: false, error: "Google sign-in token could not be verified." });
    }

    if (!fbUser.emailVerified) {
      return reply.status(403).send({ ok: false, error: "Please verify your Google email address first." });
    }

    let user = db.query("SELECT * FROM users WHERE email = ?").as(User).get(fbUser.email);
    if (!user) {
      const randomPassword = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
      db.query("INSERT INTO users (email, password) VALUES (?, ?)").run(fbUser.email, randomPassword);
      user = db.query("SELECT * FROM users WHERE email = ?").as(User).get(fbUser.email);
    }

    if (!user) {
      return reply.status(500).send({ ok: false, error: "Could not initialize user session." });
    }

    setUserEmailVerified(user.id, true);
    if (FIRST_RUN) {
      FIRST_RUN = false;
    }

    reply.clearCookie(PENDING_COOKIE_NAME, clearCookieOptions(req));
    const accessToken = fastify.jwt.sign({ id: String(user.id) }, { expiresIn: "7d" });
    reply.setCookie("auth", accessToken, getCookieOptions(req, 60 * 60 * 24 * 7));
    return reply.send({ ok: true, redirect: `${WEBROOT}/` });
  });

  fastify.get("/setup", async (_req, reply) => {
    if (!FIRST_RUN) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    const emailReady = isEmailConfigured();
    const setupForm = (
      <form method="post" action={`${WEBROOT}/register`} class="flex flex-col gap-4">
        <MailSetupNotice />
        <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Email
          <input
            type="email"
            name="email"
            class="input-field h-11"
            placeholder="admin@example.com"
            autocomplete="email"
            required
          />
        </label>
        <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
          Password
          <input
            type="password"
            name="password"
            class="input-field h-11"
            placeholder="At least 6 characters"
            autocomplete="new-password"
            minlength={6}
            required
          />
        </label>
        <button type="submit" class="btn-primary mt-1 h-11 w-full">
          Create account &amp; send code
        </button>
      </form>
    );

    return sendHtml(
      reply,
      <BaseHtml title="ConvertX — Setup" webroot={WEBROOT}>
        <>
          <AuthShell
            badge="First Run Setup"
            title="Welcome to"
            accent="ConvertX"
            subtitle="Sign in with Google to get started immediately."
          >
            <div class="flex flex-col gap-4">
              <GoogleSignInBlock label="Continue with Google" showDivider={emailReady} />
              {emailReady ? (
                setupForm
              ) : (
                <details class="group rounded-xl border border-line bg-subtle/50 px-3.5 py-2.5">
                  <summary class="cursor-pointer list-none text-center text-xs font-medium text-ink-secondary transition-colors hover:text-ink">
                    Create with email &amp; password (optional)
                  </summary>
                  <div class="mt-3 pt-3 border-t border-line">{setupForm}</div>
                </details>
              )}
            </div>
          </AuthShell>
          <script src={`${WEBROOT}/firebaseAuth.js`} defer />
        </>
      </BaseHtml>,
    );
  });

  fastify.get("/register", async (req, reply) => {
    if (!ACCOUNT_REGISTRATION && !FIRST_RUN) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    const authCookie = req.cookies.auth;
    if (authCookie) {
      const user = await verifyAuthToken(req, authCookie);
      if (user && isRegisteredUserId(user.id)) {
        const existing = db.query("SELECT id FROM users WHERE id = ?").get(user.id);
        if (existing) {
          return reply.redirect(`${WEBROOT}/`, 302);
        }
      }
    }

    return sendHtml(reply, <RegisterPage />);
  });

  fastify.post<{ Body: { email?: string; password?: string } }>("/register", async (req, reply) => {
    if (!ACCOUNT_REGISTRATION && !FIRST_RUN) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    const email = req.body?.email?.trim().toLowerCase() ?? "";
    const password = req.body?.password ?? "";
    if (!email || !EMAIL_RE.test(email) || !password) {
      return sendHtml(
        reply,
        <RegisterPage error="Enter a valid email address and password." email={email} />,
        400,
      );
    }

    if (password.length < 6) {
      return sendHtml(
        reply,
        <RegisterPage error="Password must be at least 6 characters." email={email} />,
        400,
      );
    }

    const existingUser = db.query("SELECT * FROM users WHERE email = ?").as(User).get(email);
    if (existingUser && existingUser.email_verified) {
      return sendHtml(
        reply,
        <RegisterPage error="That email is already registered. Please sign in." email={email} />,
        409,
      );
    }

    if (!isEmailConfigured()) {
      return sendHtml(
        reply,
        <RegisterPage
          error="Email delivery isn't configured yet. Set RESEND_API_KEY or SMTP settings in environment secrets so verification codes can be sent."
          email={email}
        />,
        503,
      );
    }

    let user = existingUser;
    if (existingUser) {
      const matchesExisting = await bcrypt.compare(password, existingUser.password);
      if (!matchesExisting) {
        return sendHtml(
          reply,
          <RegisterPage
            error="An unverified signup already exists for this email. Enter the original password or sign in."
            email={email}
          />,
          409,
        );
      }
    } else {
      const savedPassword = await bcrypt.hash(password, 10);
      db.query("INSERT INTO users (email, password) VALUES (?, ?)").run(email, savedPassword);
      user = db.query("SELECT * FROM users WHERE email = ?").as(User).get(email);
    }

    if (!user) {
      return sendHtml(
        reply,
        <RegisterPage error="Failed to create account. Please try again." email={email} />,
        500,
      );
    }

    try {
      await issueAndSendVerificationCode({
        userId: user.id,
        email: user.email,
        purpose: "signup",
        clientIp: req.ip,
      });
    } catch (err) {
      const status = err instanceof EmailNotConfiguredError ? 503 : err instanceof RateLimitError ? 429 : 502;
      const msg = err instanceof Error ? err.message : "Could not send verification email.";
      return sendHtml(reply, <RegisterPage error={msg} email={email} />, status);
    }

    const pendingToken = fastify.jwt.sign(
      { kind: "email_otp", uid: String(user.id), email: user.email, purpose: "signup" },
      { expiresIn: `${PENDING_TTL_SECONDS}s` },
    );
    reply.setCookie(PENDING_COOKIE_NAME, pendingToken, getCookieOptions(req, PENDING_TTL_SECONDS));
    return reply.redirect(`${WEBROOT}/verify-email`, 302);
  });

  fastify.get("/login", async (req, reply) => {
    if (FIRST_RUN && !ALLOW_UNAUTHENTICATED) {
      return reply.redirect(`${WEBROOT}/setup`, 302);
    }

    const authCookie = req.cookies.auth;
    if (authCookie) {
      const user = await verifyAuthToken(req, authCookie);
      if (user && isRegisteredUserId(user.id)) {
        const existing = db.query("SELECT id FROM users WHERE id = ?").get(user.id);
        if (existing) {
          return reply.redirect(`${WEBROOT}/`, 302);
        }
        reply.clearCookie("auth", clearCookieOptions(req));
      } else if (!user) {
        reply.clearCookie("auth", clearCookieOptions(req));
      }
    }

    return sendHtml(reply, <LoginPage />);
  });

  fastify.post<{ Body: { email?: string; password?: string } }>("/login", async (req, reply) => {
    const email = req.body?.email?.trim().toLowerCase() ?? "";
    const password = req.body?.password ?? "";

    const existingUser = db.query("SELECT * FROM users WHERE email = ?").as(User).get(email);
    if (!existingUser) {
      return sendHtml(reply, <LoginPage error="Invalid email or password." email={email} />, 403);
    }

    const validPassword = await bcrypt.compare(password, existingUser.password);
    if (!validPassword) {
      return sendHtml(reply, <LoginPage error="Invalid email or password." email={email} />, 403);
    }

    if (!isEmailConfigured()) {
      return sendHtml(
        reply,
        <LoginPage
          error="Email delivery isn't configured yet. Set RESEND_API_KEY or SMTP settings in environment secrets to send your sign-in code."
          email={email}
        />,
        503,
      );
    }

    const purpose: VerificationPurpose = existingUser.email_verified ? "login" : "signup";
    try {
      await issueAndSendVerificationCode({
        userId: existingUser.id,
        email: existingUser.email,
        purpose,
        clientIp: req.ip,
      });
    } catch (err) {
      const status = err instanceof EmailNotConfiguredError ? 503 : err instanceof RateLimitError ? 429 : 502;
      const msg = err instanceof Error ? err.message : "Could not send verification email.";
      return sendHtml(reply, <LoginPage error={msg} email={email} />, status);
    }

    const pendingToken = fastify.jwt.sign(
      { kind: "email_otp", uid: String(existingUser.id), email: existingUser.email, purpose },
      { expiresIn: `${PENDING_TTL_SECONDS}s` },
    );
    reply.setCookie(PENDING_COOKIE_NAME, pendingToken, getCookieOptions(req, PENDING_TTL_SECONDS));
    return reply.redirect(`${WEBROOT}/verify-email`, 302);
  });

  fastify.get("/verify-email", async (req, reply) => {
    const pending = readPendingChallenge(req);
    if (!pending) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }
    const cooldownSeconds = getResendCooldownSeconds(
      Number(pending.uid),
      pending.email,
      pending.purpose,
    );
    return sendHtml(
      reply,
      <VerifyEmailPage
        email={pending.email}
        purpose={pending.purpose}
        cooldownSeconds={cooldownSeconds}
        notice="A 6-digit verification code has been sent to your email."
      />,
    );
  });

  fastify.post<{ Body: { code?: string } }>("/verify-email", async (req, reply) => {
    const pending = readPendingChallenge(req);
    if (!pending) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    const userId = Number(pending.uid);
    const result = verifySubmittedCode({
      userId,
      email: pending.email,
      purpose: pending.purpose,
      code: req.body?.code ?? "",
    });

    if (!result.ok) {
      const cooldownSeconds = getResendCooldownSeconds(userId, pending.email, pending.purpose);
      return sendHtml(
        reply,
        <VerifyEmailPage
          email={pending.email}
          purpose={pending.purpose}
          error={result.error}
          cooldownSeconds={cooldownSeconds}
        />,
        400,
      );
    }

    const userRecord = db.query("SELECT * FROM users WHERE id = ?").as(User).get(userId);
    if (!userRecord) {
      reply.clearCookie(PENDING_COOKIE_NAME, clearCookieOptions(req));
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    if (pending.purpose === "email_change") {
      const taken = db.query("SELECT id FROM users WHERE email = ?").as(User).get(pending.email);
      if (taken && taken.id !== userId) {
        reply.clearCookie(PENDING_COOKIE_NAME, clearCookieOptions(req));
        return sendHtml(
          reply,
          <AccountPage
            email={userRecord.email}
            emailVerified={Boolean(userRecord.email_verified)}
            error="That email address is already registered to another account."
          />,
          409,
        );
      }
      db.query("UPDATE users SET email=?, email_verified=? WHERE id=?").run(
        pending.email,
        1,
        userId,
      );
      reply.clearCookie(PENDING_COOKIE_NAME, clearCookieOptions(req));
      return reply.redirect(`${WEBROOT}/account?updated=email`, 302);
    }

    setUserEmailVerified(userId, true);
    if (FIRST_RUN) {
      FIRST_RUN = false;
    }

    reply.clearCookie(PENDING_COOKIE_NAME, clearCookieOptions(req));
    const accessToken = fastify.jwt.sign({ id: String(userRecord.id) }, { expiresIn: "7d" });
    reply.setCookie("auth", accessToken, getCookieOptions(req, 60 * 60 * 24 * 7));
    return reply.redirect(`${WEBROOT}/`, 302);
  });

  fastify.post("/verify-email/resend", async (req, reply) => {
    const pending = readPendingChallenge(req);
    if (!pending) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    const userId = Number(pending.uid);
    try {
      const { cooldownSeconds } = await issueAndSendVerificationCode({
        userId,
        email: pending.email,
        purpose: pending.purpose,
        clientIp: req.ip,
      });
      return sendHtml(
        reply,
        <VerifyEmailPage
          email={pending.email}
          purpose={pending.purpose}
          notice="We sent a fresh 6-digit verification code to your email."
          cooldownSeconds={cooldownSeconds}
        />,
      );
    } catch (err) {
      const cooldownSeconds = getResendCooldownSeconds(userId, pending.email, pending.purpose);
      const status = err instanceof EmailNotConfiguredError ? 503 : err instanceof RateLimitError ? 429 : 502;
      const msg = err instanceof Error ? err.message : "Could not resend verification code.";
      return sendHtml(
        reply,
        <VerifyEmailPage
          email={pending.email}
          purpose={pending.purpose}
          error={msg}
          cooldownSeconds={cooldownSeconds}
        />,
        status,
      );
    }
  });

  fastify.post("/verify-email/cancel", async (req, reply) => {
    reply.clearCookie(PENDING_COOKIE_NAME, clearCookieOptions(req));
    return reply.redirect(`${WEBROOT}/login`, 302);
  });

  fastify.get("/logoff", async (req, reply) => {
    reply.clearCookie("auth", clearCookieOptions(req));
    reply.clearCookie(PENDING_COOKIE_NAME, clearCookieOptions(req));
    return reply.redirect(`${WEBROOT}/login`, 302);
  });

  fastify.post("/logoff", async (req, reply) => {
    reply.clearCookie("auth", clearCookieOptions(req));
    reply.clearCookie(PENDING_COOKIE_NAME, clearCookieOptions(req));
    return reply.redirect(`${WEBROOT}/login`, 302);
  });

  fastify.get<{ Querystring: { updated?: string } }>(
    "/account",
    { preHandler: [requireAuth] },
    async (req, reply) => {
      if (!req.authUser || !isRegisteredUserId(req.authUser.id)) {
        return reply.redirect(`${WEBROOT}/login`, 302);
      }

      const userData = db.query("SELECT * FROM users WHERE id = ?").as(User).get(req.authUser.id);
      if (!userData) {
        return reply.redirect(`${WEBROOT}/login`, 302);
      }

      const notice =
        req.query.updated === "email"
          ? "Your new email address has been verified and saved."
          : req.query.updated === "password"
            ? "Your password has been updated."
            : undefined;

      return sendHtml(
        reply,
        <AccountPage
          email={userData.email}
          emailVerified={Boolean(userData.email_verified)}
          notice={notice}
        />,
      );
    },
  );

  fastify.post<{ Body: { email?: string; newPassword?: string; password?: string } }>(
    "/account",
    async (req, reply) => {
      const authCookie = req.cookies.auth;
      if (!authCookie) {
        return reply.redirect(`${WEBROOT}/login`, 302);
      }

      const user = await verifyAuthToken(req, authCookie);
      if (!user || !isRegisteredUserId(user.id)) {
        return reply.redirect(`${WEBROOT}/login`, 302);
      }

      const existingUser = db.query("SELECT * FROM users WHERE id = ?").as(User).get(user.id);
      if (!existingUser) {
        reply.clearCookie("auth", clearCookieOptions(req));
        return reply.redirect(`${WEBROOT}/login`, 302);
      }

      const body = req.body ?? {};
      const validPassword = await bcrypt.compare(body.password ?? "", existingUser.password);
      const emailValue = body.email?.trim().toLowerCase() || existingUser.email;

      if (!validPassword) {
        return sendHtml(
          reply,
          <AccountPage
            email={emailValue}
            emailVerified={Boolean(existingUser.email_verified)}
            error="Current password is incorrect."
          />,
          403,
        );
      }

      if (body.newPassword) {
        if (body.newPassword.length < 6) {
          return sendHtml(
            reply,
            <AccountPage
              email={emailValue}
              emailVerified={Boolean(existingUser.email_verified)}
              error="New password must be at least 6 characters."
            />,
            400,
          );
        }
        const hashed = await bcrypt.hash(body.newPassword, 10);
        db.query("UPDATE users SET password=? WHERE id=?").run(hashed, existingUser.id);
      }

      const requestedEmail = body.email?.trim().toLowerCase() || existingUser.email;
      if (requestedEmail !== existingUser.email) {
        if (!EMAIL_RE.test(requestedEmail)) {
          return sendHtml(
            reply,
            <AccountPage
              email={requestedEmail}
              emailVerified={Boolean(existingUser.email_verified)}
              error="Enter a valid email address."
            />,
            400,
          );
        }
        const existingEmailUser = db
          .query("SELECT id FROM users WHERE email = ?")
          .as(User)
          .get(requestedEmail);
        if (existingEmailUser && existingEmailUser.id !== existingUser.id) {
          return sendHtml(
            reply,
            <AccountPage
              email={requestedEmail}
              emailVerified={Boolean(existingUser.email_verified)}
              error="That email is already in use."
            />,
            409,
          );
        }
        try {
          await issueAndSendVerificationCode({
            userId: existingUser.id,
            email: requestedEmail,
            purpose: "email_change",
            clientIp: req.ip,
          });
        } catch (err) {
          const status = err instanceof EmailNotConfiguredError ? 503 : err instanceof RateLimitError ? 429 : 502;
          const msg = err instanceof Error ? err.message : "Could not send verification code.";
          return sendHtml(
            reply,
            <AccountPage
              email={requestedEmail}
              emailVerified={Boolean(existingUser.email_verified)}
              error={msg}
            />,
            status,
          );
        }

        const pendingToken = fastify.jwt.sign(
          {
            kind: "email_otp",
            uid: String(existingUser.id),
            email: requestedEmail,
            purpose: "email_change",
          },
          { expiresIn: `${PENDING_TTL_SECONDS}s` },
        );
        reply.setCookie(PENDING_COOKIE_NAME, pendingToken, getCookieOptions(req, PENDING_TTL_SECONDS));
        return reply.redirect(`${WEBROOT}/verify-email`, 302);
      }

      if (body.newPassword) {
        return reply.redirect(`${WEBROOT}/account?updated=password`, 302);
      }

      return reply.redirect(`${WEBROOT}/`, 302);
    },
  );
}
