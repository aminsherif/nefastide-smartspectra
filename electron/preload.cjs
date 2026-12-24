const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kindib", {
  isDesktop: true,
  openDoc: (url) => ipcRenderer.invoke("kindib:open-doc", url),
  keyStatus: () => ipcRenderer.invoke("kindib:key-status"),
  saveKey: (opts) => ipcRenderer.invoke("kindib:save-key", opts ?? {}),
  clearKey: () => ipcRenderer.invoke("kindib:clear-key"),
  sessionKey: (opts) => ipcRenderer.invoke("kindib:session-key", opts ?? {}),
  cameraActive: (on) => ipcRenderer.invoke("kindib:camera-active", on === true),
  unsavedRun: (on) => ipcRenderer.invoke("kindib:unsaved-run", on === true),
  versions: () => ipcRenderer.invoke("kindib:versions"),
  saveResult: (payload) => ipcRenderer.invoke("kindib:save-result", payload ?? {}),
});
