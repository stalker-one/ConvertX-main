interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface ReleaseAssetInfo {
  name: string;
  sizeBytes: number;
  downloadUrl: string;
}

interface VersionPayload {
  name: string;
  version: string;
  tag: string;
  channel: string;
  releaseDate: string;
  description: string;
  repository: string;
  releasesUrl: string;
  githubStatus: "ok" | "no_releases" | "unavailable";
  updateAvailable: boolean;
  latestVersion: string;
  latestTag: string;
  latestReleaseName: string;
  latestReleaseUrl: string;
  latestPublishedAt: string | null;
  latestNotes: string;
  assets: ReleaseAssetInfo[];
  checkedAt: string;
  appDetails: {
    toolsTotal: number;
    toolsReady: number;
    platforms: string[];
    runtime: string;
    license: string;
  };
  highlights: string[];
}

const webroot = document.querySelector<HTMLMetaElement>("meta[name='webroot']")?.content ?? "";

// ── State shared between Service Worker & Update Modal ─────────────────────────
let waitingWorker: ServiceWorker | null = null;
let swRegistration: ServiceWorkerRegistration | null = null;
let remoteUpdateAvailable = false;
let hasLoadedVersion = false;
let isCheckingUpdate = false;
let isReloadingForUpdate = false;

const updateDots = Array.from(document.querySelectorAll<HTMLElement>("[data-update-dot]"));
const swBanner = document.getElementById("update-sw-banner");
const swReloadBtn = document.getElementById("update-sw-reload") as HTMLButtonElement | null;

const syncUpdateIndicators = () => {
  const showDot = Boolean(waitingWorker) || remoteUpdateAvailable;
  for (const dot of updateDots) {
    dot.classList.toggle("hidden", !showDot);
  }
  if (swBanner) {
    swBanner.classList.toggle("hidden", !waitingWorker);
    swBanner.classList.toggle("flex", Boolean(waitingWorker));
  }
};

const handleWaitingWorker = (worker: ServiceWorker) => {
  waitingWorker = worker;
  syncUpdateIndicators();
};

