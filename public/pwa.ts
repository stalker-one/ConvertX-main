interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const webroot = document.querySelector<HTMLMetaElement>("meta[name='webroot']")?.content ?? "";

// ── Service Worker registration ────────────────────────────────────────────────
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${webroot}/sw.js`, { scope: `${webroot}/` })
      .catch((err) => console.warn("Service worker registration skipped:", err));
  });
}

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

if (mobileToggle && mobileMenu) {
  mobileToggle.addEventListener("click", () => {
    const isOpen = !mobileMenu.classList.toggle("hidden");
    mobileToggle.setAttribute("aria-expanded", String(isOpen));
  });

  for (const link of Array.from(mobileMenu.querySelectorAll("a"))) {
    link.addEventListener("click", () => {
      mobileMenu.classList.add("hidden");
      mobileToggle.setAttribute("aria-expanded", "false");
    });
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
