export const Header = ({
  loggedIn,
  accountRegistration,
  allowUnauthenticated,
  hideHistory,
  webroot = "",
  branding = "ConvertX",
}: {
  loggedIn?: boolean;
  accountRegistration?: boolean;
  allowUnauthenticated?: boolean;
  hideHistory?: boolean;
  webroot?: string;
  branding?: string;
}) => {
  const brandLabel = branding.length < 26 ? branding : branding.slice(0, 26);

  return (
    <header class="sticky top-0 z-40 w-full border-b border-line bg-canvas/95 backdrop-blur-sm">
      <div class="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Single-line brand mark */}
        <a
          href={`${webroot}/`}
          class="flex shrink-0 items-center gap-2.5 whitespace-nowrap font-display text-lg font-extrabold tracking-tight text-ink"
        >
          <svg
            class="h-7 w-7 shrink-0"
            viewBox="0 0 512 512"
            fill="none"
            aria-hidden="true"
          >
            <rect width="512" height="512" rx="112" fill="#2563EB" />
            <path
              d="M160 200H332M332 200L278 146M332 200L278 254"
              stroke="#FFFFFF"
              stroke-width="44"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              d="M352 312H180M180 312L234 258M180 312L234 366"
              stroke="#FFFFFF"
              stroke-width="44"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          <span safe>{brandLabel}</span>
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary"
          class="hidden items-center gap-6 text-sm font-medium text-ink-secondary md:flex"
        >
          <a
            href={`${webroot}/?category=image#tools`}
            class="shrink-0 whitespace-nowrap transition-colors hover:text-ink"
          >
            Images
          </a>
          <a
            href={`${webroot}/?category=video#tools`}
            class="shrink-0 whitespace-nowrap transition-colors hover:text-ink"
          >
            Video &amp; Audio
          </a>
          <a
            href={`${webroot}/converters`}
            class="shrink-0 whitespace-nowrap transition-colors hover:text-ink"
          >
            Converters
          </a>
          <a
            href={`${webroot}/stats`}
            class="shrink-0 whitespace-nowrap transition-colors hover:text-ink"
          >
            Stats
          </a>
          {loggedIn && !hideHistory && (
            <a
              href={`${webroot}/history`}
              class="shrink-0 whitespace-nowrap transition-colors hover:text-ink"
            >
              History
            </a>
          )}
          {loggedIn && !allowUnauthenticated && (
            <a
              href={`${webroot}/account`}
              class="shrink-0 whitespace-nowrap transition-colors hover:text-ink"
            >
              Account
            </a>
          )}
          {!loggedIn && (
            <a
              href={`${webroot}/login`}
              class="shrink-0 whitespace-nowrap transition-colors hover:text-ink"
            >
              Login
            </a>
          )}
          {!loggedIn && accountRegistration && (
            <a
              href={`${webroot}/register`}
              class="shrink-0 whitespace-nowrap transition-colors hover:text-ink"
            >
              Register
            </a>
          )}
        </nav>

        {/* Zone 3: Single primary action + mobile menu button */}
        <div class="flex shrink-0 items-center gap-3">
          <button
            type="button"
            data-pwa-install="true"
            class="hidden btn-primary px-4 py-2 text-xs sm:text-sm"
          >
            Install App
          </button>
          <a
            href={`${webroot}/#workbench`}
            data-pwa-fallback-cta="true"
            class="hidden btn-primary px-4 py-2 text-xs sm:inline-flex sm:text-sm"
          >
            Convert File
          </a>
          <button
            type="button"
            id="mobile-menu-toggle"
            class="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-line text-ink hover:bg-muted md:hidden"
            aria-label="Open navigation menu"
            aria-expanded="false"
            aria-controls="mobile-menu"
          >
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            <span
              data-update-dot="true"
              class="absolute right-2 top-2 hidden h-2 w-2 rounded-full bg-brand"
              aria-hidden="true"
            ></span>
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      <div
        id="mobile-menu"
        class="hidden border-t border-line bg-canvas px-4 py-3 md:hidden"
      >
        <div class="flex flex-col gap-1 text-sm font-medium text-ink-secondary">
          <a href={`${webroot}/?category=image#tools`} class="rounded-lg px-3 py-2.5 hover:bg-muted hover:text-ink">
            Images
          </a>
          <a href={`${webroot}/?category=video#tools`} class="rounded-lg px-3 py-2.5 hover:bg-muted hover:text-ink">
            Video &amp; Audio
          </a>
          <a href={`${webroot}/converters`} class="rounded-lg px-3 py-2.5 hover:bg-muted hover:text-ink">
            All Converters
          </a>
          <a href={`${webroot}/stats`} class="rounded-lg px-3 py-2.5 hover:bg-muted hover:text-ink">
            Stats
          </a>
          {loggedIn && !hideHistory && (
            <a href={`${webroot}/history`} class="rounded-lg px-3 py-2.5 hover:bg-muted hover:text-ink">
              History
            </a>
          )}
          {loggedIn && !allowUnauthenticated && (
            <>
              <a href={`${webroot}/account`} class="rounded-lg px-3 py-2.5 hover:bg-muted hover:text-ink">
                Account
              </a>
              <a href={`${webroot}/logoff`} class="rounded-lg px-3 py-2.5 hover:bg-muted hover:text-ink">
                Logout
              </a>
            </>
          )}
          {!loggedIn && (
            <a href={`${webroot}/login`} class="rounded-lg px-3 py-2.5 hover:bg-muted hover:text-ink">
              Login
            </a>
          )}
          <button
            type="button"
            data-open-update-modal="true"
            class="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left hover:bg-muted hover:text-ink"
          >
            <span>App Info &amp; Updates</span>
            <span
              data-update-dot="true"
              class="hidden h-2 w-2 rounded-full bg-brand"
              aria-hidden="true"
            ></span>
          </button>
          <div class="mt-2 border-t border-line pt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              data-theme-toggle="true"
              class="btn-secondary flex-1 py-2 text-xs"
            >
              Toggle Theme
            </button>
            <button
              type="button"
              data-pwa-install="true"
              class="hidden btn-primary flex-1 py-2 text-xs"
            >
              Install App
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