// ── Service Worker registration & live update detection ────────────────────────
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (isReloadingForUpdate) {
      window.location.reload();
    }
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${webroot}/sw.js`, { scope: `${webroot}/` })
      .then((reg) => {
        swRegistration = reg;
        if (reg.waiting && navigator.serviceWorker.controller) {
          handleWaitingWorker(reg.waiting);
        }
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              handleWaitingWorker(installing);
            }
          });
        });
      })
      .catch((err) => console.warn("Service worker registration skipped:", err));
  });
}

swReloadBtn?.addEventListener("click", () => {
  if (!waitingWorker) return;
  isReloadingForUpdate = true;
  swReloadBtn.disabled = true;
  swReloadBtn.textContent = "Updating...";
  waitingWorker.postMessage({ type: "SKIP_WAITING" });
});

// ── Theme toggle ───────────────────────────────────────────────────────────────
for (const toggle of Array.from(document.querySelectorAll<HTMLElement>("[data-theme-toggle]"))) {
  toggle.addEventListener("click", () => {
    const isDark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("cx-theme", isDark ? "dark" : "light");
    } catch {
      // ignore storage restrictions
    }
    const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.content = isDark ? "#0b1120" : "#2563eb";
    }
  });
}

// ── Mobile navigation drawer ───────────────────────────────────────────────────
const mobileToggle = document.getElementById("mobile-menu-toggle");
const mobileMenu = document.getElementById("mobile-menu");

const closeMobileMenu = () => {
  if (!mobileMenu || !mobileToggle) return;
  mobileMenu.classList.add("hidden");
  mobileToggle.setAttribute("aria-expanded", "false");
};

if (mobileToggle && mobileMenu) {
  mobileToggle.addEventListener("click", () => {
    const isOpen = !mobileMenu.classList.toggle("hidden");
    mobileToggle.setAttribute("aria-expanded", String(isOpen));
  });

  for (const link of Array.from(mobileMenu.querySelectorAll("a"))) {
    link.addEventListener("click", closeMobileMenu);
  }
}

// ── Offline connectivity banner ────────────────────────────────────────────────
const offlineBanner = document.getElementById("offline-banner");
const updateOnlineState = () => {
  if (!offlineBanner) return;
  if (navigator.onLine) {
    offlineBanner.classList.add("hidden");
    offlineBanner.classList.remove("flex");
  } else {
    offlineBanner.classList.remove("hidden");
    offlineBanner.classList.add("flex");
  }
};
window.addEventListener("online", updateOnlineState);
window.addEventListener("offline", updateOnlineState);
updateOnlineState();

// ── PWA Install prompt & iOS guide ─────────────────────────────────────────────
let deferredPrompt: BeforeInstallPromptEvent | null = null;

const isStandalone =
  window.matchMedia("(display-mode: standalone)").matches ||
  (window.navigator as unknown as { standalone?: boolean }).standalone === true;
const isIOS = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());

const installButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-pwa-install]"),
);
const fallbackCtas = Array.from(
  document.querySelectorAll<HTMLElement>("[data-pwa-fallback-cta]"),
);
const iosModal = document.getElementById("ios-install-modal");
const iosClose = document.getElementById("ios-install-close");
const iosDone = document.getElementById("ios-install-done");

const setInstallVisibility = (visible: boolean) => {
  for (const btn of installButtons) {
    btn.classList.toggle("hidden", !visible);
    if (visible) btn.classList.add("inline-flex");
    else btn.classList.remove("inline-flex");
  }
  for (const cta of fallbackCtas) {
    if (visible) {
      cta.classList.add("hidden");
      cta.classList.remove("sm:inline-flex");
    } else {
      cta.classList.add("sm:inline-flex");
    }
  }
};

const closeIOSModal = () => {
  if (!iosModal) return;
  iosModal.classList.add("hidden");
  iosModal.classList.remove("flex");
};

const openIOSModal = () => {
  if (!iosModal) return;
  iosModal.classList.remove("hidden");
  iosModal.classList.add("flex");
};

iosClose?.addEventListener("click", closeIOSModal);
iosDone?.addEventListener("click", closeIOSModal);
iosModal?.addEventListener("click", (e) => {
  if (e.target === iosModal) closeIOSModal();
});

if (!isStandalone && isIOS) {
  setInstallVisibility(true);
} else {
  setInstallVisibility(false);
}

window.addEventListener("beforeinstallprompt", (e: Event) => {
  e.preventDefault();
  deferredPrompt = e as BeforeInstallPromptEvent;
  if (!isStandalone) {
    setInstallVisibility(true);
  }
});

window.addEventListener("appinstalled", () => {
  deferredPrompt = null;
  setInstallVisibility(false);
});

for (const btn of installButtons) {
  btn.addEventListener("click", async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        deferredPrompt = null;
        setInstallVisibility(false);
      }
      return;
    }
    if (isIOS) {
      openIOSModal();
    }
  });
}

// ── App Info & Update Modal (Desktop & Mobile) ─────────────────────────────────
const updateModal = document.getElementById("app-update-modal");
const updateCloseBtn = document.getElementById("app-update-close");
const updateCheckBtn = document.getElementById("update-check-btn") as HTMLButtonElement | null;
const updateStatusText = document.getElementById("update-status-text");
const updateStatusBadge = document.getElementById("update-status-badge");
const updateCurrentVersion = document.getElementById("update-current-version");
const updateLatestVersion = document.getElementById("update-latest-version");
const updateReleaseMeta = document.getElementById("update-release-meta");
const updateAssetsList = document.getElementById("update-assets-list");
const updateNotesHeading = document.getElementById("update-notes-heading");
const updateHighlightsList = document.getElementById("update-highlights-list");
const updateReleaseNotes = document.getElementById("update-release-notes");
const updateDetailTools = document.getElementById("update-detail-tools");
const updateDetailPlatforms = document.getElementById("update-detail-platforms");
const updateDetailRuntime = document.getElementById("update-detail-runtime");
const updateDetailLicense = document.getElementById("update-detail-license");
const updateReleasesLink = document.getElementById("update-releases-link") as HTMLAnchorElement | null;

const formatBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDate = (iso: string | null): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

const isSafeHttpsUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const applyBadgeState = (state: "checking" | "uptodate" | "available" | "offline") => {
  if (!updateStatusBadge) return;
  updateStatusBadge.className = "rounded-md border px-2.5 py-1 text-xs font-semibold";
  if (state === "available") {
    updateStatusBadge.classList.add(
      "border-blue-200",
      "bg-blue-50",
      "text-blue-700",
      "dark:border-blue-800",
      "dark:bg-blue-950/70",
      "dark:text-blue-300",
    );
    updateStatusBadge.textContent = "Update available";
    return;
  }
  if (state === "checking") {
    updateStatusBadge.classList.add(
      "border-line",
      "bg-muted",
      "text-ink-secondary",
    );
    updateStatusBadge.textContent = "Checking...";
    return;
  }
  if (state === "offline") {
    updateStatusBadge.classList.add(
      "border-amber-200",
      "bg-amber-50",
      "text-amber-800",
      "dark:border-amber-800",
      "dark:bg-amber-950/60",
      "dark:text-amber-200",
    );
    updateStatusBadge.textContent = "Local info";
    return;
  }
  updateStatusBadge.classList.add(
    "border-emerald-200",
    "bg-emerald-50",
    "text-emerald-700",
    "dark:border-emerald-800",
    "dark:bg-emerald-950/60",
    "dark:text-emerald-300",
  );
  updateStatusBadge.textContent = "Up to date";
};

const renderVersionData = (data: VersionPayload) => {
  remoteUpdateAvailable = Boolean(data.updateAvailable);
  hasLoadedVersion = true;
  syncUpdateIndicators();

  if (updateCurrentVersion) updateCurrentVersion.textContent = data.tag;
  if (updateDetailTools) {
    updateDetailTools.textContent = `${data.appDetails.toolsTotal.toLocaleString()}+ (${data.appDetails.toolsReady.toLocaleString()} ready)`;
  }
  if (updateDetailPlatforms) {
    updateDetailPlatforms.textContent = data.appDetails.platforms.join(", ");
  }
  if (updateDetailRuntime) updateDetailRuntime.textContent = data.appDetails.runtime;
  if (updateDetailLicense) updateDetailLicense.textContent = data.appDetails.license;

  if (updateReleasesLink && isSafeHttpsUrl(data.latestReleaseUrl || data.releasesUrl)) {
    updateReleasesLink.href = data.updateAvailable ? data.latestReleaseUrl : data.releasesUrl;
    updateReleasesLink.textContent = data.updateAvailable ? `Get ${data.latestTag}` : "GitHub Releases";
  }

  if (updateLatestVersion) {
    const channelLabel = data.channel.charAt(0).toUpperCase() + data.channel.slice(1);
    updateLatestVersion.textContent = `${data.latestTag} (${channelLabel})`;
  }

  const publishedDate = formatDate(data.latestPublishedAt || data.releaseDate);
  const checkedTime = new Date(data.checkedAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (data.updateAvailable) {
    applyBadgeState("available");
    if (updateStatusText) updateStatusText.textContent = `New release ${data.latestTag} available`;
    if (updateReleaseMeta) {
      updateReleaseMeta.textContent = `Released ${publishedDate} · Checked at ${checkedTime}`;
    }
  } else if (data.githubStatus === "unavailable") {
    applyBadgeState("offline");
    if (updateStatusText) updateStatusText.textContent = "Running locally — offline or GitHub unreachable";
    if (updateReleaseMeta) {
      updateReleaseMeta.textContent = `Build date: ${formatDate(data.releaseDate)} · Last check ${checkedTime}`;
    }
  } else if (data.githubStatus === "no_releases") {
    applyBadgeState("uptodate");
    if (updateStatusText) updateStatusText.textContent = `You're on ${data.tag} (release workflow ready)`;
    if (updateReleaseMeta) {
      updateReleaseMeta.textContent = `No published GitHub tag newer than ${data.tag} · Checked at ${checkedTime}`;
    }
  } else {
    applyBadgeState("uptodate");
    if (updateStatusText) updateStatusText.textContent = `ConvertX ${data.tag} is up to date`;
    if (updateReleaseMeta) {
      updateReleaseMeta.textContent = `Released ${publishedDate} · Checked at ${checkedTime}`;
    }
  }

  // Render release highlights or fetched release notes
  if (data.updateAvailable && data.latestNotes && updateReleaseNotes && updateHighlightsList && updateNotesHeading) {
    updateNotesHeading.textContent = `What's new in ${data.latestTag}`;
    updateHighlightsList.classList.add("hidden");
    updateReleaseNotes.textContent = data.latestNotes;
    updateReleaseNotes.classList.remove("hidden");
  } else if (updateHighlightsList && updateReleaseNotes && updateNotesHeading) {
    updateNotesHeading.textContent = `What's in ${data.tag}`;
    updateReleaseNotes.classList.add("hidden");
    updateHighlightsList.classList.remove("hidden");
    updateHighlightsList.replaceChildren();
    for (const item of data.highlights) {
      const li = document.createElement("li");
      li.className = "flex items-start gap-2";
      const bullet = document.createElement("span");
      bullet.className = "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand";
      bullet.setAttribute("aria-hidden", "true");
      const text = document.createElement("span");
      text.textContent = item;
      li.append(bullet, text);
      updateHighlightsList.appendChild(li);
    }
  }

  // Render downloadable GitHub Release assets with clear platform labels
  if (updateAssetsList) {
    updateAssetsList.replaceChildren();
    const formatAssetLabel = (name: string): { label: string; priority: number } => {
      const lower = name.toLowerCase();
      if (lower.includes("windows-setup") && lower.endsWith(".exe")) return { label: "Windows Setup (.exe)", priority: 1 };
      if (lower.includes("windows-portable") && lower.endsWith(".exe")) return { label: "Windows Portable (.exe)", priority: 2 };
      if (lower.endsWith(".apk")) return { label: "Android (.apk)", priority: 3 };
      if (lower.endsWith(".mobileconfig")) return { label: "iOS Profile", priority: 4 };
      if (lower.endsWith(".appimage")) return { label: "Linux (.AppImage)", priority: 5 };
      if (lower.endsWith(".deb")) return { label: "Linux (.deb)", priority: 6 };
      if (lower.endsWith(".zip")) return { label: "Bundle (.zip)", priority: 7 };
      if (lower.endsWith(".tar.gz")) return { label: "Bundle (.tar.gz)", priority: 8 };
      return { label: name, priority: 9 };
    };
    const validAssets = (data.assets ?? [])
      .filter((a) => isSafeHttpsUrl(a.downloadUrl))
      .map((a) => ({ asset: a, meta: formatAssetLabel(a.name) }))
      .filter((entry) => entry.meta.priority < 9)
      .sort((a, b) => a.meta.priority - b.meta.priority);
    if (validAssets.length > 0) {
      updateAssetsList.classList.remove("hidden");
      updateAssetsList.classList.add("flex");
      for (const { asset, meta } of validAssets.slice(0, 8)) {
        const link = document.createElement("a");
        link.href = asset.downloadUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.className =
          "inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-brand hover:text-brand";
        const sizeLabel = formatBytes(asset.sizeBytes);
        link.textContent = sizeLabel ? `${meta.label} · ${sizeLabel}` : meta.label;
        updateAssetsList.appendChild(link);
      }
    } else {
      updateAssetsList.classList.add("hidden");
      updateAssetsList.classList.remove("flex");
    }
  }
};

