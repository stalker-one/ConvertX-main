const { app, BrowserWindow, Menu, dialog, ipcMain, session, shell } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { convertBuffer, detectEngines } = require("./local-converter");

const DEFAULT_RELEASES_URL = "https://github.com/stalker-one/ConvertX-main/releases";
const SESSION_PARTITION = "persist:convertx";
const LOCAL_APP_PATH = path.join(__dirname, "www", "index.html");
const LOCAL_APP_URL_PREFIX = pathToFileURL(LOCAL_APP_PATH).href;
const OFFLINE_PATH = path.join(__dirname, "offline.html");
const OFFLINE_URL_PREFIX = pathToFileURL(OFFLINE_PATH).href;
const MAX_SAVE_BYTES = 200 * 1024 * 1024;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

function sanitizeFileName(raw) {
  const base = path.basename(String(raw || "converted-file"));
  const cleaned = base
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 140);
  return cleaned || "converted-file";
}

function loadBundledConfig() {
  try {
    const raw = fs.readFileSync(path.join(__dirname, "app-config.json"), "utf8");
    const parsed = JSON.parse(raw);
    return {
      releasesUrl: isSafeExternalUrl(parsed.releasesUrl)
        ? parsed.releasesUrl
        : DEFAULT_RELEASES_URL,
    };
  } catch {
    return { releasesUrl: DEFAULT_RELEASES_URL };
  }
}

// Local account storage (scrypt + random per-user salt + timingSafeEqual)
function getAccountsPath() {
  return path.join(app.getPath("userData"), "accounts.json");
}

function getSessionPath() {
  return path.join(app.getPath("userData"), "session.json");
}

function readJsonFile(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), { encoding: "utf8", mode: 0o600 });
}

function hashPassword(password, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(password), Buffer.from(salt, "hex"), 64);
  return { salt, hash: derived.toString("hex") };
}

