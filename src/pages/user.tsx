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

function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      class="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
      role="alert"
    >
      <p safe>{message}</p>
    </div>
  );
}

function LoginPage({ error, email = "" }: { error?: string; email?: string }) {
  return (
    <BaseHtml webroot={WEBROOT} title="ConvertX — Login">
      <>
        <Header
          webroot={WEBROOT}
          branding={BRANDING}
          accountRegistration={ACCOUNT_REGISTRATION}
          allowUnauthenticated={ALLOW_UNAUTHENTICATED}
          hideHistory={HIDE_HISTORY}
        />
        <main class="flex w-full flex-1 items-center justify-center bg-subtle px-4 py-12">
          <div class="panel max-w-md space-y-6">
            <div>
              <h1 class="text-2xl font-bold tracking-tight text-ink">Sign in</h1>
              <p class="mt-1 text-sm text-ink-secondary">
                Access your conversion history and saved settings.
              </p>
            </div>
            <form method="post" class="flex flex-col gap-4">
              {error ? <ErrorBanner message={error} /> : null}
              <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
                Email
                <input
                  type="email"
                  name="email"
                  class="input-field"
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
                  class="input-field"
                  placeholder="Enter password"
                  autocomplete="current-password"
                  required
                />
              </label>
              <div class="flex flex-row gap-3 pt-1">
                {ACCOUNT_REGISTRATION ? (
                  <a href={`${WEBROOT}/register`} role="button" class="btn-secondary flex-1">
                    Register
                  </a>
                ) : null}
                <input type="submit" value="Sign in" class="btn-primary flex-1" />
              </div>
            </form>
          </div>
        </main>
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
        />
        <main class="flex w-full flex-1 items-center justify-center bg-subtle px-4 py-12">
          <div class="panel max-w-md space-y-6">
            <div>
              <h1 class="text-2xl font-bold tracking-tight text-ink">Account settings</h1>
              <p class="mt-1 text-sm text-ink-secondary">Update your email address or password.</p>
            </div>
            <form method="post" class="flex flex-col gap-4">
              {error ? <ErrorBanner message={error} /> : null}
              <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
                Email
                <input
                  type="email"
                  name="email"
                  class="input-field"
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
                  class="input-field"
                  placeholder="Leave blank to keep current"
                  autocomplete="new-password"
                />
              </label>
              <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
                Current password
                <input
                  type="password"
                  name="password"
                  class="input-field"
                  placeholder="Confirm with current password"
                  autocomplete="current-password"
                  required
                />
              </label>
              <input type="submit" value="Save changes" class="btn-primary mt-1 w-full" />
            </form>
          </div>
        </main>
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
        <main class="flex min-h-screen w-full flex-1 items-center justify-center bg-subtle px-4 py-12">
          <div class="panel max-w-md space-y-6">
            <div>
              <h1 class="text-2xl font-bold tracking-tight text-ink">Welcome to ConvertX</h1>
              <p class="mt-1 text-sm text-ink-secondary">
                Create your administrator account to get started.
              </p>
            </div>
            <form method="post" action={`${WEBROOT}/register`} class="flex flex-col gap-4">
              <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
                Email
                <input
                  type="email"
                  name="email"
                  class="input-field"
                  placeholder="you@example.com"
                  autocomplete="email"
                  required
                />
              </label>
              <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
                Password
                <input
                  type="password"
                  name="password"
                  class="input-field"
                  placeholder="Create a password"
                  autocomplete="new-password"
                  required
                />
              </label>
              <input type="submit" value="Create account" class="btn-primary mt-1 w-full" />
            </form>
          </div>
        </main>
      </BaseHtml>,
    );
  });

  fastify.get("/register", async (_req, reply) => {
    if (!ACCOUNT_REGISTRATION) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    return sendHtml(
      reply,
      <BaseHtml webroot={WEBROOT} title="ConvertX — Register">
        <>
          <Header
            webroot={WEBROOT}
            branding={BRANDING}
            accountRegistration={ACCOUNT_REGISTRATION}
            allowUnauthenticated={ALLOW_UNAUTHENTICATED}
            hideHistory={HIDE_HISTORY}
          />
          <main class="flex w-full flex-1 items-center justify-center bg-subtle px-4 py-12">
            <div class="panel max-w-md space-y-6">
              <div>
                <h1 class="text-2xl font-bold tracking-tight text-ink">Create account</h1>
                <p class="mt-1 text-sm text-ink-secondary">
                  Save your conversion history across sessions.
                </p>
              </div>
              <form method="post" class="flex flex-col gap-4">
                <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  Email
                  <input
                    type="email"
                    name="email"
                    class="input-field"
                    placeholder="you@example.com"
                    autocomplete="email"
                    required
                  />
                </label>
                <label class="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  Password
                  <input
                    type="password"
                    name="password"
                    class="input-field"
                    placeholder="Create a password"
                    autocomplete="new-password"
                    required
                  />
                </label>
                <input type="submit" value="Register" class="btn-primary mt-1 w-full" />
              </form>
            </div>
          </main>
        </>
      </BaseHtml>,
    );
  });

  fastify.post<{ Body: { email?: string; password?: string } }>("/register", async (req, reply) => {
    if (!ACCOUNT_REGISTRATION && !FIRST_RUN) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    const email = req.body?.email?.trim() ?? "";
    const password = req.body?.password ?? "";
    if (!email || !password) {
      return reply.status(400).send({ message: "Email and password are required." });
    }

    if (FIRST_RUN) {
      FIRST_RUN = false;
    }

    const existingUser = db.query("SELECT * FROM users WHERE email = ?").get(email);
    if (existingUser) {
      return reply.status(400).send({ message: "Email already in use." });
    }

    const savedPassword = await bcrypt.hash(password, 10);
    db.query("INSERT INTO users (email, password) VALUES (?, ?)").run(email, savedPassword);

    const user = db.query("SELECT * FROM users WHERE email = ?").as(User).get(email);
    if (!user) {
      return reply.status(500).send({ message: "Failed to create user." });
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
      if (user) {
        return reply.redirect(`${WEBROOT}/`, 302);
      }
      reply.clearCookie("auth", clearCookieOptions(req));
    }

    return sendHtml(reply, <LoginPage />);
  });

  fastify.post<{ Body: { email?: string; password?: string } }>("/login", async (req, reply) => {
    const email = req.body?.email ?? "";
    const password = req.body?.password ?? "";

    const existingUser = db.query("SELECT * FROM users WHERE email = ?").as(User).get(email);
    if (!existingUser) {
      return sendHtml(reply, <LoginPage error="Invalid credentials." email={email} />, 403);
    }

    const validPassword = await bcrypt.compare(password, existingUser.password);
    if (!validPassword) {
      return sendHtml(reply, <LoginPage error="Invalid credentials." email={email} />, 403);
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
    if (!req.authUser) {
      return reply.redirect(`${WEBROOT}/`, 302);
    }

    const userData = db.query("SELECT * FROM users WHERE id = ?").as(User).get(req.authUser.id);
    if (!userData) {
      return reply.redirect(`${WEBROOT}/`, 302);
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
      if (!user) {
        return reply.redirect(`${WEBROOT}/login`, 302);
      }

      const existingUser = db.query("SELECT * FROM users WHERE id = ?").as(User).get(user.id);
      if (!existingUser) {
        reply.clearCookie("auth", clearCookieOptions(req));
        return reply.redirect(`${WEBROOT}/login`, 302);
      }

      const body = req.body ?? {};
      const validPassword = await bcrypt.compare(body.password ?? "", existingUser.password);
      const emailValue = body.email || existingUser.email;

      if (!validPassword) {
        return sendHtml(
          reply,
          <AccountPage email={emailValue} error="Invalid credentials." />,
          403,
        );
      }

      const fields: string[] = [];
      const values: string[] = [];

      if (body.email) {
        const existingEmailUser = db
          .query("SELECT id FROM users WHERE email = ?")
          .as(User)
          .get(body.email);
        if (existingEmailUser && existingEmailUser.id.toString() !== user.id) {
          return sendHtml(
            reply,
            <AccountPage email={emailValue} error="Email already in use." />,
            409,
          );
        }
        fields.push("email");
        values.push(body.email);
      }

      if (body.newPassword) {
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
