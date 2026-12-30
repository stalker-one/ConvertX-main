const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("convertxDesktop", {
  retry: () => ipcRenderer.invoke("convertx:retry"),
  openLogin: () => ipcRenderer.invoke("convertx:open-login"),
  setServerUrl: (url) => ipcRenderer.invoke("convertx:set-server-url", url),
  resetServerUrl: () => ipcRenderer.invoke("convertx:reset-server-url"),
  openReleases: () => ipcRenderer.invoke("convertx:open-releases"),
});
