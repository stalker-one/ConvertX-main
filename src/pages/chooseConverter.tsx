import type { FastifyInstance } from "fastify";

import { getPossibleTargets, parseFileName } from "../converters/main";
import { sendHtml } from "../services/user";

export async function chooseConverterRoutes(fastify: FastifyInstance) {
  fastify.post<{ Body: { fileType?: string; fileName?: string } }>(
    "/conversions",
    async (req, reply) => {
      const fileTypeInput = req.body?.fileType ?? "";
      const fileNameInput = req.body?.fileName;
      const fileType = (fileNameInput ? parseFileName(fileNameInput).filetype : "") || fileTypeInput;
      const possibleTargets = getPossibleTargets(fileType);

      return sendHtml(
        reply,
        <>
          <article class="convert_to_popup absolute z-30 mt-2 hidden max-h-72 w-full flex-col overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-card shadow-lg">
            {Object.entries(possibleTargets).map(([converter, targets]) => (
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
            {Object.entries(possibleTargets).map(([converter, targets]) => (
              <optgroup label={converter}>
                {targets.map((target) => (
                  <option value={`${target},${converter}`} safe>
                    {target}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </>,
      );
    },
  );
}
