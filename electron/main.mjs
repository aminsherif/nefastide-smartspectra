import { app, BrowserWindow, dialog, ipcMain, powerMonitor, powerSaveBlocker, session, shell, systemPreferences } from "electron";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { toSavedResult } from "../src/camera/brow-test.mjs";
import { RUN_REPORT_FORMAT, toRunReport } from "../src/cups/run-report.mjs";
import { sampleFileName, toSavedSample } from "../src/judge/sample.mjs";
import { cleanKey } from "../src/saved-key.mjs";
import { SELF_TEST_FORMAT, toSelfTestExport } from "../src/self-test/score.mjs";
import { readSavedKey, clearKey, hasSavedKey, saveKey } from "./key-vault.mjs";
import { readEnvKey } from "./load-env.mjs";
import { CLOSE_QUESTION, createCloseGuard } from "./close-guard.mjs";
import { CAMERA_PERMISSIONS_POLICY, allowPagePermission } from "./page-guard.mjs";
import { applySaveKey, pickSessionKey, saveDialogTitle } from "./save-choice.mjs";
import { allowedDocUrl, consentAccepted } from "./session-policy.mjs";
import { PAGE_PORT, startStaticServer } from "./static-server.mjs";
import { quitAfter, trackSessions } from "./sdk-exit.mjs";

const require = createRequire(import.meta.url);
const { SmartSpectraSDK } = require("@smartspectra/node-sdk");
const { bindSmartSpectraIpc } = require("@smartspectra/node-sdk/main");
// app.getVersion() is the Electron version when a script opens the app.
const appVersion = String(require("../package.json").version || "");
const sdkVersion = String(require("@smartspectra/node-sdk/package.json").version || "");

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const desktopDir = path.join(root, "desktop-dist");

/** A variable set in the terminal goes first. The file is read each time, so a corrected key works at once. */
const envKeyNow = () => cleanKey(process.env.SMARTSPECTRA_API_KEY) || readEnvKey(root);

// Windows slows a covered window down, which would count as a slow camera.
app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");

const sessions = trackSessions(SmartSpectraSDK);

/** The run lives in the page, so only the page knows if it was saved. */
const closeGuard = createCloseGuard({
  ask: async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return true;
    const answer = await dialog.showMessageBox(mainWindow, CLOSE_QUESTION);
    return answer.response === 1;
  },
});

let quitting = false;
/** @type {number | null} */
let awakeId = null;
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

/** Empty when the page cannot be served. The window then says so, instead of never opening. */
async function startManagedServer() {
  if (staticServer && serverOrigin) return serverOrigin;
  try {
    if (!(await ensureBuilt())) return "";
    staticServer = await startStaticServer(desktopDir, PAGE_PORT);
  } catch (error) {
    console.error("The page server did not start.", error);
    return "";
  }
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

function sameWindow(webContents) {
  if (!webContents || !mainWindow || mainWindow.isDestroyed()) return false;
  return webContents === mainWindow.webContents;
}

function permissionAllowed(webContents, permission, details) {
  if (!sameWindow(webContents)) return false;
  const requestingUrl =
    (details && (details.requestingUrl || details.securityOrigin)) ||
    (typeof webContents.getURL === "function" ? webContents.getURL() : "");
  return allowPagePermission({
    permission,
    origin: serverOrigin,
    requestingUrl,
    mediaTypes: details?.mediaTypes,
    mediaType: details?.mediaType,
    isMainFrame: details?.isMainFrame,
  });
}

function installGuards(origin) {
  setAllowedOrigin(origin);
  serverOrigin = origin || serverOrigin;
  const ses = session.defaultSession;
  // Otherwise Electron asks a Google server for a spelling dictionary at startup.
  // Turning the checker off does not stop that request. An empty language list does.
  ses.setSpellCheckerEnabled(false);
  ses.setSpellCheckerLanguages([]);
  // The window preload is sandboxed and cannot load the SDK preload itself.
  // Register it here, before the window exists. Electron 33 runs this list
  // even when sandbox is true.
  ses.setPreloads([require.resolve("@smartspectra/node-sdk/preload")]);
  if (guardsReady) return;
  guardsReady = true;
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    try {
      callback(permissionAllowed(webContents, permission, details));
    } catch {
      callback(false);
    }
  });
  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    if (!sameWindow(webContents)) return false;
    return allowPagePermission({
      permission,
      origin: serverOrigin,
      requestingUrl: details?.requestingUrl || requestingOrigin,
      mediaTypes: details?.mediaTypes,
      mediaType: details?.mediaType,
      isMainFrame: details?.isMainFrame,
    });
  });
  if (typeof ses.setDevicePermissionHandler === "function") {
    ses.setDevicePermissionHandler(() => false);
  }
  // The page cannot see how its own save window ended, so it is told.
  ses.on("will-download", (_event, item, webContents) => {
    item.once("done", (_done, state) => {
      if (sameWindow(webContents)) webContents.send("kindib:download-done", { url: item.getURL(), state });
    });
  });
  ses.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = { ...details.responseHeaders };
    responseHeaders["Content-Security-Policy"] = [contentSecurityPolicy(serverOrigin)];
    responseHeaders["Permissions-Policy"] = [CAMERA_PERMISSIONS_POLICY];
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

