import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

const files = [
  "src/pacer.test.mjs",
  "src/tide-follow.test.mjs",
  "src/label-truth.test.mjs",
  "src/consent-gate.test.mjs",
  "src/stability-gate.test.mjs",
  "src/i18n.test.mjs",
  "src/sample-replay.test.mjs",
  "src/signal-rate.test.mjs",
  "src/vital-gate.test.mjs",
  "src/a11y.test.mjs",
  "src/speech-queue.test.mjs",
  "src/recorded-file.test.mjs",
  "electron/release-sdk.test.mjs",
  "electron/metrics-shape.test.mjs",
  "electron/session-policy.test.mjs",
  "electron/static-server.test.mjs",
  "electron/sdk-surface.test.mjs",
].map((rel) => join(root, rel));

for (const file of files) {
  if (!existsSync(file)) {
    console.error(`missing test file: ${file}`);
    process.exit(1);
  }
}

// spawnSync (not a shell) so the same file list runs on Windows and Unix.
const result = spawnSync(
  process.execPath,
  ["--test", "--test-reporter=spec", ...files],
  { cwd: root, encoding: "utf8", shell: false, windowsHide: true },
);

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

const summary = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
const matched = summary.match(/tests\s+(\d+)/);
const count = matched ? Number(matched[1]) : 0;
if (!Number.isFinite(count) || count < 1) {
  console.error("no tests ran");
  process.exit(1);
}

process.exit(result.status ?? 1);
