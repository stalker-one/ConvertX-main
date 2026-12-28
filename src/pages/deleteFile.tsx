import { unlink } from "node:fs/promises";
import path from "node:path";

import type { FastifyInstance } from "fastify";
import sanitize from "sanitize-filename";

import db from "../db/db";
import { WEBROOT } from "../helpers/env";
import { uploadsDir } from "../helpers/paths";
import { requireAuth } from "../services/user";

export async function deleteFileRoutes(fastify: FastifyInstance) {
  fastify.post<{ Body: { filename?: string } }>(
    "/delete",
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const user = req.authUser!;
      const jobId = req.cookies.jobId;
      if (!jobId) {
        return reply.redirect(`${WEBROOT}/`, 302);
      }

      const existingJob = db
        .query("SELECT * FROM jobs WHERE id = ? AND user_id = ?")
        .get(jobId, user.id);

      if (!existingJob) {
        return reply.redirect(`${WEBROOT}/`, 302);
      }

      const filename = req.body?.filename;
      if (typeof filename !== "string") {
        return reply.status(400).send({ message: "Filename is required." });
      }

      const userUploadsDir = path.join(uploadsDir, user.id, jobId);
      const sanitized = sanitize(filename);
      const targetPath = path.join(userUploadsDir, sanitized);

      try {
        await unlink(targetPath);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") {
          return reply.status(404).send({ message: "File not found." });
        }
        throw e;
      }

      return {
        message: "File deleted successfully.",
      };
    },
  );
}