function verifyPassword(password, saltHex, expectedHex) {
  try {
    const derived = crypto.scryptSync(String(password), Buffer.from(saltHex, "hex"), 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function getCurrentUser() {
  const sessionData = readJsonFile(getSessionPath(), null);
  const email = typeof sessionData?.email === "string" ? sessionData.email.trim().toLowerCase() : "";
  if (!email) return null;
  const accounts = readJsonFile(getAccountsPath(), {});
  return accounts && accounts[email] ? { email } : null;
}

function setCurrentUser(email) {
  if (!email) {
    try {
      const p = getSessionPath();
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // Ignore cleanup errors.
    }
    return;
  }
  writeJsonFile(getSessionPath(), { email });
}

const bundledConfig = loadBundledConfig();
let mainWindow = null;
let mode = "local"; // "local" | "remote" | "offline"
let activeRemoteUrl = null;
let activeRemoteOrigin = null;
let fallbackPending = false;

function isBundledAppSender(event) {
  const senderUrl = event?.senderFrame?.url || event?.sender?.getURL?.() || "";
  return senderUrl.startsWith(LOCAL_APP_URL_PREFIX);
}

function isOfflineSender(event) {
  const senderUrl = event?.senderFrame?.url || event?.sender?.getURL?.() || "";
  return senderUrl.startsWith(OFFLINE_URL_PREFIX);
}

function isTrustedLocalSender(event) {
  return isBundledAppSender(event) || isOfflineSender(event);
}

function openLocalApp() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mode = "local";
  activeRemoteUrl = null;
  activeRemoteOrigin = null;
  buildMenu();
  mainWindow.loadFile(LOCAL_APP_PATH).catch(() => {
    // Nothing else to fall back to for local bundled file.
  });
}

function showRemoteErrorScreen({ code = "", reason = "" } = {}) {
  if (!mainWindow || mainWindow.isDestroyed() || fallbackPending) return;
  fallbackPending = true;
  mode = "offline";
  buildMenu();
  mainWindow
    .loadFile(OFFLINE_PATH, {
      query: {
        url: activeRemoteUrl || "",
        code: String(code || ""),
        reason: String(reason || ""),
        releases: bundledConfig.releasesUrl,
      },
    })
    .finally(() => {
      fallbackPending = false;
    });
}

function openRemoteServer(rawUrl, pathname = "/") {
  const normalized = normalizeServerUrl(rawUrl);
  if (!normalized) {
    return {
      ok: false,
      error: "Enter a valid https:// server URL (or http://localhost for local testing).",
    };
  }
  if (!mainWindow || mainWindow.isDestroyed()) {
    return { ok: false, error: "Window is not ready." };
  }
  activeRemoteUrl = normalized;
  activeRemoteOrigin = new URL(normalized).origin;
  mode = "remote";
  buildMenu();
  const suffix = pathname && pathname.startsWith("/") ? pathname : "/";
  mainWindow.loadURL(`${activeRemoteUrl}${suffix}`).catch(() => {
    showRemoteErrorScreen({
      code: "OFFLINE",
      reason: "Could not reach that optional remote server. You can return to the offline app anytime.",
    });
  });
  return { ok: true, serverUrl: activeRemoteUrl };
}

function buildMenu() {
  const template = [
    {
      label: "ConvertX",
      submenu: [
        {
          label: mode === "local" ? "Offline App (Active)" : "Back to Offline App",
          click: () => openLocalApp(),
        },
        {
          label: "Reload",
          accelerator: "CmdOrCtrl+R",
          click: () => {
            if (!mainWindow) return;
            if (mode === "remote" && activeRemoteUrl) {
              mainWindow.reload();
            } else {
              openLocalApp();
            }
          },
        },
        { type: "separator" },
        ...(activeRemoteUrl
          ? [
              {
                label: "Open Remote URL in Browser",
                click: () => {
                  if (isSafeExternalUrl(activeRemoteUrl)) shell.openExternal(activeRemoteUrl);
                },
              },
            ]
          : []),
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
  ipcMain.handle("convertx:get-info", (event) => {
    if (!isBundledAppSender(event)) return null;
    const engines = detectEngines();
    return {
      platform: "desktop",
      version: app.getVersion(),
      engines: {
        ffmpeg: engines.ffmpeg,
        imagemagick: engines.imagemagick,
      },
    };
  });

  ipcMain.handle("convertx:convert-file", async (event, payload) => {
    if (!isBundledAppSender(event)) {
      return { ok: false, error: "Unauthorized caller." };
    }
    if (!payload || typeof payload !== "object") {
      return { ok: false, error: "Invalid conversion payload." };
    }
    return convertBuffer({
      fileName: payload.fileName,
      base64Data: payload.base64Data,
      from: payload.from,
      to: payload.to,
    });
  });

  ipcMain.handle("convertx:save-file", async (event, payload) => {
    if (!isBundledAppSender(event)) {
      return { ok: false, error: "Unauthorized caller." };
    }
    if (!payload || typeof payload !== "object" || typeof payload.base64Data !== "string") {
      return { ok: false, error: "Invalid file data." };
    }
    const buf = Buffer.from(payload.base64Data, "base64");
    if (!buf.length || buf.length > MAX_SAVE_BYTES) {
      return { ok: false, error: "Output file is empty or exceeds size limit." };
    }
    const defaultName = sanitizeFileName(payload.fileName);
    const result = await dialog.showSaveDialog(mainWindow, {
      title: "Save Converted File",
      defaultPath: defaultName,
    });
    if (result.canceled || !result.filePath) {
      return { ok: false, cancelled: true };
    }
    try {
      fs.writeFileSync(result.filePath, buf);
      return { ok: true, filePath: path.basename(result.filePath) };
    } catch {
      return { ok: false, error: "Could not write file to the selected location." };
    }
  });

  ipcMain.handle("convertx:auth-status", (event) => {
    if (!isBundledAppSender(event)) return { user: null };
    return { user: getCurrentUser() };
  });

  ipcMain.handle("convertx:auth-register", (event, payload) => {
    if (!isBundledAppSender(event)) return { ok: false, error: "Unauthorized caller." };
    const email = typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : "";
    const password = typeof payload?.password === "string" ? payload.password : "";
    if (!EMAIL_RE.test(email) || password.length < 6) {
      return { ok: false, error: "Enter a valid email and a password of at least 6 characters." };
    }
    const accounts = readJsonFile(getAccountsPath(), {});
    if (accounts[email]) {
      return { ok: false, error: "An account with that email already exists locally." };
    }
    const { salt, hash } = hashPassword(password);
    accounts[email] = { salt, hash, createdAt: new Date().toISOString() };
    try {
      writeJsonFile(getAccountsPath(), accounts);
      setCurrentUser(email);
      return { ok: true, user: { email } };
    } catch {
      return { ok: false, error: "Could not save local account." };
    }
  });

  ipcMain.handle("convertx:auth-login", (event, payload) => {
    if (!isBundledAppSender(event)) return { ok: false, error: "Unauthorized caller." };
    const email = typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : "";
    const password = typeof payload?.password === "string" ? payload.password : "";
    if (!email || !password) {
      return { ok: false, error: "Enter both email and password." };
    }
    const accounts = readJsonFile(getAccountsPath(), {});
    const record = accounts[email];
    if (!record || !verifyPassword(password, record.salt, record.hash)) {
      return { ok: false, error: "Invalid email or password." };
    }
    setCurrentUser(email);
    return { ok: true, user: { email } };
  });

  ipcMain.handle("convertx:auth-logout", (event) => {
    if (!isBundledAppSender(event)) return { ok: false };
    setCurrentUser(null);
    return { ok: true };
  });

  ipcMain.handle("convertx:open-remote", (event, rawUrl) => {
    if (!isTrustedLocalSender(event)) return { ok: false, error: "Unauthorized caller." };
    return openRemoteServer(rawUrl, "/");
  });

  ipcMain.handle("convertx:open-local", (event) => {
    if (!isTrustedLocalSender(event)) return { ok: false };
    openLocalApp();
    return { ok: true };
  });

  ipcMain.handle("convertx:retry", (event) => {
    if (!isOfflineSender(event)) return { ok: false };
    if (activeRemoteUrl) {
      return openRemoteServer(activeRemoteUrl, "/");
    }
    openLocalApp();
    return { ok: true };
  });

  ipcMain.handle("convertx:open-login", (event) => {
    if (!isOfflineSender(event)) return { ok: false };
    if (activeRemoteUrl) {
      return openRemoteServer(activeRemoteUrl, "/login");
    }
    openLocalApp();
    return { ok: true };
  });

  ipcMain.handle("convertx:open-releases", (event) => {
    if (!isTrustedLocalSender(event)) return { ok: false };
    if (isSafeExternalUrl(bundledConfig.releasesUrl)) {
      shell.openExternal(bundledConfig.releasesUrl);
    }
    return { ok: true };
  });
}

function setupSessionResponseMonitor(appSession) {
  appSession.webRequest.onCompleted({ urls: ["https://*/*", "http://*/*"] }, (details) => {
    if (mode !== "remote" || !activeRemoteOrigin) return;
    if (details.resourceType !== "mainFrame") return;
    if (details.webContentsId !== mainWindow?.webContents?.id) return;
    try {
      const responseOrigin = new URL(details.url).origin;
      if (responseOrigin !== activeRemoteOrigin) return;
    } catch {
      return;
    }
    if (details.statusCode >= 400) {
      const reason =
        details.statusCode === 404
          ? "That remote server returned HTTP 404. Use the built-in offline app or enter a live server URL."
          : `That remote server returned HTTP ${details.statusCode}. Use the built-in offline app or try again.`;
      showRemoteErrorScreen({ code: `HTTP ${details.statusCode}`, reason });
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
    title: "ConvertX — Offline File Converter",
    backgroundColor: "#060714",
    autoHideMenuBar: false,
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
    if (activeRemoteOrigin && url.startsWith(activeRemoteOrigin)) {
      return { action: "allow" };
    }
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (
      url.startsWith(LOCAL_APP_URL_PREFIX) ||
      url.startsWith(OFFLINE_URL_PREFIX) ||
      (activeRemoteOrigin && url.startsWith(activeRemoteOrigin))
    ) {
      return;
    }
    event.preventDefault();
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
  });

  mainWindow.webContents.on(
    "did-fail-load",
    (_event, errorCode, errorDescription, validatedUrl, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return;
      if (
        validatedUrl &&
        (validatedUrl.startsWith(LOCAL_APP_URL_PREFIX) || validatedUrl.startsWith(OFFLINE_URL_PREFIX))
      ) {
        return;
      }
      if (mode === "remote") {
        showRemoteErrorScreen({
          code: `ERR ${errorCode}`,
          reason: errorDescription
            ? `Could not reach remote server (${errorDescription}).`
            : "Could not reach that optional remote server.",
        });
      }
    },
  );

  // Always launch directly into the bundled standalone offline app — no remote web URL required!
  openLocalApp();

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
