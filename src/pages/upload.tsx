import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type { FastifyInstance } from "fastify";
import sanitize from "sanitize-filename";

import db from "../db/db";
import { WEBROOT } from "../helpers/env";
import { uploadsDir } from "../helpers/paths";
import { requireAuth } from "../services/user";

export async function uploadRoutes(fastify: FastifyInstance) {
  fastify.post("/upload", { preHandler: [requireAuth] }, async (req, reply) => {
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

    const userUploadsDir = path.join(uploadsDir, user.id, jobId);
    await mkdir(userUploadsDir, { recursive: true });

    const parts = req.parts();
    for await (const part of parts) {
      if (part.type === "file") {
        const sanitizedFileName = sanitize(part.filename || "upload");
        const buffer = await part.toBuffer();
        await writeFile(path.join(userUploadsDir, sanitizedFileName), buffer);
      }
    }

    return {
      message: "Files uploaded successfully.",
    };
  });
}
