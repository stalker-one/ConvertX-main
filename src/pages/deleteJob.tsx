import { rmSync } from "node:fs";

import type { FastifyInstance } from "fastify";

import db from "../db/db";
import { Jobs } from "../db/types";
import { WEBROOT } from "../helpers/env";
import { outputDir, uploadsDir } from "../helpers/paths";
import { requireAuth } from "../services/user";

export async function deleteJobRoutes(fastify: FastifyInstance) {
  fastify.post<{ Params: { jobId: string } }>(
    "/delete/:jobId",
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const user = req.authUser!;
      const job = db
        .query("SELECT * FROM jobs WHERE user_id = ? AND id = ?")
        .as(Jobs)
        .get(user.id, req.params.jobId);

      if (!job) {
        return reply.redirect(`${WEBROOT}/results`, 302);
      }

      rmSync(`${outputDir}${job.user_id}/${job.id}`, { recursive: true, force: true });
      rmSync(`${uploadsDir}${job.user_id}/${job.id}`, { recursive: true, force: true });

      db.query("DELETE FROM jobs WHERE id = ?").run(job.id);
      return reply.redirect(`${WEBROOT}/history`, 302);
    },
  );

  fastify.post<{ Body: { jobIds?: unknown } }>(
    "/delete-multiple",
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const user = req.authUser!;
      const jobIds = req.body?.jobIds;

      if (!Array.isArray(jobIds) || jobIds.length === 0 || jobIds.length > 100) {
        return reply.status(400).send({ success: false, message: "Invalid job IDs provided" });
      }

      const results = {
        success: [] as string[],
        failed: [] as { jobId: string; error: string }[],
      };

      for (const rawId of jobIds) {
        const jobId = String(rawId);
        try {
          const job = db
            .query("SELECT * FROM jobs WHERE user_id = ? AND id = ?")
            .as(Jobs)
            .get(user.id, jobId);

          if (!job) {
            results.failed.push({
              jobId,
              error: "Job not found or unauthorized",
            });
            continue;
          }

          try {
            rmSync(`${outputDir}${job.user_id}/${job.id}`, { recursive: true, force: true });
          } catch (error) {
            console.error(`Failed to delete output directory for job ${jobId}:`, error);
          }

          try {
            rmSync(`${uploadsDir}${job.user_id}/${job.id}`, { recursive: true, force: true });
          } catch (error) {
            console.error(`Failed to delete uploads directory for job ${jobId}:`, error);
          }

          db.query("DELETE FROM jobs WHERE id = ?").run(job.id);
          results.success.push(jobId);
        } catch (error) {
          results.failed.push({
            jobId,
            error: error instanceof Error ? error.message : "Unknown error",
          });
        }
      }

      return {
        success: results.failed.length === 0,
        deleted: results.success.length,
        failed: results.failed.length,
        details: results,
      };
    },
  );
}
