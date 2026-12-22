import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  PUBLIC_SAMPLE_URL,
  RETIRED_SAMPLE_HOST,
  cameraConsentGiven,
  cameraListNote,
} from "./consent-gate.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test("camera discovery and readiness wait for both agreements", () => {
  assert.equal(cameraConsentGiven(null), false);
  assert.equal(cameraConsentGiven({ adultConfirmed: true }), false);
  assert.equal(cameraConsentGiven({ cameraConsent: true }), false);
  assert.equal(cameraConsentGiven({ adultConfirmed: true, cameraConsent: false }), false);
  assert.equal(cameraConsentGiven({ adultConfirmed: "true", cameraConsent: true }), false);
  assert.equal(cameraConsentGiven({ adultConfirmed: true, cameraConsent: true }), true);
  assert.equal(
    cameraListNote({ adultOk: false, consent: true, listed: true, count: 2 }),
    "sdkCamerasHeld",
  );
  assert.equal(cameraListNote({ adultOk: true, consent: false }), "sdkCamerasHeld");
  assert.equal(cameraListNote({ adultOk: true, consent: true, listed: false }), "sdkCamerasHeld");
  assert.equal(
    cameraListNote({ adultOk: true, consent: true, listed: true, failed: true, count: 1 }),
    "sdkCamerasUnavailable",
  );
  assert.equal(
    cameraListNote({ adultOk: true, consent: true, listed: true, count: 0 }),
    "sdkCamerasNone",
  );
  assert.equal(cameraListNote({ adultOk: true, consent: true, listed: true, count: 2 }), "count");
});

test("the public sample links point at the live Pages site", () => {
  const files = [
    "README.md",
    "replay.html",
    "docs/index.html",
    "docs/replay.html",
    ".github/workflows/pages.yml",
  ];
  for (const rel of files) {
    const text = readFileSync(join(root, rel), "utf8");
    assert.equal(text.includes(RETIRED_SAMPLE_HOST), false, rel);
    if (rel.endsWith(".yml")) {
      assert.match(text, /npm run pages/);
      assert.match(text, /path: docs/);
      continue;
    }
    assert.equal(text.includes(PUBLIC_SAMPLE_URL), true, rel);
    if (rel.endsWith(".html")) {
      assert.equal(text.includes(`${PUBLIC_SAMPLE_URL}og.jpg`), true, rel);
    }
  }
});
