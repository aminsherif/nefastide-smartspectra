const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("browsup", {
  isDesktop: true,
  openDoc: (url) => ipcRenderer.invoke("browsup:open-doc", url),
  keyStatus: () => ipcRenderer.invoke("browsup:key-status"),
  saveKey: (opts) => ipcRenderer.invoke("browsup:save-key", opts ?? {}),
  clearKey: () => ipcRenderer.invoke("browsup:clear-key"),
  sessionKey: (opts) => ipcRenderer.invoke("browsup:session-key", opts ?? {}),
  cameraActive: (on) => ipcRenderer.invoke("browsup:camera-active", on === true),
  versions: () => ipcRenderer.invoke("browsup:versions"),
  saveResult: (payload) => ipcRenderer.invoke("browsup:save-result", payload ?? {}),
});
