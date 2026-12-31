import type { FastifyInstance } from "fastify";

import { BaseHtml } from "../components/base";
import { Header } from "../components/header";
import db from "../db/db";
import { Filename, Jobs } from "../db/types";
import { buildDownloadUrl } from "../helpers/buildDownloadUrl";
import { clearCookieOptions } from "../helpers/cookies";
import { ALLOW_UNAUTHENTICATED, BRANDING, WEBROOT } from "../helpers/env";
import { getFormatColor } from "../helpers/formatColors";
import { DeleteIcon } from "../icons/delete";
import { DownloadIcon } from "../icons/download";
import { EyeIcon } from "../icons/eye";
import { requireAuth, sendHtml } from "../services/user";

function ResultsArticle({
  job,
  files,
  outputPath,
}: {
  job: Jobs;
  files: Filename[];
  outputPath: string;
}) {
  const isCompleted =
    job.status === "completed" || (job.status !== "pending" && files.length >= job.num_files);
  const progressMax = Math.max(job.num_files, files.length, 1);
  const pendingStyle = isCompleted ? "" : "pointer-events: none;";
  const pendingAttrs = isCompleted ? {} : { disabled: true, "aria-busy": "true" };

  return (
    <div class="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div class="min-w-0">
          <h1 class="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            {isCompleted ? "Your files are ready" : "Converting your files…"}
          </h1>
          <p class="mt-1 text-sm text-ink-secondary tabular-nums">
            Job #{job.id} · {files.length} of {job.num_files} processed
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <a href={`${WEBROOT}/#workbench`} class="btn-secondary">
            Convert more
          </a>
          <form action={`${WEBROOT}/delete/${job.id}`} method="POST">
            <button
              type="submit"
              style={pendingStyle}
              class="btn-secondary text-rose-600 dark:text-rose-400"
              {...pendingAttrs}
            >
              <DeleteIcon />
              <span>Delete</span>
            </button>
          </form>
          <a
            style={pendingStyle}
            href={`${WEBROOT}/archive/${job.id}`}
            download={`converted_files_${job.id}.tar`}
            class="btn-secondary"
            {...pendingAttrs}
          >
            <DownloadIcon />
            <span>TAR</span>
          </a>
          <a
            style={pendingStyle}
            href={`${WEBROOT}/archive-zip/${job.id}`}
            download={`converted_files_${job.id}.zip`}
            class="btn-primary"
            {...pendingAttrs}
          >
            <DownloadIcon />
            <span>Download All (.zip)</span>
          </a>
        </div>
      </div>

      <div class="panel space-y-5">
        <progress
          max={progressMax}
          {...(isCompleted ? { value: progressMax } : {})}
          class="cx-progress block h-2 w-full appearance-none overflow-hidden rounded-full bg-muted"
        />

        <div class="overflow-x-auto">
          <table class="w-full table-auto text-left text-sm">
            <thead>
              <tr class="border-b border-line text-xs font-semibold uppercase tracking-wide text-ink-muted">
                <th class="py-3 pr-4">File name</th>
                <th class="py-3 pr-4">Status</th>
                <th class="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {files.map((file) => {
                const lowerStatus = file.status.toLowerCase();
                const conversionFailed =
                  lowerStatus.includes("fail") ||
                  lowerStatus.includes("error") ||
                  file.status === "File type not supported";
                const ext = (file.output_file_name.split(".").pop() || "FILE").toUpperCase();
                const chipColor = getFormatColor(ext);

                return (
                  <tr class="border-b border-line last:border-b-0">
                    <td class="max-w-[42vw] py-3.5 pr-4 font-medium text-ink">
                      <div class="flex min-w-0 items-center gap-2.5">
                        <span
                          class="inline-flex shrink-0 items-center rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-white"
                          style={`background:${chipColor}`}
                          safe
                        >
                          {ext}
                        </span>
                        <span class="truncate" safe>
                          {file.output_file_name}
                        </span>
                      </div>
                    </td>
                    <td
                      safe
                      class={
                        conversionFailed
                          ? "max-w-xs break-words py-3.5 pr-4 font-medium text-rose-600 dark:text-rose-400"
                          : "py-3.5 pr-4 font-medium text-emerald-700 dark:text-emerald-400"
                      }
                    >
                      {file.status}
                    </td>
                    <td class="py-3.5 text-right">
                      {conversionFailed ? (
                        <span class="text-xs text-ink-muted">Unavailable</span>
                      ) : (
                        <div class="inline-flex items-center justify-end gap-3">
                          <a
                            class="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink"
                            href={buildDownloadUrl(WEBROOT, outputPath, file.output_file_name)}
                            aria-label={`Preview ${file.output_file_name}`}
                          >
                            <EyeIcon />
                            <span class="hidden sm:inline">View</span>
                          </a>
                          <a
                            class="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-hover"
                            href={buildDownloadUrl(WEBROOT, outputPath, file.output_file_name)}
                            download={file.output_file_name}
                          >
                            <DownloadIcon />
                            <span>Download</span>
                          </a>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {files.length === 0 && (
                <tr>
                  <td colspan="3" class="py-8 text-center text-sm text-ink-muted">
                    Processing files. This page updates automatically.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export async function resultsRoutes(fastify: FastifyInstance) {
  fastify.get<{ Params: { jobId: string } }>(
    "/results/:jobId",
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const user = req.authUser!;
      if (req.cookies.job_id) {
        reply.clearCookie("job_id", clearCookieOptions(req));
      }

      const job = db
        .query("SELECT * FROM jobs WHERE user_id = ? AND id = ?")
        .as(Jobs)
        .get(user.id, req.params.jobId);

      if (!job) {
        return reply.status(404).send({ message: "Job not found." });
      }

      const outputPath = `${user.id}/${req.params.jobId}/`;
      const files = db
        .query("SELECT * FROM file_names WHERE job_id = ?")
        .as(Filename)
        .all(req.params.jobId);

      return sendHtml(
        reply,
        <BaseHtml webroot={WEBROOT} title="ConvertX — Results">
          <>
            <Header
              webroot={WEBROOT}
              allowUnauthenticated={ALLOW_UNAUTHENTICATED}
              loggedIn
              branding={BRANDING}
            />
            <main class="w-full flex-1 bg-subtle">
              <ResultsArticle job={job} files={files} outputPath={outputPath} />
            </main>
            <script src={`${WEBROOT}/results.js`} defer />
          </>
        </BaseHtml>,
      );
    },
  );

  fastify.post<{ Params: { jobId: string } }>(
    "/progress/:jobId",
    { preHandler: [requireAuth] },
    async (req, reply) => {
      const user = req.authUser!;
      if (req.cookies.job_id) {
        reply.clearCookie("job_id", clearCookieOptions(req));
      }

      const job = db
        .query("SELECT * FROM jobs WHERE user_id = ? AND id = ?")
        .as(Jobs)
        .get(user.id, req.params.jobId);

      if (!job) {
        return reply.status(404).send({ message: "Job not found." });
      }

      const outputPath = `${user.id}/${req.params.jobId}/`;
      const files = db
        .query("SELECT * FROM file_names WHERE job_id = ?")
        .as(Filename)
        .all(req.params.jobId);

      return sendHtml(reply, <ResultsArticle job={job} files={files} outputPath={outputPath} />);
    },
  );
}
