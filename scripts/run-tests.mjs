import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

const files = [
  "src/consent-gate.test.mjs",
  "src/saved-key.test.mjs",
  "src/stability-gate.test.mjs",
  "src/signal-rate.test.mjs",
  "src/camera/face-session.test.mjs",
  "src/camera/start-key.test.mjs",
  "src/camera/brow-test.test.mjs",
  "src/camera/camera-mode.test.mjs",
  "src/camera/precheck.test.mjs",
  "src/camera/face-place.test.mjs",
  "src/camera/brow-reading.test.mjs",
  "src/camera/point-check.test.mjs",
  "src/camera/camera-list.test.mjs",
  "src/camera/picture.test.mjs",
  "src/camera/speed.test.mjs",
  "src/face-engine/engine.test.mjs",
  "src/face-engine/steady.test.mjs",
  "src/mirror/sentence.test.mjs",
  "src/mirror/history.test.mjs",
  "src/practice/round.test.mjs",
  "src/practice/contrast.test.mjs",
  "src/practice/pairs.test.mjs",
  "src/practice/place.test.mjs",
  "src/cups/story.test.mjs",
  "src/cups/weave.test.mjs",
  "src/cups/seen.test.mjs",
  "src/cups/sound.test.mjs",
  "src/cups/run-report.test.mjs",
  "src/cups/flow.test.mjs",
  "src/cups/glance.test.mjs",
  "src/cups/nod.test.mjs",
  "src/cups/slow.test.mjs",
  "src/cups/cloth-save.test.mjs",
  "src/tracking/guard.test.mjs",
  "src/tracking/watchdog.test.mjs",
  "src/self-test/score.test.mjs",
  "src/design/a11y.test.mjs",
  "src/design/comfort.test.mjs",
  "src/quality-cues.test.mjs",
  "src/judge/judge.test.mjs",
  "src/judge/provenance.test.mjs",
  "electron/page-guard.test.mjs",
  "electron/session-policy.test.mjs",
  "electron/static-server.test.mjs",
  "electron/sdk-surface.test.mjs",
  "electron/save-choice.test.mjs",
  "electron/load-env.test.mjs",
  "electron/sdk-exit.test.mjs",
  "electron/close-guard.test.mjs",
  "scripts/with-app-env.test.mjs",
  "scripts/read-results.test.mjs",
].map((rel) => join(root, rel));

for (const file of files) {
  if (!existsSync(file)) {
    console.error(`missing test file: ${file}`);
    process.exit(1);
  }
}

// A test file that is not in the list would never run, and nobody would notice.
const unlisted = ["src", "electron", "scripts"]
  .flatMap((folder) => readdirSync(join(root, folder), { recursive: true }).map((name) => join(root, folder, String(name))))
  .filter((file) => file.endsWith(".test.mjs") && !files.includes(file));
if (unlisted.length > 0) {
  console.error(`test files missing from scripts/run-tests.mjs: ${unlisted.map((file) => relative(root, file)).join(", ")}`);
  process.exit(1);
}

// spawnSync (not a shell) so the same file list runs on Windows and Unix.
const result = spawnSync(process.execPath, ["--test", "--test-reporter=spec", ...files], {
  cwd: root,
  encoding: "utf8",
  shell: false,
  windowsHide: true,
});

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
