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
import { POPULAR_TOOLS, TOOL_CATEGORIES, type ToolCategory } from "../helpers/popularTools";
import { type AuthUser, sendHtml, verifyAuthToken } from "../services/user";
import { FIRST_RUN } from "./user";

function ToolIcon({ category }: { category: ToolCategory }) {
  if (category === "image") {
    return (
      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25z"
        />
      </svg>
    );
  }
  if (category === "video") {
    return (
      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z"
        />
      </svg>
    );
  }
  if (category === "audio") {
    return (
      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 001.632-2.163zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z"
        />
      </svg>
    );
  }
  if (category === "pdf") {
    return (
      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
        />
      </svg>
    );
  }
  if (category === "data") {
    return (
      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 01-1.125-1.125M3.375 19.5h7.5c.621 0 1.125-.504 1.125-1.125m-9.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-7.5A1.125 1.125 0 0112 18.375m9.75-12.75c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125m19.5 0v1.5c0 .621-.504 1.125-1.125 1.125M2.25 5.625v1.5c0 .621.504 1.125 1.125 1.125m0 0h17.25m-17.25 0h7.5c.621 0 1.125.504 1.125 1.125M3.375 8.25c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m17.25-3.75h-7.5c-.621 0-1.125.504-1.125 1.125m8.625-1.125c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125"
        />
      </svg>
    );
  }
  return (
    <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
      />
    </svg>
  );
}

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
    const totalFormats = new Set(Object.values(allTargets).flat()).size;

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
          />

          <main class="w-full flex-1">
            {/* Hero Section — Clean TinyWow search-first focal anchor */}
            <section class="border-b border-line bg-subtle">
              <div class="mx-auto flex w-full max-w-4xl flex-col items-center px-4 py-12 text-center sm:px-6 sm:py-16">
                <h1 class="max-w-2xl text-3xl font-extrabold tracking-tight text-ink sm:text-5xl sm:leading-tight">
                  Free tools to convert any file easily
                </h1>
                <p class="mt-4 max-w-xl text-base text-ink-secondary sm:text-lg">
                  Convert images, video, audio, and documents directly from your browser, desktop, or phone.
                </p>

                {/* Central Search Bar */}
                <div class="relative mt-8 w-full max-w-2xl">
                  <svg
                    class="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted"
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
                    placeholder="Search conversion tools (e.g. PNG to JPG, MP4 to MP3, PDF)"
                    autocomplete="off"
                    class="h-13 w-full rounded-xl border border-line-strong bg-card pl-12 pr-4 text-sm text-ink shadow-xs placeholder:text-ink-muted transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 sm:text-base"
                  />
                </div>

                {/* Unboxed quiet summary line (zero pills) */}
                <p class="mt-5 text-xs text-ink-muted sm:text-sm tabular-nums">
                  {totalConverters} engines · {totalFormats}+ output formats · No signup required
                </p>
              </div>
            </section>

            {/* Quick Tool Cards Grid */}
            <section id="tools" class="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
              <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <h2 class="text-xl font-bold tracking-tight text-ink sm:text-2xl">
                  Popular conversion tools
                </h2>
                <div
                  role="tablist"
                  aria-label="Filter tools by category"
                  class="flex items-center gap-1 overflow-x-auto rounded-lg bg-muted p-1"
                >
                  {TOOL_CATEGORIES.map((cat) => (
                    <button
                      type="button"
                      role="tab"
                      data-category-tab={cat.id}
                      aria-selected={cat.id === "all" ? "true" : "false"}
                      class={
                        cat.id === "all"
                          ? "category-tab shrink-0 cursor-pointer whitespace-nowrap rounded-md bg-card px-3 py-1.5 text-xs font-semibold text-ink shadow-xs transition-colors sm:text-sm"
                          : "category-tab shrink-0 cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink sm:text-sm"
                      }
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div
                id="tool-grid"
                class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
              >
                {POPULAR_TOOLS.map((tool) => (
                  <button
                    type="button"
                    data-tool-card="true"
                    data-category={tool.category}
                    data-from={tool.from}
                    data-to={tool.to}
                    data-converter={tool.converter}
                    data-title={tool.title}
                    data-search={`${tool.title} ${tool.description} ${tool.categoryLabel} ${tool.from} ${tool.to} ${tool.converter}`.toLowerCase()}
                    class="group flex h-full cursor-pointer flex-col items-start rounded-xl border border-line bg-card p-5 text-left transition-colors duration-150 hover:border-brand/50 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  >
                    <div
                      class={`flex h-10 w-10 items-center justify-center rounded-lg ${tool.accentBg} ${tool.accentText}`}
                    >
                      <ToolIcon category={tool.category} />
                    </div>
                    <h3 class="mt-4 text-base font-bold text-ink group-hover:text-brand transition-colors" safe>
                      {tool.title}
                    </h3>
                    <p class="mt-1 text-sm leading-relaxed text-ink-secondary" safe>
                      {tool.description}
                    </p>
                    <span class="mt-auto pt-3 text-xs text-ink-muted" safe>
                      {tool.categoryLabel} · {tool.available ? "Ready" : "Engine missing"}
                    </span>
                  </button>
                ))}
              </div>

              <p
                id="tool-empty-state"
                class="mt-8 hidden rounded-xl border border-dashed border-line-strong bg-subtle px-6 py-10 text-center text-sm text-ink-secondary"
              >
                No preset tools match your search. Drop any file in the converter below to search all{" "}
                {totalFormats}+ formats.
              </p>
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
                  {/* Uploaded Files List */}
                  <div class="scrollbar-thin max-h-[45vh] overflow-y-auto">
                    <table
                      id="file-list"
                      class="w-full table-auto text-left text-sm [&_td]:py-3 [&_td]:pr-3 [&_td]:first:max-w-[40vw] [&_td]:first:truncate [&_tr]:border-b [&_tr]:border-line"
                    />
                  </div>

                  {/* Dropzone */}
                  <div
                    id="dropzone"
                    class="relative flex min-h-48 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-line-strong bg-subtle px-6 py-10 text-center transition-colors hover:border-brand/60 [&.dragover]:border-brand [&.dragover]:bg-brand-soft/60"
                  >
                    <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-brand">
                      <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                        />
                      </svg>
                    </div>
                    <p class="mt-4 text-sm font-semibold text-ink sm:text-base">
                      Choose files or drag and drop here
                    </p>
                    <p class="mt-1 text-xs text-ink-muted">
                      Images, video, audio, PDF, Markdown, TXT, CSV, and JSON — no API keys needed
                    </p>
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
              <div class="grid grid-cols-1 gap-8 md:grid-cols-3">
                <div>
                  <p class="font-mono text-xs font-medium text-brand tabular-nums">01</p>
                  <h3 class="mt-2 text-base font-bold text-ink">Drop your files</h3>
                  <p class="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                    Upload one or multiple files directly from desktop, tablet, or mobile.
                  </p>
                </div>
                <div>
                  <p class="font-mono text-xs font-medium text-brand tabular-nums">02</p>
                  <h3 class="mt-2 text-base font-bold text-ink">Select target format</h3>
                  <p class="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                    Start from a popular preset card or pick any output format from the searchable list.
                  </p>
                </div>
                <div>
                  <p class="font-mono text-xs font-medium text-brand tabular-nums">03</p>
                  <h3 class="mt-2 text-base font-bold text-ink">Download instantly</h3>
                  <p class="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                    Preview results right away, grab individual files, or save everything as a TAR archive.
                  </p>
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
