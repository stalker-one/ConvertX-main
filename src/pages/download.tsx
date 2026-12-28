import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, readdir, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import type { FastifyInstance } from "fastify";
import sanitize from "sanitize-filename";

import db from "../db/db";
import { WEBROOT } from "../helpers/env";
import { outputDir } from "../helpers/paths";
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
}