const checkForUpdates = async (force = false) => {
  if (isCheckingUpdate) return;
  isCheckingUpdate = true;
  if (force) {
    applyBadgeState("checking");
    if (updateStatusText) updateStatusText.textContent = "Checking GitHub Releases & app cache...";
  }
  if (updateCheckBtn) {
    updateCheckBtn.disabled = true;
    updateCheckBtn.textContent = "Checking...";
  }

  try {
    if (swRegistration) {
      swRegistration.update().catch(() => {});
    }
    const res = await fetch(`${webroot}/api/version${force ? "?force=1" : ""}`, {
      cache: "no-store",
    });
    if (!res.ok) throw new Error("Version API unavailable");
    const data = (await res.json()) as VersionPayload;
    renderVersionData(data);
  } catch {
    applyBadgeState("offline");
    if (updateStatusText) {
      updateStatusText.textContent = "Unable to check updates right now";
    }
  } finally {
    isCheckingUpdate = false;
    if (updateCheckBtn) {
      updateCheckBtn.disabled = false;
      updateCheckBtn.textContent = "Check for Updates";
    }
  }
};

const openUpdateModal = () => {
  if (!updateModal) return;
  closeMobileMenu();
  updateModal.classList.remove("hidden");
  updateModal.classList.add("flex");
  document.body.classList.add("overflow-hidden");
  syncUpdateIndicators();
  if (!hasLoadedVersion) {
    void checkForUpdates(false);
  }
};

const closeUpdateModal = () => {
  if (!updateModal) return;
  updateModal.classList.add("hidden");
  updateModal.classList.remove("flex");
  document.body.classList.remove("overflow-hidden");
};

for (const trigger of Array.from(document.querySelectorAll<HTMLElement>("[data-open-update-modal]"))) {
  trigger.addEventListener("click", openUpdateModal);
}

updateCloseBtn?.addEventListener("click", closeUpdateModal);
updateCheckBtn?.addEventListener("click", () => {
  void checkForUpdates(true);
});
updateModal?.addEventListener("click", (e) => {
  if (e.target === updateModal) closeUpdateModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (updateModal && !updateModal.classList.contains("hidden")) {
      closeUpdateModal();
    } else if (iosModal && !iosModal.classList.contains("hidden")) {
      closeIOSModal();
    }
  }
});

// Quiet background check on page load so desktop/mobile indicator dot lights up if a release is waiting.
if (navigator.onLine) {
  window.setTimeout(() => {
    void fetch(`${webroot}/api/version`, { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<VersionPayload>) : null))
      .then((data) => {
        if (data) renderVersionData(data);
      })
      .catch(() => {});
  }, 1500);
}
