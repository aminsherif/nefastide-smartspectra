const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("browsup", {
  isDesktop: true,
  listCameras: (opts) => ipcRenderer.invoke("browsup:cameras", opts ?? {}),
  describeSdk: () => ipcRenderer.invoke("browsup:sdk-info"),
  openDoc: (url) => ipcRenderer.invoke("browsup:open-doc", url),
  checkReadiness: (opts) => ipcRenderer.invoke("browsup:readiness", opts ?? {}),
  startLive: (opts) => ipcRenderer.invoke("browsup:start", opts ?? {}),
  stopLive: () => ipcRenderer.invoke("browsup:stop"),
  keyStatus: () => ipcRenderer.invoke("browsup:key-status"),
  saveKey: (opts) => ipcRenderer.invoke("browsup:save-key", opts ?? {}),
  clearKey: () => ipcRenderer.invoke("browsup:clear-key"),
  setPreview: (enabled) => ipcRenderer.invoke("browsup:preview", { enabled: Boolean(enabled) }),
  onEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("browsup:event", listener);
    return () => ipcRenderer.removeListener("browsup:event", listener);
  },
});
