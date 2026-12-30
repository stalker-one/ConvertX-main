import path from "node:path";

import type { FastifyInstance } from "fastify";

import { BaseHtml } from "../components/base";
import { Header } from "../components/header";
import db from "../db/db";
import { Filename, Jobs } from "../db/types";
import { buildDownloadUrl } from "../helpers/buildDownloadUrl";
import {
  ALLOW_UNAUTHENTICATED,
  BRANDING,
  HIDE_HISTORY,
  LANGUAGE,
  TIMEZONE,
  WEBROOT,
} from "../helpers/env";
import { getFormatColor } from "../helpers/formatColors";
import { DeleteIcon } from "../icons/delete";
import { DownloadIcon } from "../icons/download";
import { EyeIcon } from "../icons/eye";
import { requireAuth, sendHtml } from "../services/user";

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return date.toLocaleString(LANGUAGE, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      ...(TIMEZONE ? { timeZone: TIMEZONE } : {}),
    });
  } catch {
    return date.toISOString().replace("T", " ").slice(0, 16);
  }
}

function getFileOutcome(status: string): "succeeded" | "failed" | "pending" {
  const s = status.trim().toLowerCase();
  if (s === "done" || s === "success" || s === "completed") return "succeeded";
  if (s.includes("fail") || s.includes("error") || s.includes("not supported")) return "failed";
  return "pending";
}

function getFileExtension(name: string): string {
  return path.extname(name).replace(/^\./, "").toUpperCase() || "FILE";
}

function StatusBadge({ status, failedCount, totalCount }: { status: string; failedCount: number; totalCount: number }) {
  const lower = status.trim().toLowerCase();
  if (lower === "pending") {
    return (
      <span class="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        Processing
      </span>
    );
  }
  if (failedCount > 0 && failedCount >= totalCount) {
    return (
      <span class="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
        Failed
      </span>
    );
  }
  if (failedCount > 0) {
    return (
      <span class="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        Partial
      </span>
    );
  }
  return (
    <span class="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
      Completed
    </span>
  );
}

