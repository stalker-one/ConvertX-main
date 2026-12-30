const { app, BrowserWindow, Menu, ipcMain, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const DEFAULT_APP_URL =
  "https://ais-pre-gjmhee2oenecbqmoh45r3h-252091851421.asia-southeast1.run.app";
const DEFAULT_RELEASES_URL = "https://github.com/stalker-one/ConvertX-main/releases";
const SESSION_PARTITION = "persist:convertx";
const OFFLINE_PATH = path.join(__dirname, "offline.html");
const OFFLINE_URL_PREFIX = pathToFileURL(OFFLINE_PATH).href;

function normalizeServerUrl(candidate) {
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const isLocalHttp =
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    if (parsed.protocol !== "https:" && !isLocalHttp) {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    parsed.hash = "";
    parsed.search = "";
    return parsed.href.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function isSafeExternalUrl(candidate) {
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function loadBundledConfig() {
  try {
    const raw = fs.readFileSync(path.join(__dirname, "app-config.json"), "utf8");
    const parsed = JSON.parse(raw);
    return {
      appUrl: normalizeServerUrl(parsed.appUrl) || DEFAULT_APP_URL,
      releasesUrl: isSafeExternalUrl(parsed.releasesUrl)
        ? parsed.releasesUrl
        : DEFAULT_RELEASES_URL,
    };
  } catch {
    return { appUrl: DEFAULT_APP_URL, releasesUrl: DEFAULT_RELEASES_URL };
  }
}

function getUserSettingsPath() {
  return path.join(app.getPath("userData"), "settings.json");
}

function loadSavedServerUrl() {
  try {
    const raw = fs.readFileSync(getUserSettingsPath(), "utf8");
    const parsed = JSON.parse(raw);
    return normalizeServerUrl(parsed.serverUrl);
  } catch {
    return null;
  }
}

function saveServerUrl(url) {
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(
      getUserSettingsPath(),
      JSON.stringify({ serverUrl: url }, null, 2),
      "utf8",
    );
  } catch {
    // Non-fatal: keep using the URL in memory for this session.
  }
}

function clearSavedServerUrl() {
  try {
    const file = getUserSettingsPath();
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch {
    // Ignore cleanup errors.
  }
}

const bundledConfig = loadBundledConfig();
let activeAppUrl = bundledConfig.appUrl;
let activeOrigin = new URL(activeAppUrl).origin;
let mainWindow = null;
let showingOffline = false;
let fallbackPending = false;

function setActiveServerUrl(nextUrl) {
  const normalized = normalizeServerUrl(nextUrl);
  if (!normalized) return false;
  activeAppUrl = normalized;
  activeOrigin = new URL(activeAppUrl).origin;
  return true;
}

function showOfflineScreen({ code = "", reason = "" } = {}) {
  if (!mainWindow || mainWindow.isDestroyed() || fallbackPending) return;
  fallbackPending = true;
  showingOffline = true;
  mainWindow
    .loadFile(OFFLINE_PATH, {
      query: {
        url: activeAppUrl,
        defaultUrl: bundledConfig.appUrl,
        code: String(code || ""),
        reason: String(reason || ""),
        releases: bundledConfig.releasesUrl,
      },
    })
    .finally(() => {
      fallbackPending = false;
    });
}

function loadServerPath(pathname = "/") {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  showingOffline = false;
  const target = `${activeAppUrl}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
  mainWindow.loadURL(target).catch(() => {
    showOfflineScreen({
      code: "OFFLINE",
      reason: "Could not connect to the ConvertX server.",
    });
  });
}

function isOfflineSender(event) {
  const senderUrl = event?.senderFrame?.url || event?.sender?.getURL?.() || "";
  return senderUrl.startsWith(OFFLINE_URL_PREFIX);
}

function buildMenu() {
  const template = [
    {
      label: "ConvertX",
      submenu: [
        {
          label: "Home",
          click: () => loadServerPath("/"),
        },
        {
          label: "Sign In",
          click: () => loadServerPath("/login"),
        },
        {
          label: "History",
          click: () => loadServerPath("/history"),
        },
        {
          label: "Reload",
          accelerator: "CmdOrCtrl+R",
          click: () => {
            if (!mainWindow) return;
            if (showingOffline) {
              loadServerPath("/");
            } else {
              mainWindow.reload();
            }
          },
        },
        { type: "separator" },
        {
          label: "Server Settings",
          click: () =>
            showOfflineScreen({
              code: "SERVER",
              reason: "Update or verify the live ConvertX server URL.",
            }),
        },
        {
          label: "Open in Browser",
          click: () => {
            if (isSafeExternalUrl(activeAppUrl)) shell.openExternal(activeAppUrl);
          },
        },
        {
          label: "Check Releases",
          click: () => {
            if (isSafeExternalUrl(bundledConfig.releasesUrl)) {
              shell.openExternal(bundledConfig.releasesUrl);
            }
          },
        },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function registerIpcHandlers() {
  ipcMain.handle("convertx:retry", (event) => {
    if (!isOfflineSender(event)) return { ok: false };
    loadServerPath("/");
    return { ok: true };
  });

  ipcMain.handle("convertx:open-login", (event) => {
    if (!isOfflineSender(event)) return { ok: false };
    loadServerPath("/login");
    return { ok: true };
  });

  ipcMain.handle("convertx:set-server-url", (event, rawUrl) => {
    if (!isOfflineSender(event)) return { ok: false, error: "Unauthorized caller." };
    const normalized = normalizeServerUrl(rawUrl);
    if (!normalized) {
      return {
        ok: false,
        error: "Enter a valid https:// server URL (or http://localhost for local testing).",
      };
    }
    setActiveServerUrl(normalized);
    saveServerUrl(normalized);
    loadServerPath("/");
    return { ok: true, serverUrl: activeAppUrl };
  });

  ipcMain.handle("convertx:reset-server-url", (event) => {
    if (!isOfflineSender(event)) return { ok: false };
    clearSavedServerUrl();
    setActiveServerUrl(bundledConfig.appUrl);
    loadServerPath("/");
    return { ok: true, serverUrl: activeAppUrl };
  });

  ipcMain.handle("convertx:open-releases", (event) => {
    if (!isOfflineSender(event)) return { ok: false };
    if (isSafeExternalUrl(bundledConfig.releasesUrl)) {
      shell.openExternal(bundledConfig.releasesUrl);
    }
    return { ok: true };
  });
}

function setupSessionResponseMonitor(appSession) {
  appSession.webRequest.onCompleted({ urls: ["https://*/*", "http://*/*"] }, (details) => {
    if (details.resourceType !== "mainFrame") return;
    if (details.webContentsId !== mainWindow?.webContents?.id) return;
    try {
      const responseOrigin = new URL(details.url).origin;
      if (responseOrigin !== activeOrigin) return;
    } catch {
      return;
    }
    if (details.statusCode >= 400) {
      const reason =
        details.statusCode === 404
          ? "The hosted ConvertX server returned HTTP 404 (not currently live). Republish the app or enter a working server URL below."
          : `The ConvertX server returned HTTP ${details.statusCode}. Try again in a moment or switch server URLs.`;
      showOfflineScreen({ code: `HTTP ${details.statusCode}`, reason });
    }
  });
}

function createWindow() {
  const appSession = session.fromPartition(SESSION_PARTITION);

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 380,
    minHeight: 600,
    title: "ConvertX — File Converter",
    backgroundColor: "#060714",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      partition: SESSION_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  setupSessionResponseMonitor(appSession);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(activeOrigin)) {
      return { action: "allow" };
    }
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith(OFFLINE_URL_PREFIX) || url.startsWith(activeOrigin)) {
      return;
    }
    event.preventDefault();
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
  });

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedUrl, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (validatedUrl && validatedUrl.startsWith(OFFLINE_URL_PREFIX)) return;
    showOfflineScreen({
      code: `ERR ${errorCode}`,
      reason: errorDescription
        ? `Could not load ConvertX (${errorDescription}).`
        : "Could not reach the ConvertX server. Check your internet connection and try again.",
    });
  });

  loadServerPath("/");

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    const savedUrl = loadSavedServerUrl();
    if (savedUrl) {
      setActiveServerUrl(savedUrl);
    }
    registerIpcHandlers();
    buildMenu();
    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
