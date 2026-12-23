import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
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