export async function historyRoutes(fastify: FastifyInstance) {
  fastify.get("/history", { preHandler: [requireAuth] }, async (req, reply) => {
    if (HIDE_HISTORY) {
      return reply.redirect(`${WEBROOT}/`, 302);
    }

    const user = req.authUser;
    if (!user) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    const userJobs = db
      .query("SELECT * FROM jobs WHERE user_id = ?")
      .as(Jobs)
      .all(user.id)
      .sort((a, b) => b.id - a.id)
      .filter((job) => job.num_files > 0);

    let totalFiles = 0;
    let totalSucceeded = 0;
    let totalFailed = 0;

    const enrichedJobs = userJobs.map((job) => {
      const files = db.query("SELECT * FROM file_names WHERE job_id = ?").as(Filename).all(job.id);
      let succeeded = 0;
      let failed = 0;
      const formatSet = new Set<string>();
      for (const f of files) {
        formatSet.add(getFileExtension(f.output_file_name || f.file_name));
        const outcome = getFileOutcome(f.status);
        if (outcome === "succeeded") succeeded += 1;
        else if (outcome === "failed") failed += 1;
      }
      totalFiles += job.num_files;
      totalSucceeded += succeeded;
      totalFailed += failed;
      return {
        job,
        files,
        succeeded,
        failed,
        formats: Array.from(formatSet).slice(0, 3),
        outputPath: `${user.id}/${job.id}/`,
      };
    });

    return sendHtml(
      reply,
      <BaseHtml
        webroot={WEBROOT}
        title="ConvertX — Conversion History"
        description="Review past conversion jobs, preview output files, download results, or clean up old files."
      >
        <>
          <Header
            webroot={WEBROOT}
            branding={BRANDING}
            allowUnauthenticated={ALLOW_UNAUTHENTICATED}
            hideHistory={HIDE_HISTORY}
            loggedIn
          />
          <main class="w-full flex-1 bg-subtle">
            <div class="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
              {/* Header */}
              <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div class="min-w-0">
                  <h1 class="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                    Conversion history
                  </h1>
                  <p class="mt-1 text-sm text-ink-secondary">
                    Review past jobs, download converted files, or clean up old sessions.
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    id="delete-selected-btn"
                    type="button"
                    class="btn-secondary text-xs text-rose-600 dark:text-rose-400 sm:text-sm"
                    disabled
                  >
                    <DeleteIcon />
                    <span>
                      Delete selected (<span id="selected-count" class="tabular-nums">0</span>)
                    </span>
                  </button>
                  <a href={`${WEBROOT}/stats`} class="btn-secondary text-xs sm:text-sm">
                    View Stats
                  </a>
                  <a href={`${WEBROOT}/#workbench`} class="btn-primary text-xs sm:text-sm">
                    New conversion
                  </a>
                </div>
              </div>

              {/* Summary Strip */}
              <div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <div class="panel min-w-0 p-4 sm:p-5">
                  <p class="text-xs font-medium uppercase tracking-wide text-ink-muted">Jobs</p>
                  <p class="mt-1 font-display text-2xl font-extrabold tabular-nums text-ink">
                    {enrichedJobs.length}
                  </p>
                </div>
                <div class="panel min-w-0 p-4 sm:p-5">
                  <p class="text-xs font-medium uppercase tracking-wide text-ink-muted">Files</p>
                  <p class="mt-1 font-display text-2xl font-extrabold tabular-nums text-ink">
                    {totalFiles}
                  </p>
                </div>
                <div class="panel min-w-0 p-4 sm:p-5">
                  <p class="text-xs font-medium uppercase tracking-wide text-ink-muted">Succeeded</p>
                  <p class="mt-1 font-display text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {totalSucceeded}
                  </p>
                </div>
                <div class="panel min-w-0 p-4 sm:p-5">
                  <p class="text-xs font-medium uppercase tracking-wide text-ink-muted">Failed</p>
                  <p class="mt-1 font-display text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                    {totalFailed}
                  </p>
                </div>
              </div>

              {/* Jobs Table */}
              <div class="panel overflow-hidden p-0">
                {enrichedJobs.length === 0 ? (
                  <div class="px-6 py-16 text-center">
                    <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-brand">
                      <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    <h2 class="mt-4 font-display text-lg font-bold text-ink">No conversions yet</h2>
                    <p class="mx-auto mt-1 max-w-sm text-sm text-ink-secondary">
                      Converted images, videos, PDFs, and documents will appear here for quick download and management.
                    </p>
                    <a href={`${WEBROOT}/#workbench`} class="btn-primary mt-5">
                      Convert your first file
                    </a>
                  </div>
                ) : (
                  <div class="overflow-x-auto">
                    <table class="w-full min-w-[640px] table-auto text-left text-sm">
                      <thead class="border-b border-line bg-subtle text-xs font-semibold uppercase tracking-wide text-ink-muted">
                        <tr>
                          <th class="w-10 px-4 py-3.5">
                            <input
                              type="checkbox"
                              id="select-all"
                              class="size-4 cursor-pointer rounded border-line-strong accent-brand"
                              title="Select all"
                            />
                          </th>
                          <th class="w-9 px-2 py-3.5">
                            <span class="sr-only">Expand details</span>
                          </th>
                          <th class="px-4 py-3.5">Job</th>
                          <th class="px-4 py-3.5">Date &amp; Time</th>
                          <th class="px-4 py-3.5">Formats</th>
                          <th class="px-4 py-3.5 text-right">Files</th>
                          <th class="px-4 py-3.5">Status</th>
                          <th class="px-4 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {enrichedJobs.map(({ job, files, succeeded, failed, formats, outputPath }) => (
                          <>
                            <tr
                              id={`job-row-${job.id}`}
                              class="border-b border-line transition-colors hover:bg-subtle/60"
                            >
                              <td class="px-4 py-3.5">
                                <input
                                  type="checkbox"
                                  class="size-4 cursor-pointer rounded border-line-strong accent-brand"
                                  data-checkbox-type="job"
                                  data-job-id={job.id}
                                />
                              </td>
                              <td
                                class="job-details-toggle cursor-pointer px-2 py-3.5 text-ink-muted hover:text-ink"
                                data-job-id={job.id}
                                title="Expand files"
                              >
                                <svg
                                  id={`arrow-${job.id}`}
                                  xmlns="http://www.w3.org/2000/svg"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke-width="2"
                                  stroke="currentColor"
                                  class="inline-block size-4 transition-transform"
                                >
                                  <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    d="M8.25 4.5l7.5 7.5-7.5 7.5"
                                  />
                                </svg>
                              </td>
                              <td class="px-4 py-3.5 font-mono text-xs font-semibold text-ink">
                                #{job.id}
                              </td>
                              <td safe class="px-4 py-3.5 whitespace-nowrap text-xs text-ink-secondary tabular-nums">
                                {formatTimestamp(job.date_created)}
                              </td>
                              <td class="px-4 py-3.5 text-xs text-ink-secondary">
                                {formats.length > 0 ? (
                                  <div class="flex flex-wrap gap-1.5">
                                    {formats.map((fmt) => (
                                      <span
                                        safe
                                        class="inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-white"
                                        style={`background:${getFormatColor(fmt)}`}
                                      >
                                        {fmt}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <span class="text-ink-muted">—</span>
                                )}
                              </td>
                              <td class="px-4 py-3.5 text-right text-xs tabular-nums text-ink">
                                <span class="font-semibold">{succeeded}</span>
                                <span class="text-ink-muted">/{job.num_files}</span>
                              </td>
                              <td class="px-4 py-3.5">
                                <StatusBadge
                                  status={job.status}
                                  failedCount={failed}
                                  totalCount={files.length || job.num_files}
                                />
                              </td>
                              <td class="px-4 py-3.5 text-right">
                                <div class="inline-flex items-center justify-end gap-3">
                                  <a
                                    class="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-brand-hover"
                                    href={`${WEBROOT}/results/${job.id}`}
                                    aria-label={`View job ${job.id}`}
                                  >
                                    <EyeIcon />
                                    <span>Open</span>
                                  </a>
                                  <form action={`${WEBROOT}/delete/${job.id}`} method="POST" class="inline">
                                    <button
                                      type="submit"
                                      class="cursor-pointer rounded p-1 text-ink-muted transition-colors hover:text-rose-600 dark:hover:text-rose-400"
                                      aria-label={`Delete job ${job.id}`}
                                    >
                                      <DeleteIcon />
                                    </button>
                                  </form>
                                </div>
                              </td>
                            </tr>
                            <tr id={`details-${job.id}`} class="hidden border-b border-line bg-subtle/60">
                              <td colspan="8" class="px-3 py-3 sm:px-6 sm:py-4">
                                <div class="space-y-2 text-xs">
                                  <div class="font-semibold uppercase tracking-wide text-ink-muted">
                                    Converted files
                                  </div>
                                  {files.length === 0 ? (
                                    <p class="text-ink-muted">Still processing or no output files recorded.</p>
                                  ) : (
                                    <div class="divide-y divide-line rounded-lg border border-line bg-card">
                                      {files.map((file: Filename) => {
                                        const outcome = getFileOutcome(file.status);
                                        const downloadUrl = buildDownloadUrl(
                                          WEBROOT,
                                          outputPath,
                                          file.output_file_name,
                                        );
                                        return (
                                          <div class="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-3.5">
                                            <div class="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                                              <span class="truncate text-ink-secondary sm:max-w-[36%]" title={file.file_name} safe>
                                                {file.file_name}
                                              </span>
                                              <span aria-hidden="true" class="hidden text-ink-muted sm:inline">→</span>
                                              <span class="truncate font-semibold text-ink sm:max-w-[40%]" title={file.output_file_name} safe>
                                                {file.output_file_name}
                                              </span>
                                              <span
                                                safe
                                                class={
                                                  outcome === "failed"
                                                    ? "text-rose-600 dark:text-rose-400 font-medium break-words"
                                                    : "text-emerald-600 dark:text-emerald-400 font-medium"
                                                }
                                              >
                                                {outcome === "failed" ? "Failed" : "Done"}
                                              </span>
                                            </div>
                                            {outcome !== "failed" && (
                                              <a
                                                href={downloadUrl}
                                                download={file.output_file_name}
                                                class="inline-flex items-center gap-1 font-semibold text-brand hover:text-brand-hover"
                                              >
                                                <DownloadIcon />
                                                <span>Download</span>
                                              </a>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          </>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <p id="history-feedback" class="hidden text-sm text-ink-secondary" role="status" />
            </div>
          </main>
          <script src={`${WEBROOT}/history.js`} defer />
        </>
      </BaseHtml>,
    );
  });
}