function sessionKeyPayload(opts) {
  if (!consentAccepted(opts)) return { ok: false, apiKey: "", message: "consent-required" };
  return pickSessionKey({
    saved: readSavedKey(),
    hasSavedKey: hasSavedKey(),
    envKey: envKeyNow(),
  });
}

/** The test lasts 3 minutes without a key press, so the screen must not sleep. */
function setAwake(on) {
  if (on && awakeId == null) awakeId = powerSaveBlocker.start("prevent-display-sleep");
  if (!on && awakeId != null) {
    powerSaveBlocker.stop(awakeId);
    awakeId = null;
  }
}

/** What Windows says about holding the processor back. Below 100 it does. Null until it says something. */
let speedLimit = null;

/** Processor use of the app's parts since the last question. SmartSpectra runs in this process. */
function computerLoad() {
  const parts = app.getAppMetrics();
  const share = (type) => {
    const own = parts.filter((part) => part.type === type);
    return own.length === 0 ? null : Math.round(own.reduce((sum, part) => sum + part.cpu.percentCPUUsage, 0) * 10) / 10;
  };
  return {
    sdkCpu: share("Browser"),
    pageCpu: share("Tab"),
    gpuCpu: share("GPU"),
    onBattery: powerMonitor.isOnBatteryPower(),
    speedLimit,
  };
}

/** For the saved file only. */
function computerKind() {
  const cpus = os.cpus();
  return {
    processor: cpus[0]?.model ?? "",
    threads: cpus.length,
    memoryGb: Math.round(os.totalmem() / 2 ** 30),
    system: `${process.platform} ${os.release()}`,
    graphics: String(app.getGPUFeatureStatus()?.gpu_compositing ?? ""),
  };
}

