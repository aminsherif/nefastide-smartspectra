import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import test from "node:test";
import { projectRoot, resolveCommand } from "./with-app-env.mjs";

test("vite resolves to node and vite.js only when that file exists", () => {
  const root = projectRoot();
  const viteBin = join(root, "node_modules", "vite", "bin", "vite.js");
  assert.equal(existsSync(viteBin), true);
  assert.deepEqual(resolveCommand("vite", ["build", "--mode", "development"], root), {
    command: process.execPath,
    args: [viteBin, "build", "--mode", "development"],
  });
  const missing = join(root, "does-not-exist");
  assert.deepEqual(resolveCommand("vite", ["dev"], missing), {
    command: "vite",
    args: ["dev"],
  });
});

test("commands other than vite are left unchanged", () => {
  assert.deepEqual(resolveCommand("eslint", [".", "--max-warnings", "0"]), {
    command: "eslint",
    args: [".", "--max-warnings", "0"],
  });
});

test("npm start does not ask Windows to hide the app window", () => {
  const source = readFileSync(new URL("./start-desktop.mjs", import.meta.url), "utf8");
  const launch = source.slice(source.indexOf("spawn(electronPath"));
  assert.match(launch, /windowsHide: false/);
  assert.doesNotMatch(launch, /windowsHide: true/);
});
