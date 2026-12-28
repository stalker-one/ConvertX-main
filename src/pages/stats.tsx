import path from "node:path";

import type { FastifyInstance } from "fastify";

import { BaseHtml } from "../components/base";
import { Header } from "../components/header";
import db from "../db/db";
import { Filename, Jobs } from "../db/types";
import {
  ALLOW_UNAUTHENTICATED,
  BRANDING,
  HIDE_HISTORY,
  WEBROOT,
} from "../helpers/env";
import { getCatalogStats } from "../helpers/popularTools";
import { sendHtml, verifyAuthToken } from "../services/user";

function classifyFileStatus(status: string): "succeeded" | "failed" | "pending" {
  const s = status.trim().toLowerCase();
  if (s === "done" || s === "success" || s === "completed") return "succeeded";
  if (s.includes("fail") || s.includes("error")) return "failed";
  return "pending";
}

function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatDayLabel(dateKey: string): string {
  const parsed = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateKey;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function extractExtension(fileName: string): string {
  const ext = path.extname(fileName).replace(/^\./, "").trim().toUpperCase();
  return ext || "OTHER";
}

export async function statsRoutes(fastify: FastifyInstance) {
  fastify.get<{ Querystring: { days?: string } }>("/api/stats", async (req, reply) => {
    const rawDays = (req.query.days ?? "7").toLowerCase();
    const range: "7" | "14" | "30" | "all" =
      rawDays === "14" || rawDays === "30" || rawDays === "all" ? rawDays : "7";

    let scopedUserId: string | null = null;
    if (!ALLOW_UNAUTHENTICATED) {
      const authCookie = req.cookies.auth;
      const user = authCookie ? await verifyAuthToken(req, authCookie) : null;
      if (!user) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      scopedUserId = user.id;
    }

    const allJobs = (
      scopedUserId !== null
        ? db.query("SELECT * FROM jobs WHERE user_id = ?").as(Jobs).all(scopedUserId)
        : db.query("SELECT * FROM jobs").as(Jobs).all()
    ).filter((j) => j.num_files > 0);

    const allFiles = db.query("SELECT * FROM file_names").as(Filename).all();
    const filesByJob = new Map<number, Filename[]>();
    for (const file of allFiles) {
      const list = filesByJob.get(file.job_id);
      if (list) list.push(file);
      else filesByJob.set(file.job_id, [file]);
    }

    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const dayCount = range === "all" ? 7 : Number(range);
    const cutoffDate =
      range === "all"
        ? null
        : new Date(todayUtc.getTime() - (dayCount - 1) * 24 * 60 * 60 * 1000);

    const filteredJobs = allJobs.filter((job) => {
      if (!cutoffDate) return true;
      const created = new Date(job.date_created);
      if (Number.isNaN(created.getTime())) return false;
      return created >= cutoffDate;
    });

    const timelineMap = new Map<string, { succeeded: number; failed: number; pending: number }>();
    if (range !== "all") {
      for (let i = dayCount - 1; i >= 0; i--) {
        const d = new Date(todayUtc.getTime() - i * 24 * 60 * 60 * 1000);
        timelineMap.set(toUtcDateKey(d), { succeeded: 0, failed: 0, pending: 0 });
      }
    }

    let totalSucceeded = 0;
    let totalFailed = 0;
    let totalPending = 0;
    const formatMap = new Map<string, { succeeded: number; failed: number; total: number }>();

    const recentJobs = filteredJobs
      .slice()
      .sort((a, b) => {
        const tA = new Date(a.date_created).getTime() || 0;
        const tB = new Date(b.date_created).getTime() || 0;
        return tB - tA || b.id - a.id;
      })
      .map((job) => {
        const files = filesByJob.get(job.id) ?? [];
        let succeeded = 0;
        let failed = 0;
        let pending = 0;
        const formatSet = new Set<string>();

        for (const f of files) {
          const outcome = classifyFileStatus(f.status);
          const ext = extractExtension(f.output_file_name || f.file_name);
          formatSet.add(ext);

          const fmtEntry = formatMap.get(ext) ?? { succeeded: 0, failed: 0, total: 0 };
          fmtEntry.total += 1;
          if (outcome === "succeeded") {
            succeeded += 1;
            fmtEntry.succeeded += 1;
          } else if (outcome === "failed") {
            failed += 1;
            fmtEntry.failed += 1;
          } else {
            pending += 1;
          }
          formatMap.set(ext, fmtEntry);
        }

        // Count unfinished files when job is still pending
        const accounted = succeeded + failed + pending;
        if (job.num_files > accounted) {
          pending += job.num_files - accounted;
        }

        totalSucceeded += succeeded;
        totalFailed += failed;
        totalPending += pending;

        const created = new Date(job.date_created);
        const dateKey = Number.isNaN(created.getTime()) ? toUtcDateKey(todayUtc) : toUtcDateKey(created);
        const bucket = timelineMap.get(dateKey) ?? { succeeded: 0, failed: 0, pending: 0 };
        bucket.succeeded += succeeded;
        bucket.failed += failed;
        bucket.pending += pending;
        timelineMap.set(dateKey, bucket);

        return {
          id: job.id,
          dateCreated: job.date_created,
          status: job.status,
          numFiles: job.num_files,
          succeeded,
          failed,
          pending,
          formats: Array.from(formatSet).slice(0, 3),
        };
      });

    // If "all" has no jobs yet, still return 7 clean zeroed days for an orderly chart axis.
    if (range === "all" && timelineMap.size === 0) {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(todayUtc.getTime() - i * 24 * 60 * 60 * 1000);
        timelineMap.set(toUtcDateKey(d), { succeeded: 0, failed: 0, pending: 0 });
      }
    }

    const timeline = Array.from(timelineMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, counts]) => ({
        date,
        label: formatDayLabel(date),
        succeeded: counts.succeeded,
        failed: counts.failed,
        pending: counts.pending,
        total: counts.succeeded + counts.failed + counts.pending,
      }));

    const formats = Array.from(formatMap.entries())
      .map(([format, counts]) => ({ format, ...counts }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);

    const finished = totalSucceeded + totalFailed;
    const total = finished + totalPending;
    const successRate = finished > 0 ? Math.round((totalSucceeded / finished) * 1000) / 10 : 0;
    const catalog = getCatalogStats();

    return reply.header("Cache-Control", "no-store").send({
      range,
      generatedAt: new Date().toISOString(),
      summary: {
        total,
        succeeded: totalSucceeded,
        failed: totalFailed,
        pending: totalPending,
        successRate,
        totalJobs: filteredJobs.length,
      },
      timeline,
      formats,
      recentJobs: recentJobs.slice(0, 10),
      catalog,
    });
  });

  fastify.get("/stats", async (req, reply) => {
    const authCookie = req.cookies.auth;
    const user = authCookie ? await verifyAuthToken(req, authCookie) : null;
    if (!ALLOW_UNAUTHENTICATED && !user) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    return sendHtml(
      reply,
      <BaseHtml
        webroot={WEBROOT}
        title="ConvertX — Conversion Analytics"
        description="Track recent successful and failed conversion counts across formats and jobs."
      >
        <>
          <Header
            webroot={WEBROOT}
            branding={BRANDING}
            allowUnauthenticated={ALLOW_UNAUTHENTICATED}
            hideHistory={HIDE_HISTORY}
            loggedIn={Boolean(user)}
          />
          <main class="w-full flex-1 bg-subtle">
            <div id="stats-root" class="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
              <div class="panel py-16 text-center text-sm text-ink-muted">
                Loading conversion analytics...
              </div>
            </div>
          </main>
          <script src={`${WEBROOT}/stats.js`} defer />
        </>
      </BaseHtml>,
    );
  });
}