function createWindow(origin) {
  const win = new BrowserWindow({
    width: 1100,
    height: 800,
    minWidth: 360,
    minHeight: 640,
    title: "Kindib",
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
      backgroundThrottling: false,
    },
  });
  mainWindow = win;
  bindSmartSpectraIpc(win);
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

  const fallback = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Kindib</title><body style="margin:0;background:#141820;color:#f4efe6;font-family:Georgia,serif"><main style="max-width:36rem;padding:3rem"><h1>Kindib</h1><p>The page did not start. From the project folder, run npm start and leave this window open.</p></main></body></html>`;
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

  win.on("close", (event) => {
    closeGuard.hold(event, () => {
      if (!win.isDestroyed()) win.close();
    });
  });
  // Windows is shutting down or signing out. A question would hold it up.
  win.on("session-end", () => closeGuard.letGo());
  // A page that crashed or was loaded again has no run left to save, and no camera on.
  const pageGone = () => {
    closeGuard.setUnsaved(false);
    setAwake(false);
  };
  win.webContents.on("render-process-gone", pageGone);
  win.webContents.on("did-finish-load", pageGone);

  win.on("closed", () => {
    closeGuard.reset();
    setAwake(false);
    mainWindow = null;
    void stopManagedServer();
  });
}

app.whenReady().then(async () => {
  ipcMain.handle("kindib:open-doc", (event, url) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    if (!allowedDocUrl(url)) return { ok: false, message: "blocked" };
    return shell.openExternal(url).then(
      () => ({ ok: true }),
      () => ({ ok: false, message: "blocked" }),
    );
  });
  ipcMain.handle("kindib:key-status", (event) => {
    if (!trustedSender(event)) return { ok: false, hasSavedKey: false, hasEnvKey: false, message: "rejected" };
    const hasEnvKey = envKeyNow().length > 0;
    return { ok: true, hasSavedKey: hasSavedKey(), hasEnvKey };
  });
  ipcMain.handle("kindib:save-key", (event, opts) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    return applySaveKey(opts, { saveKey, hasSavedKey });
  });
  ipcMain.handle("kindib:clear-key", (event) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    return clearKey();
  });
  ipcMain.handle("kindib:session-key", (event, opts) => {
    if (!trustedSender(event)) return { ok: false, apiKey: "", message: "rejected" };
    return sessionKeyPayload(opts);
  });
  ipcMain.handle("kindib:camera-active", (event, on) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    setAwake(on === true);
    return { ok: true };
  });
  // Asked only after the camera failed to open, to tell a blocked camera from a busy one.
  ipcMain.handle("kindib:camera-access", (event) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    try {
      return { ok: true, status: systemPreferences.getMediaAccessStatus("camera") };
    } catch {
      return { ok: false, message: "unknown" };
    }
  });
  powerMonitor.on("speed-limit-change", (event) => {
    speedLimit = typeof event?.limit === "number" ? event.limit : null;
  });
  ipcMain.handle("kindib:computer-load", (event) => {
    if (!trustedSender(event)) return null;
    try {
      return computerLoad();
    } catch {
      return null;
    }
  });
  ipcMain.handle("kindib:unsaved-run", (event, on) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    closeGuard.setUnsaved(on === true);
    return { ok: true };
  });
  ipcMain.handle("kindib:versions", (event) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    return { ok: true, app: appVersion, sdk: sdkVersion };
  });
  ipcMain.handle("kindib:save-result", async (event, payload) => {
    if (!trustedSender(event)) return { ok: false, message: "rejected" };
    const sample =
      payload && typeof payload === "object" && payload.format === "kindib-sample-v1";
    const selfTest =
      payload && typeof payload === "object" && payload.format === SELF_TEST_FORMAT;
    const run = payload && typeof payload === "object" && payload.format === RUN_REPORT_FORMAT;
    const body = run
      ? toRunReport({ ...payload.run, computer: computerKind(), appVersion, sdkVersion, savedAt: new Date().toISOString() })
      : sample
      ? toSavedSample(payload)
      : selfTest
        ? toSelfTestExport(payload)
        : toSavedResult({ ...payload, computer: computerKind() });
    const text = JSON.stringify(body, null, 2);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = run
      ? `kindib-three-cups-${stamp}.json`
      : sample
      ? `${sampleFileName(payload.source)}-${stamp}.json`
      : selfTest
        ? `kindib-self-test-${stamp}.json`
        : `kindib-camera-test-${stamp}.json`;
    let filePath = "";
    try {
      const choice = await dialog.showSaveDialog(mainWindow ?? undefined, {
        title: saveDialogTitle(payload),
        defaultPath: path.join(app.getPath("documents"), filename),
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (choice.canceled || !choice.filePath) return { ok: false, message: "cancelled" };
      filePath = choice.filePath;
    } catch {
      filePath = path.join(app.getPath("userData"), "camera-tests", filename);
    }
    try {
      mkdirSync(path.dirname(filePath), { recursive: true });
      writeFileSync(filePath, text, { encoding: "utf8", mode: 0o600 });
      return { ok: true, path: filePath };
    } catch {
      return { ok: false, message: "not-saved" };
    }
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

const holdQuit = quitAfter(
  () => Promise.allSettled([sessions.closeAll(), stopManagedServer()]),
  () => app.quit(),
);
app.on("before-quit", (event) => {
  // Asked before the clean-up, so going back finds the app as it was.
  if (closeGuard.hold(event, () => app.quit())) return;
  quitting = true;
  holdQuit(event);
});
