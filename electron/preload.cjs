const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("nefastide", {
  isDesktop: true,
  listCameras: (opts) => ipcRenderer.invoke("nefastide:cameras", opts ?? {}),
  describeSdk: () => ipcRenderer.invoke("nefastide:sdk-info"),
  openDoc: (url) => ipcRenderer.invoke("nefastide:open-doc", url),
  checkReadiness: (opts) => ipcRenderer.invoke("nefastide:readiness", opts ?? {}),
  startLive: (opts) => ipcRenderer.invoke("nefastide:start", opts ?? {}),
  startRecordedFile: (opts) => ipcRenderer.invoke("nefastide:start-file", opts ?? {}),
  pickVideoFile: () => ipcRenderer.invoke("nefastide:pick-file"),
  stopLive: () => ipcRenderer.invoke("nefastide:stop"),
  keyStatus: () => ipcRenderer.invoke("nefastide:key-status"),
  saveKey: (opts) => ipcRenderer.invoke("nefastide:save-key", opts ?? {}),
  clearKey: () => ipcRenderer.invoke("nefastide:clear-key"),
  setPreview: (enabled) => ipcRenderer.invoke("nefastide:preview", { enabled: Boolean(enabled) }),
  onEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("nefastide:event", listener);
    return () => ipcRenderer.removeListener("nefastide:event", listener);
  },
});
