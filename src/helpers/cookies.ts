import type { FastifyRequest } from "fastify";

export function getCookieOptions(req: FastifyRequest, maxAge: number) {
  const forwardedProto = req.headers["x-forwarded-proto"];
  const isHttps =
    typeof forwardedProto === "string"
      ? forwardedProto.split(",")[0]?.trim() === "https"
      : req.protocol === "https";

  if (isHttps) {
    return {
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "none" as const,
      maxAge,
    };
  }

  return {
    path: "/",
    httpOnly: true,
    secure: false,
    sameSite: "lax" as const,
    maxAge,
  };
}

export function clearCookieOptions(req: FastifyRequest) {
  const { maxAge: _maxAge, ...opts } = getCookieOptions(req, 0);
  return opts;
}
