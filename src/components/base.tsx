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
      <meta name="theme-color" content="#2563eb" />
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="default" />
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
        href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
        rel="stylesheet"
      />
      <link rel="stylesheet" href={`${webroot}/generated.css`} />
      <link rel="icon" type="image/svg+xml" href={`${webroot}/icon.svg`} />
      <link rel="icon" type="image/png" sizes="32x32" href={`${webroot}/favicon-32x32.png`} />
      <link rel="icon" type="image/png" sizes="16x16" href={`${webroot}/favicon-16x16.png`} />
      <link rel="apple-touch-icon" sizes="180x180" href={`${webroot}/apple-touch-icon.png`} />
      <link rel="manifest" href={`${webroot}/site.webmanifest`} />
      <script>
        {`(function(){try{var t=localStorage.getItem('cx-theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme:dark)').matches)){document.documentElement.classList.add('dark');}}catch(e){}})();`}
      </script>
    </head>
    <body class="flex min-h-screen w-full flex-col bg-canvas text-ink">
      {children}
      <footer class="mt-auto w-full border-t border-line bg-subtle">
        <div class="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-ink-muted sm:flex-row sm:px-6">
          <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 sm:justify-start">
            <span class="font-display font-bold text-ink">ConvertX</span>
            <span aria-hidden="true">·</span>
            <span safe>v{version || "1.0.0"}</span>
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

      <script src={`${webroot}/pwa.js`} defer />
    </body>
  </html>
);
