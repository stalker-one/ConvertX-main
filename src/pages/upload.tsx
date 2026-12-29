import { access, mkdir, open, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import type { FastifyInstance } from "fastify";
import sanitize from "sanitize-filename";

import db from "../db/db";
import { Jobs } from "../db/types";
import { getCookieOptions } from "../helpers/cookies";
import { ALLOW_UNAUTHENTICATED } from "../helpers/env";
import { uploadsDir } from "../helpers/paths";
import { requireAuth } from "../services/user";

const MAX_CHUNKS = 512; // 512 * 4 MB = 2 GB max upload safety ceiling
const MAX_CHUNK_BYTES = 16 * 1024 * 1024; // Well below Cloud Run's 32 MB per-request limit
const MAX_TOTAL_BYTES = MAX_CHUNKS * 4 * 1024 * 1024;

function isStrictNonNegativeInt(value: string): boolean {
  return /^\d+$/.test(value);
}

function hasPathSeparatorOrTraversal(rawName: string): boolean {
  return (
    rawName.includes("/") ||
    rawName.includes("\\") ||
    rawName.includes("\0") ||
    rawName === "." ||
    rawName === ".."
  );
}

export async function uploadRoutes(fastify: FastifyInstance) {
  fastify.post("/upload", { preHandler: [requireAuth] }, async (req, reply) => {
    try {
      const user = req.authUser;
      if (!user) {
        return reply.status(401).send({ error: "Please refresh the page and sign in to upload files." });
      }

      const fields: Record<string, string> = {};
      let partFilename = "";
      const chunkBuffers: Buffer[] = [];
      let chunkSize = 0;
      let sawFilePart = false;

      const parts = req.parts();
      for await (const part of parts) {
        if (part.type === "field") {
          if (typeof part.value === "string") {
            fields[part.fieldname] = part.value;
          }
        } else if (part.type === "file") {
          if (sawFilePart) {
            // Drain unexpected extra file part to prevent stream hanging
            for await (const _ of part.file) {
              // ignore
            }
            return reply.status(400).send({ error: "Upload one file chunk per request." });
          }
          sawFilePart = true;
          partFilename = part.filename || "";
          for await (const data of part.file) {
            const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
            chunkSize += buf.length;
            if (chunkSize > MAX_CHUNK_BYTES) {
              return reply.status(413).send({
                error: "Upload chunk exceeded the per-request limit (16 MB). Please refresh and try again.",
              });
            }
            chunkBuffers.push(buf);
          }
        }
      }

      if (!sawFilePart) {
        return reply.status(400).send({ error: "No file received. Please select a file and try again." });
      }

      const rawFileName = fields.fileName ?? partFilename;
      if (!rawFileName || hasPathSeparatorOrTraversal(rawFileName)) {
        return reply.status(400).send({ error: "Invalid file name." });
      }
      const sanitizedFileName = sanitize(rawFileName) || "upload";

      // Parse optional chunking metadata (defaults to single-shot upload)
      const hasChunkMeta = fields.chunkIndex !== undefined || fields.totalChunks !== undefined;
      let chunkIndex = 0;
      let totalChunks = 1;
      if (hasChunkMeta) {
        if (
          fields.chunkIndex === undefined ||
          fields.totalChunks === undefined ||
          !isStrictNonNegativeInt(fields.chunkIndex) ||
          !isStrictNonNegativeInt(fields.totalChunks)
        ) {
          return reply.status(400).send({ error: "Invalid upload chunk metadata." });
        }
        chunkIndex = Number.parseInt(fields.chunkIndex, 10);
        totalChunks = Number.parseInt(fields.totalChunks, 10);
        if (totalChunks < 1 || totalChunks > MAX_CHUNKS || chunkIndex < 0 || chunkIndex >= totalChunks) {
          return reply.status(400).send({ error: "Upload chunk index is out of range." });
        }
      }

      let explicitOffset: number | null = null;
      if (fields.offset !== undefined) {
        if (!isStrictNonNegativeInt(fields.offset)) {
          return reply.status(400).send({ error: "Invalid upload byte offset." });
        }
        explicitOffset = Number.parseInt(fields.offset, 10);
        if (explicitOffset < 0 || explicitOffset > MAX_TOTAL_BYTES) {
          return reply.status(400).send({ error: "Upload byte offset is out of range." });
        }
      }

      // Accept jobId from multipart field (reliable inside strict iframe cookie contexts) or cookie
      const requestedJobId =
        fields.jobId && isStrictNonNegativeInt(fields.jobId) ? fields.jobId : req.cookies.jobId;
      let activeJobId = requestedJobId;
      let existingJob = activeJobId
        ? db.query("SELECT * FROM jobs WHERE id = ? AND user_id = ?").as(Jobs).get(activeJobId, user.id)
        : null;

      // Self-heal missing/stale job cookies only on chunk 0 (or single-shot upload)
      if (!existingJob && ALLOW_UNAUTHENTICATED) {
        if (chunkIndex > 0) {
          return reply.status(409).send({
            error: "Upload session expired mid-upload. Please re-select the file and try again.",
          });
        }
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
        }
      }

      if (!activeJobId || !existingJob) {
        return reply.status(400).send({
          error: "Upload session expired. Please refresh the page and try again.",
        });
      }

      // Always keep the jobId cookie aligned with activeJobId so POST /convert matches
      if (req.cookies.jobId !== String(activeJobId)) {
        reply.setCookie("jobId", String(activeJobId), getCookieOptions(req, 24 * 60 * 60));
      }

      const resolvedUploadsDir = path.resolve(uploadsDir, String(user.id), String(activeJobId));
      await mkdir(resolvedUploadsDir, { recursive: true });

      const targetPath = path.resolve(resolvedUploadsDir, sanitizedFileName);
      if (!targetPath.startsWith(resolvedUploadsDir + path.sep)) {
        return reply.status(400).send({ error: "Invalid file path." });
      }

      const buffer = Buffer.concat(chunkBuffers, chunkSize);

      if (chunkIndex === 0) {
        await writeFile(targetPath, buffer);
      } else {
        try {
          await access(targetPath);
        } catch {
          return reply.status(409).send({
            error: "Upload session reset on the server. Please re-select the file and try again.",
          });
        }

        const currentStat = await stat(targetPath);
        const writeOffset = explicitOffset ?? currentStat.size;
        if (writeOffset > currentStat.size) {
          return reply.status(409).send({
            error: "Upload chunk arrived out of order. Please retry the upload.",
          });
        }

        const handle = await open(targetPath, "r+");
        try {
          await handle.write(buffer, 0, buffer.length, writeOffset);
        } finally {
          await handle.close();
        }
      }

      const finalStat = await stat(targetPath);
      const complete = chunkIndex === totalChunks - 1;

      return reply.status(200).send({
        message: complete ? "Files uploaded successfully." : "Chunk uploaded.",
        jobId: String(activeJobId),
        fileName: sanitizedFileName,
        complete,
        chunkIndex,
        totalChunks,
        size: finalStat.size,
      });
    } catch (err) {
      console.error("Upload error:", err);
      const statusCode =
        typeof (err as { statusCode?: unknown }).statusCode === "number"
          ? (err as { statusCode: number }).statusCode
          : 500;
      const message =
        statusCode === 413
          ? "Upload chunk exceeded the server limit. Please refresh and try again."
          : "Upload failed on the server. Please try again.";
      return reply.status(statusCode).send({ error: message });
    }
  });
}
