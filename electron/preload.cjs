const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kindib", {
  isDesktop: true,
  openDoc: (url) => ipcRenderer.invoke("kindib:open-doc", url),
  keyStatus: () => ipcRenderer.invoke("kindib:key-status"),
  saveKey: (opts) => ipcRenderer.invoke("kindib:save-key", opts ?? {}),
  clearKey: () => ipcRenderer.invoke("kindib:clear-key"),
  sessionKey: (opts) => ipcRenderer.invoke("kindib:session-key", opts ?? {}),
  cameraActive: (on) => ipcRenderer.invoke("kindib:camera-active", on === true),
  cameraAccess: () => ipcRenderer.invoke("kindib:camera-access"),
  computerLoad: () => ipcRenderer.invoke("kindib:computer-load"),
  unsavedRun: (on) => ipcRenderer.invoke("kindib:unsaved-run", on === true),
  /** Tells the page how each file it saved ended. Returns a way to stop listening. */
  onDownload: (heard) => {
    const listen = (_event, done) => heard({ url: String(done?.url ?? ""), state: String(done?.state ?? "") });
    ipcRenderer.on("kindib:download-done", listen);
    return () => ipcRenderer.removeListener("kindib:download-done", listen);
  },
  versions: () => ipcRenderer.invoke("kindib:versions"),
  saveResult: (payload) => ipcRenderer.invoke("kindib:save-result", payload ?? {}),
});
