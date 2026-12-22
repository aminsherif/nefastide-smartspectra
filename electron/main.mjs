import { app, BrowserWindow, dialog, ipcMain, session, shell } from "electron";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "./load-env.mjs";
import { clearKey, hasSavedKey, readSavedKey, saveKey } from "./key-vault.mjs";
import { adultConfirmed, allowedDocUrl, consentAccepted } from "./session-policy.mjs";
import {
  checkReadiness,
  describeSdk,
  listCameras,
  setPreviewEnabled,
  shutdownSession,
  startLive,
  startRecordedFile,
  stopLive,
} from "./smartspectra-session.mjs";
import { startStaticServer } from "./static-server.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const desktopDir = path.join(root, "desktop-dist");

loadEnvFile(path.join(root, ".env"));

let quitting = false;
let mainWindow = null;
let staticServer = null;
let serverOrigin = "";
let allowUrl = (url) => typeof url === "string" && url.startsWith("data:text/html");
let guardsReady = false;

function nodeBin() {
  if (process.env.npm_node_execpath) return process.env.npm_node_execpath;
  if (process.versions.electron) return "node";
  return process.execPath;
}

function runNode(args) {
  return new Promise((resolve) => {
    const child = spawn(nodeBin(), args, {
      cwd: root,
      stdio: "inherit",
      windowsHide: true,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "" },
    });
    child.once("error", () => resolve(1));
    child.once("exit", (code) => resolve(code ?? 1));
  });
}

async function ensureBuilt() {
  const marker = path.join(desktopDir, "index.html");
  const emitted = path.join(desktopDir, "desktop.html");
  if (!existsSync(marker) && !existsSync(emitted)) {
    const code = await runNode([
      path.join(root, "node_modules", "vite", "bin", "vite.js"),
      "build",
      "--config",
      "vite.desktop.config.ts",
    ]);
    if (code !== 0) return false;
  }
  if (!existsSync(marker) && existsSync(emitted)) copyFileSync(emitted, marker);
  return existsSync(marker);
}

async function startManagedServer() {
  if (staticServer && serverOrigin) return serverOrigin;
  const built = await ensureBuilt();
  if (!built) return "";
  staticServer = await startStaticServer(desktopDir);
  serverOrigin = staticServer.origin;
  return serverOrigin;
}

async function stopManagedServer() {
  const current = staticServer;
  staticServer = null;
  serverOrigin = "";
  if (!current) return;
  await current.close();
}

function contentSecurityPolicy(origin) {
  const connect = origin ? `connect-src 'self' ${origin}` : "connect-src 'self'";
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    connect,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

function setAllowedOrigin(origin) {
  allowUrl = (url) => {
    if (typeof url === "string" && url.startsWith("data:text/html")) return true;
    if (!origin) return false;
    try {
      return new URL(url).origin === origin;
    } catch {
      return false;
    }
  };
}

function installGuards(origin) {
  setAllowedOrigin(origin);
  serverOrigin = origin || serverOrigin;
  if (guardsReady) return;
  guardsReady = true;
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  ses.setPermissionCheckHandler(() => false);
  if (typeof ses.setDevicePermissionHandler === "function") {
    ses.setDevicePermissionHandler(() => false);
  }
  ses.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = { ...details.responseHeaders };
    responseHeaders["Content-Security-Policy"] = [contentSecurityPolicy(serverOrigin)];
    responseHeaders["Permissions-Policy"] = ["camera=(), microphone=(), geolocation=()"];
    responseHeaders["Referrer-Policy"] = ["no-referrer"];
    responseHeaders["X-Content-Type-Options"] = ["nosniff"];
    callback({ responseHeaders });
  });
}

function trustedSender(event) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (event.sender !== mainWindow.webContents) return false;
  const frame = event.senderFrame;
  const mainFrame = mainWindow.webContents.mainFrame;
  if (frame && mainFrame && frame !== mainFrame) return false;
  return true;
}

function withSavedKey(opts) {
  const body = opts && typeof opts === "object" ? opts : {};
  return { ...body, savedKey: readSavedKey() };
}

