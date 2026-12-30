const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("convertxDesktop", {
  getInfo: () => ipcRenderer.invoke("convertx:get-info"),
  convertFile: (payload) => ipcRenderer.invoke("convertx:convert-file", payload),
  saveFile: (payload) => ipcRenderer.invoke("convertx:save-file", payload),
  authStatus: () => ipcRenderer.invoke("convertx:auth-status"),
  authRegister: (payload) => ipcRenderer.invoke("convertx:auth-register", payload),
  authLogin: (payload) => ipcRenderer.invoke("convertx:auth-login", payload),
  authLogout: () => ipcRenderer.invoke("convertx:auth-logout"),
  openRemoteServer: (url) => ipcRenderer.invoke("convertx:open-remote", url),
  openLocalApp: () => ipcRenderer.invoke("convertx:open-local"),
  openReleases: () => ipcRenderer.invoke("convertx:open-releases"),
  // Compatibility helpers used by offline.html when optional remote mode fails
  retry: () => ipcRenderer.invoke("convertx:retry"),
  openLogin: () => ipcRenderer.invoke("convertx:open-login"),
  setServerUrl: (url) => ipcRenderer.invoke("convertx:open-remote", url),
  resetServerUrl: () => ipcRenderer.invoke("convertx:open-local"),
});
