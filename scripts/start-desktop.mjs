import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const electronPath = require("electron");
const viteBin = path.join(root, "node_modules", "vite", "bin", "vite.js");

function fail(message) {
  console.error(message);
  console.error("Desktop page build failed. BrowsUp was not opened.");
  process.exit(1);
}

if (!existsSync(viteBin)) {
  fail("The page builder is missing. Run npm install from the project folder.");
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