function createWindow(origin) {
  const win = new BrowserWindow({
    width: 1100,
    height: 800,
    minWidth: 360,
    minHeight: 640,
    title: "NefasTide",
    backgroundColor: "#0d171c",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(here, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      navigateOnDragDrop: false,
    },
  });
  mainWindow = win;
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    if (!allowUrl(url)) event.preventDefault();
  });
  win.webContents.on("will-redirect", (event, url) => {
    if (!allowUrl(url)) event.preventDefault();
  });
  win.webContents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });

  const fallback = `<!doctype html><html lang="en"><meta charset="utf-8"><title>NefasTide</title><body style="margin:0;background:#0d171c;color:#e7f2ef;font-family:Georgia,serif"><main style="max-width:36rem;padding:3rem"><h1>NefasTide</h1><p>The companion page did not start. From the project folder, run npm start and leave this window open.</p></main></body></html>`;
  if (!origin) {
    void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(fallback)}`);
  } else {
    let failed = false;
    win.webContents.on("did-fail-load", () => {
      if (failed) return;
      failed = true;
      void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(fallback)}`);
    });
    void win.loadURL(origin);
  }

  win.on("closed", () => {
    mainWindow = null;
    void stopLive();
    void stopManagedServer();
  });
}

app.whenReady().then(async () => {
  ipcMain.handle("nefastide:sdk-info", (event) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected", cameras: [], requested: [] };
    return describeSdk();
  });
  ipcMain.handle("nefastide:open-doc", (event, url) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    if (!allowedDocUrl(url)) return { ok: false, message: "blocked" };
    return shell.openExternal(url).then(
      () => ({ ok: true }),
      () => ({ ok: false, message: "blocked" }),
    );
  });
  ipcMain.handle("nefastide:cameras", (event, opts) => {
    if (!trustedSender(event)) return { ok: false, cameras: [], message: "rejected" };
    return listCameras(opts);
  });
  ipcMain.handle("nefastide:readiness", (event, opts) => {
    if (!trustedSender(event)) return { ok: false, verdict: "Inconclusive", message: "rejected" };
    return checkReadiness(withSavedKey(opts));
  });
  ipcMain.handle("nefastide:start", (event, opts) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    if (!consentAccepted(opts)) return { ok: false, message: "consent-required" };
    return startLive(event.sender, withSavedKey(opts));
  });
  ipcMain.handle("nefastide:start-file", (event, opts) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    if (!adultConfirmed(opts)) return { ok: false, message: "adult-required" };
    return startRecordedFile(event.sender, withSavedKey(opts));
  });
  ipcMain.handle("nefastide:pick-file", async (event) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
    const options = {
      title: "Video file",
      properties: /** @type {const} */ (["openFile"]),
      filters: [{ name: "Video", extensions: ["mp4", "mov", "mkv", "webm", "avi", "m4v"] }],
    };
    const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
    if (result.canceled || !result.filePaths?.[0]) return { ok: false, message: "file-cancelled" };
    return { ok: true, path: result.filePaths[0] };
  });
  ipcMain.handle("nefastide:stop", (event) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    return stopLive();
  });
  ipcMain.handle("nefastide:key-status", (event) => {
    if (!trustedSender(event)) return { ok: false, hasSavedKey: false, message: "rejected" };
    return { ok: true, hasSavedKey: hasSavedKey() };
  });
  ipcMain.handle("nefastide:save-key", (event, opts) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    const body = opts && typeof opts === "object" ? opts : {};
    if (body.remember !== true) return clearKey();
    return saveKey(typeof body.apiKey === "string" ? body.apiKey : "");
  });
  ipcMain.handle("nefastide:clear-key", (event) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    return clearKey();
  });
  ipcMain.handle("nefastide:preview", (event, opts) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    const enabled = Boolean(opts && opts.enabled);
    return setPreviewEnabled(enabled);
  });

  const origin = await startManagedServer();
  installGuards(origin);
  createWindow(origin);
  app.on("activate", () => {
    if (quitting) return;
    if (BrowserWindow.getAllWindows().length > 0) return;
    void (async () => {
      const next = staticServer && serverOrigin ? serverOrigin : await startManagedServer();
      installGuards(next);
      createWindow(next);
    })();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", (event) => {
  if (quitting) return;
  event.preventDefault();
  quitting = true;
  Promise.all([shutdownSession(), stopManagedServer()]).finally(() => app.quit());
});
