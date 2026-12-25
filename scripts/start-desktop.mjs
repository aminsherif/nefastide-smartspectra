import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const viteBin = path.join(root, "node_modules", "vite", "bin", "vite.js");

function fail(message) {
  console.error(message);
  console.error("Desktop page build failed. Kindib was not opened.");
  process.exit(1);
}

if (Number(process.versions.node.split(".")[0]) < 20) {
  fail(`This computer has Node.js ${process.versions.node}. Kindib needs 20 or newer, from https://nodejs.org.`);
}
if (!existsSync(viteBin)) {
  fail("The page builder is missing. Run npm.cmd install in the project folder first.");
}

/** npm 12 and newer can skip the step that downloads Electron, and still say that the install went well. */
function findElectron() {
  try {
    return require("electron");
  } catch {
    return "";
  }
}

let electronPath = findElectron();
if (!electronPath) {
  console.log("Electron is not downloaded yet. Downloading it now, about 100 MB.");
  spawnSync(process.execPath, [path.join(root, "node_modules", "electron", "install.js")], { cwd: root, stdio: "inherit", windowsHide: true });
  electronPath = findElectron();
}
if (!electronPath) {
  fail("Electron could not be downloaded. Check the internet connection, then run npm.cmd start again.");
}

const build = spawnSync(
  process.execPath,
  [viteBin, "build", "--config", "vite.desktop.config.ts"],
  {
    cwd: root,
    stdio: "inherit",
    windowsHide: true,
  },
);

if (build.error) {
  fail(build.error.message);
}
if (build.status !== 0) {
  fail(`The page builder exited with code ${build.status ?? 1}.`);
}

const desktopDir = path.join(root, "desktop-dist");
const emitted = path.join(desktopDir, "desktop.html");
const marker = path.join(desktopDir, "index.html");
if (!existsSync(emitted)) {
  fail("desktop.html was not written.");
}
copyFileSync(emitted, marker);

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, ["."], {
  cwd: root,
  stdio: "inherit",
  env,
  // On Windows this option hides the app window itself, not only a console.
  windowsHide: false,
});

child.on("error", (error) => {
  console.error("Could not start Electron.", error instanceof Error ? error.message : error);
  process.exit(1);
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
