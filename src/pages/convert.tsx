import { mkdir } from "node:fs/promises";

import type { FastifyInstance } from "fastify";
import sanitize from "sanitize-filename";

import { getTargetsForConverter, handleConvert } from "../converters/main";
import db from "../db/db";
import { Jobs } from "../db/types";
import { WEBROOT } from "../helpers/env";
import { normalizeFiletype } from "../helpers/normalizeFiletype";
import { outputDir, uploadsDir } from "../helpers/paths";
import { verifyAuthToken } from "../services/user";

export async function convertRoutes(fastify: FastifyInstance) {
  fastify.post<{ Body: { convert_to?: string; file_names?: string } }>(
    "/convert",
    async (req, reply) => {
      const authCookie = req.cookies.auth;
      if (!authCookie) {
        return reply.redirect(`${WEBROOT}/login`, 302);
      }

      const user = await verifyAuthToken(req, authCookie);
      if (!user) {
        return reply.redirect(`${WEBROOT}/login`, 302);
      }

      const jobId = req.cookies.jobId;
      if (!jobId) {
        return reply.redirect(`${WEBROOT}/`, 302);
      }

      const existingJob = db
        .query("SELECT * FROM jobs WHERE id = ? AND user_id = ?")
        .as(Jobs)
        .get(jobId, user.id);

      if (!existingJob) {
        return reply.redirect(`${WEBROOT}/`, 302);
      }

      const userUploadsDir = `${uploadsDir}${user.id}/${jobId}/`;
      const userOutputDir = `${outputDir}${user.id}/${jobId}/`;

      try {
        await mkdir(userOutputDir, { recursive: true });
      } catch (error) {
        console.error(`Failed to create the output directory: ${userOutputDir}.`, error);
      }

      const convertToRaw = req.body?.convert_to ?? "";
      const convertTo = normalizeFiletype(convertToRaw.split(",")[0] ?? "");
      const converterName = convertToRaw.split(",")[1];

      if (
        !converterName ||
        convertTo.includes("/") ||
        convertTo.includes("\\") ||
        convertTo.includes("..") ||
        !getTargetsForConverter(converterName)?.some(
          (target) => normalizeFiletype(target) === convertTo,
        )
      ) {
        return reply.redirect(`${WEBROOT}/`, 302);
      }

      let fileNames: string[];
      try {
        fileNames = JSON.parse(req.body?.file_names ?? "") as string[];
      } catch {
        return reply.redirect(`${WEBROOT}/`, 302);
      }

      if (!Array.isArray(fileNames) || fileNames.length === 0) {
        return reply.redirect(`${WEBROOT}/`, 302);
      }

      if (!fileNames.every((name) => typeof name === "string")) {
        return reply.redirect(`${WEBROOT}/`, 302);
      }

      for (let i = 0; i < fileNames.length; i++) {
        fileNames[i] = sanitize(fileNames[i] || "");
      }

      db.query("UPDATE jobs SET num_files = ?1, status = 'pending' WHERE id = ?2").run(
        fileNames.length,
        jobId,
      );

      handleConvert(fileNames, userUploadsDir, userOutputDir, convertTo, converterName, {
        value: jobId,
      })
        .then(() => {
          db.query("UPDATE jobs SET status = 'completed' WHERE id = ?1").run(jobId);
        })
        .catch((error) => {
          console.error("Error in conversion process:", error);
        });

      return reply.redirect(`${WEBROOT}/results/${jobId}`, 302);
    },
  );
}
