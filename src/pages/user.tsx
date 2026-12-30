import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";

import { BaseHtml } from "../components/base";
import { Header } from "../components/header";
import db from "../db/db";
import { User } from "../db/types";
import { clearCookieOptions, getCookieOptions } from "../helpers/cookies";
import {
  ACCOUNT_REGISTRATION,
  ALLOW_UNAUTHENTICATED,
  BRANDING,
  HIDE_HISTORY,
  WEBROOT,
} from "../helpers/env";
import { requireAuth, sendHtml, verifyAuthToken } from "../services/user";

export let FIRST_RUN = db.query("SELECT * FROM users").get() === null || false;

const ANON_ID_THRESHOLD = 2 ** 24;

function isRegisteredUserId(id: string | undefined): boolean {
  if (!id) return false;
  const numericId = Number.parseInt(id, 10);
  return Number.isFinite(numericId) && numericId > 0 && numericId < ANON_ID_THRESHOLD;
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
    <main class="relative flex w-full flex-1 items-center justify-center overflow-hidden bg-subtle px-4 py-12 sm:py-16">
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

function LoginPage({ error, email = "" }: { error?: string; email?: string }) {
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
          badge="Account Access"
          title="Welcome"
          accent="back"
          subtitle="Sign in to keep your conversion history and account settings synced."
        >
          <form method="post" class="flex flex-col gap-4">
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
                autofocus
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
              Sign in
            </button>
            <div class="flex items-center justify-between gap-3 border-t border-line pt-4 text-xs text-ink-secondary">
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
          </form>
        </AuthShell>
      </>
    </BaseHtml>
  );
}

function RegisterPage({ error, email = "" }: { error?: string; email?: string }) {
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
          badge="Create Account"
          title="Join"
          accent="ConvertX"
          subtitle="Create a free account to manage your conversions across web, desktop, and mobile."
        >
          <form method="post" class="flex flex-col gap-4">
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
                autofocus
                required
              />
            </label>
            <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
              Password
              <input
                type="password"
                name="password"
                class="input-field h-11"
                placeholder="Create a strong password"
                autocomplete="new-password"
                minlength={6}
                required
              />
            </label>
            <button type="submit" class="btn-primary mt-1 h-11 w-full">
              Create account
            </button>
            <div class="flex items-center justify-between gap-3 border-t border-line pt-4 text-xs text-ink-secondary">
              <a href={`${WEBROOT}/login`} class="font-semibold text-cyan-accent hover:underline">
                Already have an account?
              </a>
              <a href={`${WEBROOT}/`} class="hover:text-ink hover:underline">
                Back to converter →
              </a>
            </div>
          </form>
        </AuthShell>
      </>
    </BaseHtml>
  );
}

function AccountPage({ email, error }: { email: string; error?: string }) {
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
          badge="Account Settings"
          title="Manage"
          accent="profile"
          subtitle="Update your email address or change your password."
        >
          <form method="post" class="flex flex-col gap-4">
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
            <div class="flex items-center justify-between gap-3 border-t border-line pt-4 text-xs">
              <a
                href={`${WEBROOT}/history`}
                class="font-medium text-ink-secondary hover:text-ink hover:underline"
              >
                Conversion history
              </a>
              <a
                href={`${WEBROOT}/logoff`}
                class="font-semibold text-rose-600 hover:underline dark:text-rose-400"
              >
                Sign out
              </a>
            </div>
          </form>
        </AuthShell>
      </>
    </BaseHtml>
  );
}

