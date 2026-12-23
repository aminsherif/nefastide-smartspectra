import { spawnSync } from "node:child_process";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";

const REPLAY_URL = "https://aminsherif.github.io/nefastide-smartspectra/replay.html";
const HOME_URL = "https://aminsherif.github.io/nefastide-smartspectra/";

const run = spawnSync(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "build", "--config", "vite.pages.config.ts"],
  { stdio: "inherit", shell: false },
);
if (run.status !== 0) process.exit(run.status ?? 1);
copyFileSync("docs/replay.html", "docs/index.html");
const index = readFileSync("docs/index.html", "utf8")
  .replaceAll(REPLAY_URL, HOME_URL)
  .replace('\n    <link rel="canonical" href="https://aminsherif.github.io/nefastide-smartspectra/" />', "");
writeFileSync("docs/index.html", index);
writeFileSync("docs/.nojekyll", "");
