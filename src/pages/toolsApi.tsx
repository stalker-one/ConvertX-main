import type { FastifyInstance } from "fastify";

import { getCatalogStats, getFullToolCatalog } from "../helpers/popularTools";

export async function toolsApiRoutes(fastify: FastifyInstance) {
  fastify.get("/api/tools", async (_req, reply) => {
    const tools = getFullToolCatalog();
    const stats = getCatalogStats();
    return reply
      .header("Cache-Control", "public, max-age=300")
      .send({ total: stats.total, ready: stats.ready, tools });
  });
}