export async function userRoutes(fastify: FastifyInstance) {
  fastify.get("/setup", async (_req, reply) => {
    if (!FIRST_RUN) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    return sendHtml(
      reply,
      <BaseHtml title="ConvertX — Setup" webroot={WEBROOT}>
        <AuthShell
          badge="First Run Setup"
          title="Welcome to"
          accent="ConvertX"
          subtitle="Create your administrator account to get started."
        >
          <form method="post" action={`${WEBROOT}/register`} class="flex flex-col gap-4">
            <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
              Email
              <input
                type="email"
                name="email"
                class="input-field h-11"
                placeholder="admin@example.com"
                autocomplete="email"
                autofocus
                required
              />
            </label>
            <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
              Password
              <input
                type="password"
                name="password"
                class="input-field h-11"
                placeholder="Create a password"
                autocomplete="new-password"
                minlength={6}
                required
              />
            </label>
            <button type="submit" class="btn-primary mt-1 h-11 w-full">
              Create account
            </button>
          </form>
        </AuthShell>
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
    if (!email || !password) {
      return sendHtml(
        reply,
        <RegisterPage error="Email and password are required." email={email} />,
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

    const existingUser = db.query("SELECT * FROM users WHERE email = ?").get(email);
    if (existingUser) {
      return sendHtml(
        reply,
        <RegisterPage error="That email is already registered." email={email} />,
        409,
      );
    }

    const savedPassword = await bcrypt.hash(password, 10);
    db.query("INSERT INTO users (email, password) VALUES (?, ?)").run(email, savedPassword);

    const user = db.query("SELECT * FROM users WHERE email = ?").as(User).get(email);
    if (!user) {
      return sendHtml(
        reply,
        <RegisterPage error="Failed to create account. Please try again." email={email} />,
        500,
      );
    }

    if (FIRST_RUN) {
      FIRST_RUN = false;
    }

    const accessToken = fastify.jwt.sign({ id: String(user.id) }, { expiresIn: "7d" });
    reply.setCookie("auth", accessToken, getCookieOptions(req, 60 * 60 * 24 * 7));

    return reply.redirect(`${WEBROOT}/`, 302);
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

    const accessToken = fastify.jwt.sign({ id: String(existingUser.id) }, { expiresIn: "7d" });
    reply.setCookie("auth", accessToken, getCookieOptions(req, 60 * 60 * 24 * 7));

    return reply.redirect(`${WEBROOT}/`, 302);
  });

  fastify.get("/logoff", async (req, reply) => {
    reply.clearCookie("auth", clearCookieOptions(req));
    return reply.redirect(`${WEBROOT}/login`, 302);
  });

  fastify.post("/logoff", async (req, reply) => {
    reply.clearCookie("auth", clearCookieOptions(req));
    return reply.redirect(`${WEBROOT}/login`, 302);
  });

  fastify.get("/account", { preHandler: [requireAuth] }, async (req, reply) => {
    if (!req.authUser || !isRegisteredUserId(req.authUser.id)) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    const userData = db.query("SELECT * FROM users WHERE id = ?").as(User).get(req.authUser.id);
    if (!userData) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    return sendHtml(reply, <AccountPage email={userData.email} />);
  });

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
          <AccountPage email={emailValue} error="Current password is incorrect." />,
          403,
        );
      }

      const fields: string[] = [];
      const values: string[] = [];

      if (body.email?.trim()) {
        const normalizedEmail = body.email.trim().toLowerCase();
        const existingEmailUser = db
          .query("SELECT id FROM users WHERE email = ?")
          .as(User)
          .get(normalizedEmail);
        if (existingEmailUser && existingEmailUser.id.toString() !== user.id) {
          return sendHtml(
            reply,
            <AccountPage email={emailValue} error="That email is already in use." />,
            409,
          );
        }
        fields.push("email");
        values.push(normalizedEmail);
      }

      if (body.newPassword) {
        if (body.newPassword.length < 6) {
          return sendHtml(
            reply,
            <AccountPage email={emailValue} error="New password must be at least 6 characters." />,
            400,
          );
        }
        fields.push("password");
        values.push(await bcrypt.hash(body.newPassword, 10));
      }

      if (fields.length > 0) {
        db.query(
          `UPDATE users SET ${fields.map((field) => `${field}=?`).join(", ")} WHERE id=?`,
        ).run(...values, user.id);
      }

      return reply.redirect(`${WEBROOT}/`, 302);
    },
  );
}
