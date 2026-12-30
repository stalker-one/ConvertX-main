export const Header = ({
  loggedIn,
  isRegisteredUser,
  accountRegistration,
  allowUnauthenticated,
  hideHistory,
  webroot = "",
  branding = "ConvertX",
}: {
  loggedIn?: boolean;
  isRegisteredUser?: boolean;
  accountRegistration?: boolean;
  allowUnauthenticated?: boolean;
  hideHistory?: boolean;
  webroot?: string;
  branding?: string;
}) => {
  const brandLabel = branding.length < 26 ? branding : branding.slice(0, 26);

  return (
    <header class="sticky top-0 z-40 w-full border-b border-line bg-canvas/85 backdrop-blur-xl">
      <div class="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
        {/* Zone 1: Single-line gradient brand mark */}
        <a
          href={`${webroot}/`}
          class="flex shrink-0 items-center gap-2.5 whitespace-nowrap font-display text-lg font-bold tracking-tight text-ink"
        >
          <span class="cx-grad grid h-8 w-8 shrink-0 place-items-center rounded-[10px] text-white shadow-md shadow-violet-600/30">
            <svg
              class="h-4.5 w-4.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2.5"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
              />
            </svg>
          </span>
          {brandLabel === "ConvertX" ? (
            <span>
              Convert<span class="cx-grad-text">X</span>
            </span>
          ) : (
            <span safe>{brandLabel}</span>
          )}
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary"
          class="hidden items-center gap-6 text-sm font-medium text-ink-secondary md:flex"
        >
          <a
            href={`${webroot}/?category=image#tools`}
            class="shrink-0 whitespace-nowrap transition-colors hover:text-cyan-accent"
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
          {loggedIn && (isRegisteredUser ?? !allowUnauthenticated) && (
            <a
              href={`${webroot}/account`}
              class="shrink-0 whitespace-nowrap transition-colors hover:text-ink"
            >
              Account
            </a>
          )}
          {(!loggedIn || isRegisteredUser === false) && (
            <a
              href={`${webroot}/login`}
              class="shrink-0 whitespace-nowrap transition-colors hover:text-ink"
            >
              Sign in
            </a>
          )}
          {!loggedIn && isRegisteredUser !== false && accountRegistration && (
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
          {loggedIn && (isRegisteredUser ?? !allowUnauthenticated) && (
            <>
              <a href={`${webroot}/account`} class="rounded-lg px-3 py-2.5 hover:bg-muted hover:text-ink">
                Account
              </a>
              <a href={`${webroot}/logoff`} class="rounded-lg px-3 py-2.5 hover:bg-muted hover:text-ink">
                Sign out
              </a>
            </>
          )}
          {(!loggedIn || isRegisteredUser === false) && (
            <>
              <a href={`${webroot}/login`} class="rounded-lg px-3 py-2.5 hover:bg-muted hover:text-ink">
                Sign in
              </a>
              {accountRegistration && (
                <a href={`${webroot}/register`} class="rounded-lg px-3 py-2.5 hover:bg-muted hover:text-ink">
                  Create account
                </a>
              )}
            </>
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
