import { randomInt } from "node:crypto";

import type { FastifyInstance } from "fastify";

import { BaseHtml } from "../components/base";
import { Header } from "../components/header";
import { getAllTargets } from "../converters/main";
import db from "../db/db";
import { User } from "../db/types";
import { clearCookieOptions, getCookieOptions } from "../helpers/cookies";
import {
  ACCOUNT_REGISTRATION,
  ALLOW_UNAUTHENTICATED,
  BRANDING,
  HIDE_HISTORY,
  UNAUTHENTICATED_USER_SHARING,
  WEBROOT,
} from "../helpers/env";
import { getFormatColor } from "../helpers/formatColors";
import {
  getCatalogStats,
  getFullToolCatalog,
  TOOL_CATEGORIES,
} from "../helpers/popularTools";
import { type AuthUser, sendHtml, verifyAuthToken } from "../services/user";
import { FIRST_RUN } from "./user";

export async function rootRoutes(fastify: FastifyInstance) {
  fastify.get("/", async (req, reply) => {
    const authCookie = req.cookies.auth;

    if (!ALLOW_UNAUTHENTICATED) {
      if (FIRST_RUN) {
        return reply.redirect(`${WEBROOT}/setup`, 302);
      }

      if (!authCookie) {
        return reply.redirect(`${WEBROOT}/login`, 302);
      }
    }

    let user: AuthUser | false = false;

    if (ALLOW_UNAUTHENTICATED) {
      if (authCookie) {
        const verifiedUser = await verifyAuthToken(req, authCookie);
        if (verifiedUser && verifiedUser.id) {
          const numericId = Number.parseInt(verifiedUser.id, 10);
          const isRegistered = numericId > 0 && numericId < 2 ** 24;
          if (
            !isRegistered ||
            db.query("SELECT * FROM users WHERE id = ?").as(User).get(verifiedUser.id)
          ) {
            user = verifiedUser;
          }
        }
      }

      if (!user) {
        const newUserId = String(
          UNAUTHENTICATED_USER_SHARING
            ? 0
            : randomInt(2 ** 24, Math.min(2 ** 48 + 2 ** 24 - 1, Number.MAX_SAFE_INTEGER)),
        );
        const accessToken = fastify.jwt.sign({ id: newUserId }, { expiresIn: "1d" });
        user = { id: newUserId };
        reply.setCookie("auth", accessToken, getCookieOptions(req, 24 * 60 * 60));
      }
    } else if (authCookie) {
      user = await verifyAuthToken(req, authCookie);
      if (user !== false && user.id) {
        const existingUser = db.query("SELECT * FROM users WHERE id = ?").as(User).get(user.id);
        if (!existingUser) {
          reply.clearCookie("auth", clearCookieOptions(req));
          return reply.redirect(`${WEBROOT}/login`, 302);
        }
      }
    }

    if (!user) {
      return reply.redirect(`${WEBROOT}/login`, 302);
    }

    db.query("INSERT INTO jobs (user_id, date_created) VALUES (?, ?)").run(
      user.id,
      new Date().toISOString(),
    );

    const jobRow = db
      .query("SELECT id FROM jobs WHERE user_id = ? ORDER BY id DESC")
      .get(user.id) as { id: number } | null;

    const id = jobRow?.id ?? 1;
    reply.setCookie("jobId", String(id), getCookieOptions(req, 24 * 60 * 60));

    const allTargets = getAllTargets();
    const totalConverters = Object.keys(allTargets).length;
    const stats = getCatalogStats();
    const initialTools = getFullToolCatalog().slice(0, 24);
    const numericUserId = Number.parseInt(user.id, 10);
    const isRegisteredUser = Number.isFinite(numericUserId) && numericUserId > 0 && numericUserId < 2 ** 24;

    return sendHtml(
      reply,
      <BaseHtml webroot={WEBROOT}>
        <>
          <Header
            webroot={WEBROOT}
            branding={BRANDING}
            accountRegistration={ACCOUNT_REGISTRATION}
            allowUnauthenticated={ALLOW_UNAUTHENTICATED}
            hideHistory={HIDE_HISTORY}
            loggedIn
            isRegisteredUser={isRegisteredUser}
          />

          <main class="w-full flex-1">
            {/* Hero Section (Cosmic violet/cyan glow + search + stats strip + popular chips) */}
            <section class="relative overflow-hidden border-b border-line bg-subtle">
              <div
                aria-hidden="true"
                class="pointer-events-none absolute left-1/2 top-[-6rem] h-80 w-[44rem] -translate-x-1/2 rounded-full bg-violet-600/20 blur-3xl"
              />
              <div
                aria-hidden="true"
                class="pointer-events-none absolute right-[10%] top-12 h-48 w-64 rounded-full bg-cyan-500/12 blur-3xl"
              />
              <div class="relative mx-auto flex w-full max-w-4xl flex-col items-center px-4 py-12 text-center sm:px-6 sm:py-16">
                <div class="cx-glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-cyan-accent">
                  <span class="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  <span class="tabular-nums">
                    {stats.ready.toLocaleString()} tools ready right now · zero API keys
                  </span>
                </div>

                <h1 class="mt-5 max-w-2xl font-display text-4xl font-bold tracking-tight text-ink sm:text-6xl sm:leading-[1.06]">
                  Free tools to convert{" "}
                  <span class="cx-grad-text">any file, easily.</span>
                </h1>
                <p class="mt-4 max-w-xl text-sm text-ink-secondary sm:text-base">
                  Search {stats.total.toLocaleString()}+ conversion tools for images, video, audio, PDF, documents, ebooks, and 3D files.
                </p>

                {/* Central Search Bar with embedded gradient CTA */}
                <div class="cx-glass mt-7 flex w-full max-w-2xl items-center gap-2 rounded-2xl p-1.5 pl-4 shadow-lg shadow-violet-950/20">
                  <svg
                    class="h-5 w-5 shrink-0 text-ink-muted"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
                    />
                  </svg>
                  <input
                    id="tool-search"
                    type="search"
                    placeholder="Try “png to jpg”, “mp4 to gif”, or “heic”…"
                    autocomplete="off"
                    class="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none sm:text-base"
                  />
                  <button
                    type="button"
                    id="hero-search-btn"
                    class="btn-primary shrink-0 px-4 py-2.5 text-xs sm:px-5 sm:text-sm"
                  >
                    Search tools
                  </button>
                </div>

                {/* 4-Card KPI Strip */}
                <div class="mt-6 grid w-full max-w-2xl grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div class="cx-glass rounded-2xl px-3.5 py-3 text-left sm:text-center">
                    <p class="font-display text-xl font-bold tabular-nums text-ink">
                      {stats.total.toLocaleString()}+
                    </p>
                    <p class="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      Tools
                    </p>
                  </div>
                  <div class="cx-glass rounded-2xl px-3.5 py-3 text-left sm:text-center">
                    <p class="font-display text-xl font-bold tabular-nums text-cyan-accent">
                      {stats.ready.toLocaleString()}
                    </p>
                    <p class="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      Ready now
                    </p>
                  </div>
                  <div class="cx-glass rounded-2xl px-3.5 py-3 text-left sm:text-center">
                    <p class="font-display text-xl font-bold tabular-nums text-ink">
                      {totalConverters}
                    </p>
                    <p class="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      Engines
                    </p>
                  </div>
                  <div class="cx-glass rounded-2xl px-3.5 py-3 text-left sm:text-center">
                    <p class="font-display text-xl font-bold text-ink">Zero</p>
                    <p class="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      API keys
                    </p>
                  </div>
                </div>

                {/* Popular quick-jump format chips */}
                <div class="mt-5 flex max-w-2xl flex-wrap items-center justify-center gap-2 text-xs text-ink-muted">
                  <span class="font-medium">Popular:</span>
                  {[
                    { from: "png", to: "jpg", converter: "imagemagick", title: "PNG to JPG" },
                    { from: "mp4", to: "gif", converter: "ffmpeg", title: "MP4 to GIF" },
                    { from: "mp4", to: "mp3", converter: "ffmpeg", title: "MP4 to MP3" },
                    { from: "png", to: "pdf", converter: "builtin", title: "PNG to PDF" },
                    { from: "csv", to: "json", converter: "builtin", title: "CSV to JSON" },
                    { from: "webp", to: "png", converter: "imagemagick", title: "WEBP to PNG" },
                  ].map((chip) => (
                    <button
                      type="button"
                      data-tool-card="true"
                      data-from={chip.from}
                      data-to={chip.to}
                      data-converter={chip.converter}
                      data-title={chip.title}
                      class="cx-glass cursor-pointer rounded-full px-3 py-1 font-mono text-[11px] font-medium text-ink-secondary transition-colors hover:border-violet-400/60 hover:text-ink"
                    >
                      {chip.from.toUpperCase()}→{chip.to.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* All 1,000+ Conversion Tools Grid */}
            <section id="tools" class="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
              <div class="flex flex-col gap-4">
                <div class="flex flex-col justify-between gap-2 sm:flex-row sm:items-baseline">
                  <h2 class="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
                    All conversion tools ({stats.total.toLocaleString()}+)
                  </h2>
                  <p id="tool-count-label" class="font-mono text-xs text-ink-muted tabular-nums sm:text-sm">
                    Showing {initialTools.length} of {stats.total.toLocaleString()} tools
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Filter tools by category"
                  class="flex items-center gap-1.5 overflow-x-auto pb-1"
                >
                  {TOOL_CATEGORIES.map((cat) => (
                    <button
                      type="button"
                      role="tab"
                      data-category-tab={cat.id}
                      aria-selected={cat.id === "all" ? "true" : "false"}
                      class={
                        cat.id === "all"
                          ? "category-tab cx-grad shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold text-white shadow-sm shadow-violet-600/30 transition-all sm:text-sm"
                          : "category-tab cx-glass shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium text-ink-secondary transition-all hover:border-violet-400/50 hover:text-ink sm:text-sm"
                      }
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div
                id="tool-grid"
                class="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
              >
                {initialTools.map((tool) => {
                  const fromColor = getFormatColor(tool.from);
                  const toColor = getFormatColor(tool.to);
                  return (
                    <button
                      type="button"
                      data-tool-card="true"
                      data-category={tool.category}
                      data-from={tool.from}
                      data-to={tool.to}
                      data-converter={tool.converter}
                      data-title={tool.title}
                      class="group cx-glass flex h-full cursor-pointer flex-col items-start rounded-2xl p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-violet-400/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
                    >
                      <div class="flex w-full items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5">
                          <span
                            class="inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-white"
                            style={`background:${fromColor}`}
                            safe
                          >
                            {tool.from}
                          </span>
                          <span class="text-xs text-ink-muted" aria-hidden="true">→</span>
                          <span
                            class="inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-white"
                            style={`background:${toColor}`}
                            safe
                          >
                            {tool.to}
                          </span>
                        </div>
                        <span
                          class={
                            tool.available
                              ? "h-2 w-2 shrink-0 rounded-full bg-emerald-400"
                              : "h-2 w-2 shrink-0 rounded-full bg-ink-muted/40"
                          }
                          title={tool.available ? "Ready locally" : tool.converter}
                          aria-hidden="true"
                        />
                      </div>
                      <h3 class="mt-3.5 font-display text-base font-bold text-ink transition-colors group-hover:text-cyan-accent" safe>
                        {tool.title}
                      </h3>
                      <p class="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-secondary" safe>
                        {tool.description}
                      </p>
                      <span class="mt-auto pt-3 font-mono text-[11px] text-ink-muted" safe>
                        {tool.categoryLabel} · {tool.available ? "Ready" : tool.converter}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div class="mt-8 flex flex-col items-center gap-3">
                <button
                  type="button"
                  id="load-more-tools"
                  class="btn-secondary px-6 py-2.5"
                >
                  Load more tools
                </button>
                <p
                  id="tool-empty-state"
                  class="hidden w-full rounded-xl border border-dashed border-line-strong bg-subtle px-6 py-10 text-center text-sm text-ink-secondary"
                >
                  No tools match that filter. Drop any file in the converter below to search every registered engine.
                </p>
              </div>
            </section>

            {/* Live Converter Workbench */}
            <section id="workbench" class="border-y border-line bg-subtle py-12 sm:py-16">
              <div class="mx-auto w-full max-w-4xl px-4 sm:px-6">
                <div class="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                  <div>
                    <h2 id="workbench-title" class="text-2xl font-bold tracking-tight text-ink">
                      Convert files
                    </h2>
                    <p id="workbench-subtitle" class="mt-1 text-sm text-ink-secondary">
                      Drop one or more files below, choose a target format, and convert immediately.
                    </p>
                  </div>
                  <button
                    type="button"
                    id="reset-preset-btn"
                    class="hidden cursor-pointer self-start text-xs font-medium text-brand hover:underline sm:self-auto"
                  >
                    Clear selected tool
                  </button>
                </div>

                <div class="panel space-y-6">
                  {/* Saved Conversion Presets / Profiles */}
                  <div class="cx-glass space-y-3 rounded-2xl p-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex items-center gap-2">
                        <span class="font-display text-xs font-bold uppercase tracking-wider text-ink-secondary">
                          Saved presets
                        </span>
                        <span
                          id="preset-count"
                          class="rounded-full bg-canvas/70 px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-muted tabular-nums"
                        >
                          4
                        </span>
                      </div>
                      <button
                        type="button"
                        id="preset-save-toggle"
                        class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-line bg-canvas/60 px-3 py-1 text-xs font-semibold text-cyan-accent transition-colors hover:border-cyan-400/60 hover:text-ink"
                      >
                        <span aria-hidden="true">+</span>
                        Save current as preset
                      </button>
                    </div>

                    <form id="preset-save-form" class="hidden flex-col gap-2 sm:flex-row">
                      <input
                        id="preset-name-input"
                        type="text"
                        maxlength="40"
                        placeholder="Preset name (e.g. WebP Optimized, Podcast MP3)"
                        class="input-field h-9 flex-1 text-xs sm:text-sm"
                        autocomplete="off"
                      />
                      <div class="flex items-center gap-2">
                        <button type="submit" id="preset-save-btn" class="btn-primary h-9 px-4 text-xs">
                          Save
                        </button>
                        <button type="button" id="preset-cancel-btn" class="btn-secondary h-9 px-3 text-xs">
                          Cancel
                        </button>
                      </div>
                    </form>

                    <p id="preset-feedback" class="hidden text-xs font-medium" role="status"></p>

                    <div id="preset-list" class="flex flex-wrap items-center gap-2" aria-label="Saved conversion presets"></div>
                  </div>

                  {/* Inline Upload Feedback Banner */}
                  <div
                    id="upload-feedback"
                    role="alert"
                    class="hidden items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
                  >
                    <span id="upload-feedback-text"></span>
                    <button
                      type="button"
                      id="upload-feedback-close"
                      class="shrink-0 cursor-pointer text-xs font-semibold underline"
                    >
                      Dismiss
                    </button>
                  </div>

                  {/* Uploaded Files List */}
                  <div id="file-list-wrapper" class="hidden overflow-hidden rounded-xl border border-line bg-canvas">
                    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-subtle px-4 py-2 text-xs font-semibold text-ink-muted">
                      <div class="flex items-center gap-2">
                        <span>Selected files</span>
                        <span id="file-list-reorder-hint" class="hidden font-normal text-ink-muted/80">
                          · Drag to reorder
                        </span>
                      </div>
                      <span id="file-list-count" class="tabular-nums">0 files</span>
                    </div>
                    <div class="scrollbar-thin max-h-[45vh] overflow-y-auto px-4">
                      <table
                        id="file-list"
                        class="w-full table-auto text-left text-sm [&_td]:py-3 [&_td]:pr-3 [&_tr]:border-b [&_tr]:border-line [&_tr]:transition-colors [&_tr:last-child]:border-b-0"
                      />
                    </div>
                    <span id="file-list-live" class="sr-only" aria-live="polite" />
                  </div>

                  {/* Dropzone */}
                  <div
                    id="dropzone"
                    class="relative flex min-h-52 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-violet-400/50 bg-violet-500/[0.06] px-6 py-10 text-center transition-colors hover:border-cyan-400/70 [&.dragover]:border-cyan-400 [&.dragover]:bg-violet-500/15"
                  >
                    <div class="cx-grad flex h-13 w-13 items-center justify-center rounded-2xl text-white shadow-lg shadow-violet-600/35">
                      <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                        />
                      </svg>
                    </div>
                    <p class="mt-4 font-display text-base font-bold text-ink sm:text-lg">
                      Drop files here or click to browse
                    </p>
                    <p class="mt-1 text-xs text-ink-muted">
                      Images, video, audio, PDF, docs, CSV &amp; JSON · automatic chunked upload for large files
                    </p>
                    <span class="mt-4 inline-flex items-center rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#14142e] shadow-sm">
                      Select files
                    </span>
                    <input
                      type="file"
                      name="file"
                      multiple
                      aria-label="Choose files to convert"
                      class="absolute inset-0 size-full cursor-pointer opacity-0"
                    />
                  </div>

                  {/* Format Selector & Submit Form */}
                  <form method="post" action={`${WEBROOT}/convert`} class="space-y-4">
                    <input type="hidden" name="file_names" id="file_names" />
                    <div class="flex flex-col gap-3 sm:flex-row sm:items-start">
                      <div class="relative flex-1">
                        <label for="convert_to_search" class="sr-only">
                          Target output format
                        </label>
                        <input
                          id="convert_to_search"
                          type="search"
                          name="convert_to_search"
                          placeholder="Choose output format (e.g. jpg, png, mp3, mp4, pdf)"
                          autocomplete="off"
                          class="input-field h-11"
                        />
                        <div class="select_container relative">
                          <article class="convert_to_popup absolute z-30 mt-2 hidden max-h-72 w-full flex-col overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-card shadow-lg">
                            {Object.entries(allTargets).map(([converter, targets]) => (
                              <article
                                class="convert_to_group flex w-full flex-col border-b border-line p-4 last:border-b-0"
                                data-converter={converter}
                              >
                                <header class="mb-2 w-full text-xs font-semibold text-ink-muted" safe>
                                  {converter}
                                </header>
                                <ul class="convert_to_target flex flex-row flex-wrap gap-1.5">
                                  {targets.map((target) => (
                                    <button
                                      tabindex={0}
                                      class="target cursor-pointer rounded-md border border-line bg-subtle px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-brand hover:bg-brand-soft hover:text-brand"
                                      data-value={`${target},${converter}`}
                                      data-target={target}
                                      data-converter={converter}
                                      type="button"
                                      safe
                                    >
                                      {target}
                                    </button>
                                  ))}
                                </ul>
                              </article>
                            ))}
                          </article>

                          <select name="convert_to" aria-label="Convert to" required hidden>
                            <option selected disabled value="">
                              Convert to
                            </option>
                            {Object.entries(allTargets).map(([converter, targets]) => (
                              <optgroup label={converter}>
                                {targets.map((target) => (
                                  <option value={`${target},${converter}`} safe>
                                    {target}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </div>
                      </div>

                      <input
                        class="btn-primary h-11 w-full px-6 sm:w-auto"
                        type="submit"
                        value="Convert Files"
                        disabled
                      />
                    </div>
                  </form>
                </div>
              </div>
            </section>

            {/* Simple 3-Step Strip */}
            <section class="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
              <div class="grid grid-cols-1 gap-5 md:grid-cols-3">
                <div class="cx-glass rounded-2xl p-5">
                  <span class="cx-grad inline-grid h-9 w-9 place-items-center rounded-xl font-display text-sm font-bold text-white shadow-md shadow-violet-600/30">
                    01
                  </span>
                  <h3 class="mt-3 font-display text-base font-bold text-ink">Drop your files</h3>
                  <p class="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                    Upload one or multiple files directly from desktop, tablet, or mobile.
                  </p>
                </div>
                <div class="cx-glass rounded-2xl p-5">
                  <span class="cx-grad inline-grid h-9 w-9 place-items-center rounded-xl font-display text-sm font-bold text-white shadow-md shadow-violet-600/30">
                    02
                  </span>
                  <h3 class="mt-3 font-display text-base font-bold text-ink">Select target format</h3>
                  <p class="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                    Pick any of the {stats.total.toLocaleString()}+ conversion tools or search by extension.
                  </p>
                </div>
                <div class="cx-glass rounded-2xl p-5">
                  <span class="cx-grad inline-grid h-9 w-9 place-items-center rounded-xl font-display text-sm font-bold text-white shadow-md shadow-violet-600/30">
                    03
                  </span>
                  <h3 class="mt-3 font-display text-base font-bold text-ink">Download instantly</h3>
                  <p class="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                    Preview results right away, grab individual files, or save everything as a TAR archive.
                  </p>
                </div>
              </div>
            </section>

            {/* Live Desktop & Mobile App Downloads (verified v1.1.0 GitHub Release assets) */}
            <section id="downloads" class="border-t border-line bg-subtle py-12 sm:py-16">
              <div class="mx-auto w-full max-w-6xl px-4 sm:px-6">
                <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div>
                    <h2 class="text-2xl font-bold tracking-tight text-ink">
                      Download ConvertX apps
                    </h2>
                    <p class="mt-1 text-sm text-ink-secondary">
                      Official v1.1.0 desktop and mobile builds connected straight to this live server.
                    </p>
                  </div>
                  <a
                    href="https://github.com/stalker-one/ConvertX-main/releases/latest"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-xs font-semibold text-brand hover:text-brand-hover"
                  >
                    All releases &amp; checksums →
                  </a>
                </div>

                <div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {/* Windows */}
                  <div class="panel flex flex-col justify-between gap-4 p-5">
                    <div>
                      <h3 class="text-base font-bold text-ink">Windows</h3>
                      <p class="mt-1 text-xs leading-relaxed text-ink-secondary">
                        Windows 10/11 (x64) desktop installer or run-anywhere portable app.
                      </p>
                    </div>
                    <div class="flex flex-col gap-2">
                      <a
                        href="https://github.com/stalker-one/ConvertX-main/releases/download/v1.1.0/convertx-v1.1.0-windows-setup.exe"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="btn-primary w-full justify-center py-2 text-xs"
                      >
                        Download Setup (.exe)
                      </a>
                      <a
                        href="https://github.com/stalker-one/ConvertX-main/releases/download/v1.1.0/convertx-v1.1.0-windows-portable.exe"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="btn-secondary w-full justify-center py-2 text-xs"
                      >
                        Portable (.exe)
                      </a>
                    </div>
                  </div>

                  {/* Android */}
                  <div class="panel flex flex-col justify-between gap-4 p-5">
                    <div>
                      <h3 class="text-base font-bold text-ink">Android</h3>
                      <p class="mt-1 text-xs leading-relaxed text-ink-secondary">
                        Installable APK with native file picker and download manager support.
                      </p>
                    </div>
                    <div class="flex flex-col gap-2">
                      <a
                        href="https://github.com/stalker-one/ConvertX-main/releases/download/v1.1.0/convertx-v1.1.0-android.apk"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="btn-primary w-full justify-center py-2 text-xs"
                      >
                        Download APK
                      </a>
                      <button
                        type="button"
                        data-pwa-install="true"
                        class="hidden btn-secondary w-full justify-center py-2 text-xs"
                      >
                        Install Web App
                      </button>
                    </div>
                  </div>

                  {/* iOS */}
                  <div class="panel flex flex-col justify-between gap-4 p-5">
                    <div>
                      <h3 class="text-base font-bold text-ink">iPhone &amp; iPad</h3>
                      <p class="mt-1 text-xs leading-relaxed text-ink-secondary">
                        Full-screen iOS Home Screen profile with ConvertX app icon.
                      </p>
                    </div>
                    <div class="flex flex-col gap-2">
                      <a
                        href="https://github.com/stalker-one/ConvertX-main/releases/download/v1.1.0/convertx-v1.1.0-ios.mobileconfig"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="btn-primary w-full justify-center py-2 text-xs"
                      >
                        Download iOS Profile
                      </a>
                      <span class="text-center text-[11px] text-ink-muted">
                        Open in Settings → Profile Downloaded
                      </span>
                    </div>
                  </div>

                  {/* Linux & Self-Host */}
                  <div class="panel flex flex-col justify-between gap-4 p-5">
                    <div>
                      <h3 class="text-base font-bold text-ink">Linux &amp; Web</h3>
                      <p class="mt-1 text-xs leading-relaxed text-ink-secondary">
                        AppImage, Debian/Ubuntu package, and full self-hosted source bundle.
                      </p>
                    </div>
                    <div class="flex flex-col gap-2">
                      <a
                        href="https://github.com/stalker-one/ConvertX-main/releases/download/v1.1.0/convertx-v1.1.0-linux-x86_64.AppImage"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="btn-primary w-full justify-center py-2 text-xs"
                      >
                        Linux (.AppImage)
                      </a>
                      <div class="grid grid-cols-2 gap-2">
                        <a
                          href="https://github.com/stalker-one/ConvertX-main/releases/download/v1.1.0/convertx-v1.1.0-linux-x86_64.deb"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="btn-secondary justify-center py-2 text-xs"
                        >
                          .deb
                        </a>
                        <a
                          href="https://github.com/stalker-one/ConvertX-main/releases/download/v1.1.0/convertx-v1.1.0-web-desktop-mobile.zip"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="btn-secondary justify-center py-2 text-xs"
                        >
                          Web .zip
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </main>
          <script src={`${WEBROOT}/script.js`} defer />
        </>
      </BaseHtml>,
    );
  });
}
