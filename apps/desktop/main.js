const { app, BrowserWindow, Menu, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_APP_URL =
  "https://ais-pre-gjmhee2oenecbqmoh45r3h-252091851421.asia-southeast1.run.app";
const DEFAULT_RELEASES_URL = "https://github.com/stalker-one/ConvertX-main/releases";

function loadConfig() {
  try {
    const raw = fs.readFileSync(path.join(__dirname, "app-config.json"), "utf8");
    const parsed = JSON.parse(raw);
    return {
      appUrl: typeof parsed.appUrl === "string" && parsed.appUrl.startsWith("https://")
        ? parsed.appUrl
        : DEFAULT_APP_URL,
      releasesUrl: typeof parsed.releasesUrl === "string" && parsed.releasesUrl.startsWith("https://")
        ? parsed.releasesUrl
        : DEFAULT_RELEASES_URL,
    };
  } catch {
    return { appUrl: DEFAULT_APP_URL, releasesUrl: DEFAULT_RELEASES_URL };
  }
}

const config = loadConfig();
const appOrigin = new URL(config.appUrl).origin;
let mainWindow = null;

function buildMenu() {
  const template = [
    {
      label: "ConvertX",
      submenu: [
        {
          label: "Home",
          click: () => {
            if (mainWindow) mainWindow.loadURL(config.appUrl);
          },
        },
        {
          label: "Reload",
          accelerator: "CmdOrCtrl+R",
          click: () => {
            if (mainWindow) mainWindow.reload();
          },
        },
        { type: "separator" },
        {
          label: "Open in Browser",
          click: () => shell.openExternal(config.appUrl),
        },
        {
          label: "Check Releases",
          click: () => shell.openExternal(config.releasesUrl),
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

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 380,
    minHeight: 600,
    title: "ConvertX — File Converter",
    backgroundColor: "#0f172a",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(appOrigin)) {
      return { action: "allow" };
    }
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, _desc, _url, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    mainWindow.loadFile(path.join(__dirname, "offline.html"), {
      query: { url: config.appUrl },
    });
  });

  mainWindow.loadURL(config.appUrl);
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
