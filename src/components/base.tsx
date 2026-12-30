import { version } from "../../package.json";

export const BaseHtml = ({
  children,
  title = "ConvertX — Free File Converter Tools",
  description = "Convert images, video, audio, PDF, and documents fast in your browser, desktop, or mobile device.",
  webroot = "",
}: {
  children: JSX.Element;
  title?: string;
  description?: string;
  webroot?: string;
}) => (
  <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
      <meta name="webroot" content={webroot} />
      <meta name="description" content={description} />
      <meta name="theme-color" content="#060714" />
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      <meta name="apple-mobile-web-app-title" content="ConvertX" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content="website" />
      <meta name="twitter:card" content="summary" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <title safe>{title}</title>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="" />
      <link
        href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap"
        rel="stylesheet"
      />
      <link rel="stylesheet" href={`${webroot}/generated.css`} />
      <link rel="icon" type="image/svg+xml" href={`${webroot}/icon.svg`} />
      <link rel="icon" type="image/png" sizes="32x32" href={`${webroot}/favicon-32x32.png`} />
      <link rel="icon" type="image/png" sizes="16x16" href={`${webroot}/favicon-16x16.png`} />
      <link rel="apple-touch-icon" sizes="180x180" href={`${webroot}/apple-touch-icon.png`} />
      <link rel="manifest" href={`${webroot}/site.webmanifest`} />
      <script>
        {`(function(){try{var t=localStorage.getItem('cx-theme');if(t!=='light'){document.documentElement.classList.add('dark');}}catch(e){document.documentElement.classList.add('dark');}})();`}
      </script>
    </head>
    <body class="flex min-h-screen w-full flex-col bg-canvas text-ink">
      {children}
      <footer class="mt-auto w-full border-t border-line bg-subtle">
        <div class="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-ink-muted sm:flex-row sm:px-6">
          <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 sm:justify-start">
            <span class="inline-flex items-center gap-2 font-display font-bold text-ink">
              <span class="cx-grad inline-grid h-6 w-6 place-items-center rounded-lg text-white">
                <svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.6" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
                </svg>
              </span>
              <span>Convert<span class="cx-grad-text">X</span></span>
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              data-open-update-modal="true"
              class="inline-flex cursor-pointer items-center gap-1.5 font-mono text-xs font-medium text-ink-secondary transition-colors hover:text-cyan-accent"
              aria-label="Open application details and check for updates"
            >
              <span safe>v{version || "1.0.0"}</span>
              <span
                data-update-dot="true"
                class="hidden h-2 w-2 rounded-full bg-brand"
                aria-hidden="true"
              ></span>
            </button>
            <span aria-hidden="true">·</span>
            <span>Web, Desktop &amp; Mobile</span>
          </div>
          <div class="flex flex-wrap items-center justify-center gap-5">
            <a href={`${webroot}/converters`} class="hover:text-ink transition-colors whitespace-nowrap">
              All Converters
            </a>
            <a href={`${webroot}/history`} class="hover:text-ink transition-colors whitespace-nowrap">
              History
            </a>
            <a href={`${webroot}/stats`} class="hover:text-ink transition-colors whitespace-nowrap">
              Stats
            </a>
            <button
              type="button"
              data-open-update-modal="true"
              class="inline-flex cursor-pointer items-center gap-1.5 hover:text-ink transition-colors whitespace-nowrap"
            >
              <span>Updates</span>
              <span
                data-update-dot="true"
                class="hidden h-2 w-2 rounded-full bg-brand"
                aria-hidden="true"
              ></span>
            </button>
            <a
              href={`${webroot}/#downloads`}
              class="hover:text-ink transition-colors whitespace-nowrap"
            >
              Downloads
            </a>
            <a
              href="https://github.com/stalker-one/ConvertX-main/releases"
              target="_blank"
              rel="noopener noreferrer"
              class="hover:text-ink transition-colors whitespace-nowrap"
            >
              Releases
            </a>
            <a
              href="https://github.com/stalker-one/ConvertX-main"
              target="_blank"
              rel="noopener noreferrer"
              class="hover:text-ink transition-colors whitespace-nowrap"
            >
              GitHub
            </a>
            <button
              type="button"
              data-theme-toggle="true"
              class="cursor-pointer hover:text-ink transition-colors whitespace-nowrap"
              aria-label="Toggle light or dark theme"
            >
              Toggle Theme
            </button>
            <button
              type="button"
              data-pwa-install="true"
              class="hidden cursor-pointer font-medium text-brand hover:text-brand-hover transition-colors whitespace-nowrap"
            >
              Install App
            </button>
          </div>
        </div>
      </footer>

      {/* Offline Connectivity Banner */}
      <div
        id="offline-banner"
        role="status"
        aria-live="polite"
        class="fixed bottom-4 left-4 z-50 hidden items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 shadow-sm dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
      >
        <span>Offline mode — file conversion resumes once reconnected.</span>
      </div>

      {/* iOS Safari Install Guide Modal */}
      <div
        id="ios-install-modal"
        class="fixed inset-0 z-50 hidden items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ios-install-title"
      >
        <div class="panel max-w-sm space-y-4 shadow-lg">
          <div class="flex items-start justify-between gap-4">
            <h2 id="ios-install-title" class="text-lg font-bold text-ink">
              Install ConvertX on iOS
            </h2>
            <button
              type="button"
              id="ios-install-close"
              class="cursor-pointer rounded-md p-1 text-ink-muted hover:bg-muted hover:text-ink"
              aria-label="Close dialog"
            >
              <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <ol class="space-y-2 text-sm text-ink-secondary">
            <li>
              1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
            </li>
            <li>
              2. Scroll down and select <strong>Add to Home Screen</strong>.
            </li>
            <li>
              3. Tap <strong>Add</strong> to launch ConvertX like a native app.
            </li>
          </ol>
          <button type="button" id="ios-install-done" class="btn-primary w-full">
            Got it
          </button>
        </div>
      </div>

      {/* Generic Confirm Modal (avoids window.confirm / window.alert) */}
      <div
        id="app-confirm-modal"
        class="fixed inset-0 z-50 hidden items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
      >
        <div class="panel max-w-sm space-y-4 shadow-lg">
          <h2 id="app-confirm-title" class="text-lg font-bold text-ink">
            Confirm action
          </h2>
          <p id="app-confirm-message" class="text-sm text-ink-secondary"></p>
          <div class="flex items-center justify-end gap-3 pt-1">
            <button type="button" id="app-confirm-cancel" class="btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              id="app-confirm-ok"
              class="inline-flex cursor-pointer items-center justify-center rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
            >
              Delete
            </button>
          </div>
        </div>
      </div>

      {/* App Info & Update Modal (bottom sheet on mobile, centered dialog on desktop) */}
      <div
        id="app-update-modal"
        class="fixed inset-0 z-50 hidden items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-update-title"
      >
        <div class="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-line bg-canvas shadow-xl sm:rounded-2xl">
          {/* Mobile sheet drag handle */}
          <div class="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
            <span class="h-1 w-10 rounded-full bg-line"></span>
          </div>

          {/* Modal Header */}
          <div class="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
            <div class="flex items-center gap-3">
              <span class="cx-grad grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white shadow-md shadow-violet-600/30">
                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
                </svg>
              </span>
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <h2 id="app-update-title" class="font-display text-lg font-bold text-ink">
                    ConvertX
                  </h2>
                  <span
                    id="update-current-version"
                    class="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-medium text-ink-secondary"
                    safe
                  >
                    v{version || "1.0.0"}
                  </span>
                </div>
                <p id="update-status-text" class="mt-0.5 text-xs font-medium text-ink-muted">
                  Ready to check for updates
                </p>
              </div>
            </div>
            <button
              type="button"
              id="app-update-close"
              class="cursor-pointer rounded-md p-1.5 text-ink-muted transition-colors hover:bg-muted hover:text-ink"
              aria-label="Close update modal"
            >
              <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Scrollable Body */}
          <div class="space-y-5 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
            {/* Live Service Worker Update Banner */}
            <div
              id="update-sw-banner"
              class="hidden flex-col gap-3 rounded-xl border border-brand/30 bg-brand-soft p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="space-y-0.5">
                <p class="text-sm font-semibold text-ink">New app version ready</p>
                <p class="text-xs text-ink-secondary">
                  Reload to finish applying the latest desktop &amp; mobile update.
                </p>
              </div>
              <button
                type="button"
                id="update-sw-reload"
                class="btn-primary shrink-0 px-4 py-2 text-xs"
              >
                Reload &amp; Update
              </button>
            </div>

            {/* Release Status Summary */}
            <div class="rounded-xl border border-line bg-subtle p-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Latest Release
                  </p>
                  <p id="update-latest-version" class="mt-0.5 font-display text-base font-bold text-ink" safe>
                    v{version || "1.0.0"} (Stable)
                  </p>
                </div>
                <span
                  id="update-status-badge"
                  class="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                >
                  Up to date
                </span>
              </div>
              <p id="update-release-meta" class="mt-2 text-xs text-ink-muted">
                Channel: Stable · GitHub Releases synced
              </p>
              <div id="update-assets-list" class="mt-3 hidden flex-wrap gap-2"></div>
            </div>

            {/* What's New / Highlights */}
            <div class="space-y-2.5">
              <h3 id="update-notes-heading" class="text-sm font-semibold text-ink">
                What&apos;s in v{version || "1.0.0"}
              </h3>
              <ul id="update-highlights-list" class="space-y-1.5 text-sm text-ink-secondary">
                <li class="flex items-start gap-2">
                  <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true"></span>
                  <span>1,800+ searchable conversion tools across 9 categories</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true"></span>
                  <span>Zero-API-key built-in PDF, document, and data converter</span>
                </li>
                <li class="flex items-start gap-2">
                  <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true"></span>
                  <span>Installable Desktop &amp; Mobile PWA with offline support</span>
                </li>
              </ul>
              <p id="update-release-notes" class="hidden whitespace-pre-line text-xs leading-relaxed text-ink-secondary"></p>
            </div>

            {/* Application Details Grid */}
            <div class="space-y-2.5">
              <h3 class="text-sm font-semibold text-ink">Application Details</h3>
              <div class="grid grid-cols-2 gap-2.5">
                <div class="rounded-lg border border-line bg-subtle p-3">
                  <p class="text-[11px] font-medium uppercase tracking-wide text-ink-muted">Tools</p>
                  <p id="update-detail-tools" class="mt-0.5 text-sm font-semibold text-ink">
                    1,800+ tools
                  </p>
                </div>
                <div class="rounded-lg border border-line bg-subtle p-3">
                  <p class="text-[11px] font-medium uppercase tracking-wide text-ink-muted">Platforms</p>
                  <p id="update-detail-platforms" class="mt-0.5 text-sm font-semibold text-ink">
                    Web, Windows, Android, iOS
                  </p>
                </div>
                <div class="rounded-lg border border-line bg-subtle p-3">
                  <p class="text-[11px] font-medium uppercase tracking-wide text-ink-muted">Runtime</p>
                  <p id="update-detail-runtime" class="mt-0.5 text-sm font-semibold text-ink">
                    Node.js 22 + Fastify
                  </p>
                </div>
                <div class="rounded-lg border border-line bg-subtle p-3">
                  <p class="text-[11px] font-medium uppercase tracking-wide text-ink-muted">License</p>
                  <p id="update-detail-license" class="mt-0.5 text-sm font-semibold text-ink">
                    AGPL-3.0
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Modal Footer Actions */}
          <div class="flex flex-col gap-2 border-t border-line bg-subtle px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <button
              type="button"
              id="update-check-btn"
              class="btn-secondary w-full justify-center py-2 text-xs sm:w-auto sm:text-sm"
            >
              Check for Updates
            </button>
            <div class="flex items-center gap-2">
              <button
                type="button"
                data-pwa-install="true"
                class="hidden btn-secondary flex-1 justify-center py-2 text-xs sm:flex-initial sm:text-sm"
              >
                Install App
              </button>
              <a
                id="update-releases-link"
                href="https://github.com/stalker-one/ConvertX-main/releases"
                target="_blank"
                rel="noopener noreferrer"
                class="btn-primary flex-1 justify-center py-2 text-xs sm:flex-initial sm:text-sm"
              >
                GitHub Releases
              </a>
            </div>
          </div>
        </div>
      </div>

      <script src={`${webroot}/pwa.js`} defer />
    </body>
  </html>
);
