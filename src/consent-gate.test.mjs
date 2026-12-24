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

/** @param {Buffer} jpeg @returns {{ width: number, height: number } | null} read from the frame header */
function jpegSize(jpeg) {
  for (let at = 2; at + 9 < jpeg.length && jpeg[at] === 0xff; at += 2 + jpeg.readUInt16BE(at + 2)) {
    if (jpeg[at + 1] >= 0xc0 && jpeg[at + 1] <= 0xc2) {
      return { height: jpeg.readUInt16BE(at + 5), width: jpeg.readUInt16BE(at + 7) };
    }
  }
  return null;
}

test("the share card is a 1200 by 630 picture and every page describes it", () => {
  const picture = readFileSync(join(root, "public/og.jpg"));
  assert.deepEqual(jpegSize(picture), { width: 1200, height: 630 });
  assert.ok(picture.equals(readFileSync(join(root, "docs/og.jpg"))), "docs/og.jpg is out of date, run npm run pages");
  for (const rel of ["replay.html", "docs/index.html", "docs/replay.html"]) {
    const text = readFileSync(join(root, rel), "utf8");
    assert.match(text, /name="twitter:card" content="summary_large_image"/, rel);
    for (const name of ['property="og:image"', 'name="twitter:image"']) {
      assert.match(text, new RegExp(`${name}\\s+content="${PUBLIC_SAMPLE_URL}og\\.jpg"`), rel);
    }
    for (const name of ['property="og:image:alt"', 'name="twitter:image:alt"']) {
      assert.match(text, new RegExp(`${name}\\s+content="[^"]{20,}"`), rel);
    }
    assert.match(text, /property="og:image:width" content="1200"/, rel);
    assert.match(text, /property="og:image:height" content="630"/, rel);
  }
});
