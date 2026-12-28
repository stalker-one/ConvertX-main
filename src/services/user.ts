import type { FastifyReply, FastifyRequest } from "fastify";

import { WEBROOT } from "../helpers/env";
import { clearCookieOptions } from "../helpers/cookies";
import { isHtmlPageRequest } from "../helpers/isHtmlPageRequest";

export interface AuthUser {
  id: string;
}

declare module "fastify" {
  interface FastifyRequest {
    authUser?: AuthUser;
  }
}

export async function verifyAuthToken(
  req: FastifyRequest,
  token: string | undefined,
): Promise<AuthUser | false> {
  if (!token) return false;
  try {
    const payload = req.server.jwt.verify<{ id?: string }>(token);
    if (!payload || typeof payload.id !== "string") {
      return false;
    }
    return { id: payload.id };
  } catch {
    return false;
  }
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  const unauthorized = () => {
    if (isHtmlPageRequest(req)) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }
    return reply.status(401).send({
      success: false,
      message: "Unauthorized",
    });
  };

  const token = req.cookies.auth;
  if (!token) {
    return unauthorized();
  }

  const user = await verifyAuthToken(req, token);
  if (!user) {
    reply.clearCookie("auth", clearCookieOptions(req));
    return unauthorized();
  }

  req.authUser = user;
}

export function sendHtml(reply: FastifyReply, content: string | Promise<string>, statusCode = 200) {
  return Promise.resolve(content).then((html) => {
    const doc = html.trimStart().startsWith("<html") ? `<!DOCTYPE html>${html}` : html;
    return reply.status(statusCode).type("text/html; charset=utf-8").send(doc);
  });
}
