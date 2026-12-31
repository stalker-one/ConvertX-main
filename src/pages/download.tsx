import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, readdir, readFile, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import type { FastifyInstance } from "fastify";
import sanitize from "sanitize-filename";

import db from "../db/db";
import { WEBROOT } from "../helpers/env";
import { outputDir } from "../helpers/paths";
import { createZipBuffer, type ZipEntryInput } from "../helpers/zip";
import { requireAuth } from "../services/user";

const execFileAsync = promisify(execFile);
const archiveBuilds = new Map<string, Promise<void>>();

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function downloadRoutes(fastify: FastifyInstance) {
  fastify.get<{ Params: { userId: string; jobId: string; fileName: string } }>(
    "/download/:userId/:jobId/:fileName",
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const user = req.authUser!;
      const job = db
        .query("SELECT * FROM jobs WHERE user_id = ? AND id = ?")
        .get(user.id, req.params.jobId);

      if (!job) {
        return reply.redirect(`${WEBROOT}/results`, 302);
      }

      const jobId = sanitize(req.params.jobId);
      const fileName = sanitize(req.params.fileName);
      const filePath = path.join(outputDir, user.id, jobId, fileName);

      if (!(await fileExists(filePath))) {
        return reply.status(404).send({ message: "Converted file not found." });
      }

      return reply
        .header("Content-Disposition", `attachment; filename="${fileName}"`)
        .type("application/octet-stream")
        .send(createReadStream(filePath));
    },
  );

  fastify.get<{ Params: { jobId: string } }>(
    "/archive/:jobId",
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const user = req.authUser!;
      const job = db
        .query("SELECT * FROM jobs WHERE user_id = ? AND id = ?")
        .get(user.id, req.params.jobId);

      if (!job) {
        return reply.redirect(`${WEBROOT}/results`, 302);
      }

      const jobId = sanitize(decodeURIComponent(req.params.jobId));
      const outputPath = path.join(outputDir, user.id, jobId);
      const outputTarName = `converted_files_${jobId}.tar`;
      const outputTar = path.join(outputPath, outputTarName);

      const archiveKey = `${user.id}/${jobId}`;
      let archiveBuild = archiveBuilds.get(archiveKey);
      if (!archiveBuild) {
        const build = async () => {
          const outputTarTemp = path.join(outputPath, `${outputTarName}.tmp-${randomUUID()}`);
          try {
            const entries = await readdir(outputPath, { withFileTypes: true });
            const filesToArchive = entries
              .filter(
                (entry) =>
                  entry.isFile() &&
                  entry.name !== outputTarName &&
                  !entry.name.startsWith(`${outputTarName}.tmp-`),
              )
              .map((entry) => entry.name);

            const tarArgs =
              filesToArchive.length > 0
                ? ["-cf", outputTarTemp, "-C", outputPath, ...filesToArchive]
                : ["-cf", outputTarTemp, "-T", "/dev/null"];
            await execFileAsync("tar", tarArgs);
            await rename(outputTarTemp, outputTar);
          } finally {
            if (await fileExists(outputTarTemp)) {
              await unlink(outputTarTemp);
            }
          }
        };

        archiveBuild = build().finally(() => {
          archiveBuilds.delete(archiveKey);
        });
        archiveBuilds.set(archiveKey, archiveBuild);
      }

      await archiveBuild;
      return reply
        .header("Content-Disposition", `attachment; filename="${outputTarName}"`)
        .type("application/x-tar")
        .send(createReadStream(outputTar));
    },
  );

  fastify.get<{ Params: { jobId: string } }>(
    "/archive-zip/:jobId",
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const user = req.authUser!;
      const job = db
        .query("SELECT * FROM jobs WHERE user_id = ? AND id = ?")
        .get(user.id, req.params.jobId);

      if (!job) {
        return reply.redirect(`${WEBROOT}/results`, 302);
      }

      const jobId = sanitize(decodeURIComponent(req.params.jobId));
      const outputPath = path.join(outputDir, user.id, jobId);
      const outputZipName = `converted_files_${jobId}.zip`;

      const dirExists = await fileExists(outputPath);
      if (!dirExists) {
        return reply.status(404).send({ message: "No converted outputs found for this job." });
      }

      const entries = await readdir(outputPath, { withFileTypes: true });
      const filesToArchive = entries
        .filter(
          (entry) =>
            entry.isFile() &&
            !entry.name.startsWith("converted_files_") &&
            !entry.name.includes(".tmp-"),
        )
        .map((entry) => entry.name);

      if (filesToArchive.length === 0) {
        return reply.status(404).send({ message: "No converted outputs available to zip." });
      }

      const MAX_ZIP_BYTES = 200 * 1024 * 1024;
      let totalBytes = 0;
      const zipEntries: ZipEntryInput[] = [];
      for (const name of filesToArchive) {
        const fullPath = path.join(outputPath, name);
        const info = await stat(fullPath);
        totalBytes += info.size;
        if (totalBytes > MAX_ZIP_BYTES) {
          return reply
            .status(413)
            .send({ message: "Combined outputs exceed 200 MB. Download files individually or use TAR." });
        }
        const data = await readFile(fullPath);
        zipEntries.push({ name, data, modified: info.mtime });
      }

      const zipBuffer = createZipBuffer(zipEntries);
      return reply
        .header("Content-Disposition", `attachment; filename="${outputZipName}"`)
        .type("application/zip")
        .send(zipBuffer);
    },
  );
}
