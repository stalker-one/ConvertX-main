import type { FastifyInstance } from "fastify";

import { BaseHtml } from "../components/base";
import { Header } from "../components/header";
import { getAllInputs, getAllTargets } from "../converters/main";
import { ALLOW_UNAUTHENTICATED, BRANDING, WEBROOT } from "../helpers/env";
import { isEngineAvailable } from "../helpers/popularTools";
import { requireAuth, sendHtml } from "../services/user";

export async function listConvertersRoutes(fastify: FastifyInstance) {
  fastify.get("/converters", { preHandler: [requireAuth] }, async (_req, reply) => {
    const entries = Object.entries(getAllTargets());

    return sendHtml(
      reply,
      <BaseHtml webroot={WEBROOT} title="ConvertX — All Converters">
        <>
          <Header
            webroot={WEBROOT}
            allowUnauthenticated={ALLOW_UNAUTHENTICATED}
            branding={BRANDING}
            loggedIn
          />
          <main class="w-full flex-1 bg-subtle">
            <div class="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
              <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div class="min-w-0">
                  <h1 class="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                    Conversion <span class="cx-grad-text">engines</span>
                  </h1>
                  <p class="mt-1 text-sm text-ink-secondary tabular-nums">
                    {entries.length} registered engines powering 1,800+ formats with zero API keys.
                  </p>
                </div>
                <input
                  id="converter-search"
                  type="search"
                  placeholder="Filter engine or format…"
                  class="input-field w-full sm:max-w-xs"
                />
              </div>

              <div id="converter-grid" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {entries.map(([converter, targets]) => {
                  const inputs = getAllInputs(converter);
                  const ready = isEngineAvailable(converter);
                  const searchText = `${converter} ${inputs.join(" ")} ${targets.join(" ")}`.toLowerCase();

                  return (
                    <article
                      data-converter-card="true"
                      data-search={searchText}
                      class="cx-glass flex flex-col gap-3 rounded-2xl p-5 transition-colors hover:border-violet-400/50"
                    >
                      <div class="flex items-center justify-between gap-3">
                        <div class="flex items-center gap-2.5">
                          <span
                            class={
                              ready
                                ? "h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/60"
                                : "h-2.5 w-2.5 shrink-0 rounded-full bg-ink-muted/40"
                            }
                            aria-hidden="true"
                          />
                          <h2 class="font-display text-base font-bold text-ink" safe>
                            {converter}
                          </h2>
                        </div>
                        <span
                          class={
                            ready
                              ? "rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300 whitespace-nowrap"
                              : "rounded-full border border-line bg-muted px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase text-ink-muted whitespace-nowrap"
                          }
                        >
                          {ready ? "Online" : "Optional"}
                        </span>
                      </div>
                      <div class="font-mono text-xs text-ink-muted tabular-nums">
                        {inputs.length} input formats · {targets.length} output formats
                      </div>
                      <div class="space-y-2 border-t border-line pt-3 text-xs text-ink-secondary">
                        <p class="line-clamp-2">
                          <strong class="font-medium text-ink">From:</strong>{" "}
                          <span safe>{inputs.join(", ")}</span>
                        </p>
                        <p class="line-clamp-2">
                          <strong class="font-medium text-ink">To:</strong>{" "}
                          <span safe>{targets.join(", ")}</span>
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </main>
          <script>
            {`(function(){var i=document.getElementById('converter-search');if(!i)return;i.addEventListener('input',function(){var q=i.value.toLowerCase().trim();document.querySelectorAll('[data-converter-card]').forEach(function(c){var s=c.getAttribute('data-search')||'';c.classList.toggle('hidden',Boolean(q)&&!s.includes(q));});});})();`}
          </script>
        </>
      </BaseHtml>,
    );
  });
}
