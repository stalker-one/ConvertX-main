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
            <div class="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
              <div class="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h1 class="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                    All converter engines
                  </h1>
                  <p class="mt-1 text-sm text-ink-secondary tabular-nums">
                    {entries.length} registered conversion engines and their supported formats.
                  </p>
                </div>
                <input
                  id="converter-search"
                  type="search"
                  placeholder="Filter engine or format…"
                  class="input-field max-w-xs"
                />
              </div>

              <div id="converter-grid" class="grid grid-cols-1 gap-4 md:grid-cols-2">
                {entries.map(([converter, targets]) => {
                  const inputs = getAllInputs(converter);
                  const ready = isEngineAvailable(converter);
                  const searchText = `${converter} ${inputs.join(" ")} ${targets.join(" ")}`.toLowerCase();

                  return (
                    <article
                      data-converter-card="true"
                      data-search={searchText}
                      class="panel flex flex-col gap-3 p-5"
                    >
                      <div class="flex items-baseline justify-between gap-3">
                        <h2 class="text-base font-bold text-ink" safe>
                          {converter}
                        </h2>
                        <span
                          class={
                            ready
                              ? "text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap"
                              : "text-xs text-ink-muted whitespace-nowrap"
                          }
                        >
                          {ready ? "Ready" : "Not installed"}
                        </span>
                      </div>
                      <div class="text-xs text-ink-muted tabular-nums">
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
