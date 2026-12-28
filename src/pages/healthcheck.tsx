import type { FastifyInstance } from "fastify";

export async function healthcheckRoutes(fastify: FastifyInstance) {
  fastify.get("/healthcheck", async () => {
    return { status: "ok" };
  });
  fastify.get("/healthz", async () => {
    return { status: "ok" };
  });
}
