import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type { FastifyInstance } from "fastify";
import sanitize from "sanitize-filename";

import db from "../db/db";
import { Jobs } from "../db/types";
import { getCookieOptions } from "../helpers/cookies";
import { ALLOW_UNAUTHENTICATED } from "../helpers/env";
import { uploadsDir } from "../helpers/paths";
import { requireAuth } from "../services/user";

export async function uploadRoutes(fastify: FastifyInstance) {
  fastify.post("/upload", { preHandler: [requireAuth] }, async (req, reply) => {
    try {
      const user = req.authUser;
      if (!user) {
        return reply.status(401).send({ error: "Please refresh the page and sign in to upload files." });
      }

      let activeJobId = req.cookies.jobId;
      let existingJob = activeJobId
        ? db.query("SELECT * FROM jobs WHERE id = ? AND user_id = ?").as(Jobs).get(activeJobId, user.id)
        : null;

      // Self-heal missing/stale job cookies (e.g. after server restart or Cloud Run scale-to-zero)
      if (!existingJob && ALLOW_UNAUTHENTICATED) {
        db.query("INSERT INTO jobs (user_id, date_created) VALUES (?, ?)").run(
          user.id,
          new Date().toISOString(),
        );
        const created = db
          .query("SELECT id FROM jobs WHERE user_id = ? ORDER BY id DESC")
          .get(user.id) as { id: number } | null;
        if (created) {
          activeJobId = String(created.id);
          existingJob = db
            .query("SELECT * FROM jobs WHERE id = ? AND user_id = ?")
            .as(Jobs)
            .get(activeJobId, user.id);
          reply.setCookie("jobId", activeJobId, getCookieOptions(req, 24 * 60 * 60));
        }
      }

      if (!activeJobId || !existingJob) {
        return reply.status(400).send({
          error: "Upload session expired. Please refresh the page and try again.",
        });
      }

      const userUploadsDir = path.join(uploadsDir, String(user.id), String(activeJobId));
      await mkdir(userUploadsDir, { recursive: true });

      const uploadedFiles: Array<{ fileName: string; size: number }> = [];
      const parts = req.parts();
      for await (const part of parts) {
        if (part.type === "file") {
          const sanitizedFileName = sanitize(part.filename || "upload") || "upload";
          const buffer = await part.toBuffer();
          await writeFile(path.join(userUploadsDir, sanitizedFileName), buffer);
          uploadedFiles.push({ fileName: sanitizedFileName, size: buffer.length });
        }
      }

      if (uploadedFiles.length === 0) {
        return reply.status(400).send({ error: "No file received. Please select a file and try again." });
      }

      return reply.status(200).send({
        message: "Files uploaded successfully.",
        jobId: String(activeJobId),
        fileName: uploadedFiles[0]!.fileName,
        files: uploadedFiles,
      });
    } catch (err) {
      console.error("Upload error:", err);
      const statusCode =
        typeof (err as { statusCode?: unknown }).statusCode === "number"
          ? (err as { statusCode: number }).statusCode
          : 500;
      const message =
        statusCode === 413
          ? "File is too large for this server. Try a smaller file."
          : "Upload failed on the server. Please try again.";
      return reply.status(statusCode).send({ error: message });
    }
  });
}
