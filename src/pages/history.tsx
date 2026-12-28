import type { FastifyInstance } from "fastify";

import { BaseHtml } from "../components/base";
import { Header } from "../components/header";
import db from "../db/db";
import { Filename, Jobs } from "../db/types";
import {
  ALLOW_UNAUTHENTICATED,
  BRANDING,
  HIDE_HISTORY,
  LANGUAGE,
  TIMEZONE,
  WEBROOT,
} from "../helpers/env";
import { DeleteIcon } from "../icons/delete";
import { EyeIcon } from "../icons/eye";
import { requireAuth, sendHtml } from "../services/user";

export async function historyRoutes(fastify: FastifyInstance) {
  fastify.get("/history", { preHandler: [requireAuth] }, async (req, reply) => {
    if (HIDE_HISTORY) {
      return reply.redirect(`${WEBROOT}/`, 302);
    }

    const user = req.authUser;
    if (!user) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    let userJobs = db.query("SELECT * FROM jobs WHERE user_id = ?").as(Jobs).all(user.id).reverse();

    for (const job of userJobs) {
      const files = db.query("SELECT * FROM file_names WHERE job_id = ?").as(Filename).all(job.id);
      job.finished_files = files.length;
      job.files_detailed = files;
    }

    userJobs = userJobs.filter((job) => job.num_files > 0);

    return sendHtml(
      reply,
      <BaseHtml webroot={WEBROOT} title="ConvertX — Conversion History">
        <>
          <Header
            webroot={WEBROOT}
            branding={BRANDING}
            allowUnauthenticated={ALLOW_UNAUTHENTICATED}
            hideHistory={HIDE_HISTORY}
            loggedIn
          />
          <main class="w-full flex-1 bg-subtle">
            <div class="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
              <div class="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h1 class="text-2xl font-bold tracking-tight text-ink">Conversion history</h1>
                  <p class="mt-1 text-sm text-ink-secondary">
                    Review past jobs, inspect output files, or clean up old conversions.
                  </p>
                </div>
                <div class="flex items-center gap-2.5">
                  <button
                    id="delete-selected-btn"
                    type="button"
                    class="btn-secondary text-rose-600 dark:text-rose-400"
                    disabled
                  >
                    <DeleteIcon />
                    <span>
                      Delete selected (<span id="selected-count" class="tabular-nums">0</span>)
                    </span>
                  </button>
                  <a href={`${WEBROOT}/#workbench`} class="btn-primary">
                    New conversion
                  </a>
                </div>
              </div>

              <div class="panel p-0 overflow-hidden">
                {userJobs.length === 0 ? (
                  <div class="px-6 py-14 text-center">
                    <h2 class="text-base font-bold text-ink">No conversions yet</h2>
                    <p class="mt-1 text-sm text-ink-secondary">
                      Converted files will show up here for easy download and cleanup.
                    </p>
                    <a href={`${WEBROOT}/#workbench`} class="btn-primary mt-5">
                      Convert your first file
                    </a>
                  </div>
                ) : (
                  <div class="overflow-x-auto">
                    <table class="w-full table-auto text-left text-sm">
                      <thead class="border-b border-line bg-subtle text-xs font-semibold text-ink-muted">
                        <tr>
                          <th class="w-10 px-4 py-3">
                            <input
                              type="checkbox"
                              id="select-all"
                              class="size-4 cursor-pointer rounded border-line-strong accent-brand"
                              title="Select all"
                            />
                          </th>
                          <th class="w-10 px-2 py-3">
                            <span class="sr-only">Expand details</span>
                          </th>
                          <th class="px-4 py-3">Time</th>
                          <th class="px-4 py-3 text-right">Files</th>
                          <th class="px-4 py-3 text-right max-sm:hidden">Completed</th>
                          <th class="px-4 py-3">Status</th>
                          <th class="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {userJobs.map((job) => (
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
                              >
                                <svg
                                  id={`arrow-${job.id}`}
                                  xmlns="http://www.w3.org/2000/svg"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke-width="2"
                                  stroke="currentColor"
                                  class="inline-block size-4"
                                >
                                  <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    d="M8.25 4.5l7.5 7.5-7.5 7.5"
                                  />
                                </svg>
                              </td>
                              <td safe class="px-4 py-3.5 font-mono text-xs text-ink-secondary tabular-nums">
                                {new Date(job.date_created).toLocaleTimeString(LANGUAGE, {
                                  timeZone: TIMEZONE,
                                })}
                              </td>
                              <td class="px-4 py-3.5 text-right tabular-nums text-ink">{job.num_files}</td>
                              <td class="px-4 py-3.5 text-right tabular-nums text-ink max-sm:hidden">
                                {job.finished_files}
                              </td>
                              <td safe class="px-4 py-3.5 capitalize text-ink-secondary">
                                {job.status}
                              </td>
                              <td class="px-4 py-3.5 text-right">
                                <div class="inline-flex items-center justify-end gap-3">
                                  <a
                                    class="text-brand hover:text-brand-hover"
                                    href={`${WEBROOT}/results/${job.id}`}
                                    aria-label={`View job ${job.id}`}
                                  >
                                    <EyeIcon />
                                  </a>
                                  <form action={`${WEBROOT}/delete/${job.id}`} method="POST" class="inline">
                                    <button
                                      type="submit"
                                      class="cursor-pointer text-ink-muted hover:text-rose-600 dark:hover:text-rose-400"
                                      aria-label={`Delete job ${job.id}`}
                                    >
                                      <DeleteIcon />
                                    </button>
                                  </form>
                                </div>
                              </td>
                            </tr>
                            <tr id={`details-${job.id}`} class="hidden border-b border-line bg-subtle/50">
                              <td colspan="7" class="px-6 py-4">
                                <div class="space-y-1.5 text-xs text-ink-secondary">
                                  <div class="mb-2 font-semibold text-ink">Converted files</div>
                                  {job.files_detailed.map((file: Filename) => (
                                    <div class="flex items-center gap-2">
                                      <span class="truncate max-w-[40%]" title={file.file_name} safe>
                                        {file.file_name}
                                      </span>
                                      <span aria-hidden="true" class="text-ink-muted">→</span>
                                      <span class="truncate max-w-[40%] font-medium text-ink" title={file.output_file_name} safe>
                                        {file.output_file_name}
                                      </span>
                                    </div>
                                  ))}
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
              <p id="history-feedback" class="mt-4 hidden text-sm text-ink-secondary" role="status" />
            </div>
          </main>
          <script src={`${WEBROOT}/history.js`} defer />
        </>
      </BaseHtml>,
    );
  });
}
