import assert from "node:assert/strict";
import test from "node:test";
import { CAMERA_PERMISSIONS_POLICY, allowPagePermission } from "./page-guard.mjs";

const origin = "http://127.0.0.1:4311";

test("camera permission is limited to our loopback page and video", () => {
  assert.equal(
    allowPagePermission({
      permission: "media",
      origin,
      requestingUrl: `${origin}/`,
      mediaTypes: ["video"],
      isMainFrame: true,
    }),
    true,
  );
  assert.equal(
    allowPagePermission({
      permission: "media",
      origin,
      requestingUrl: `${origin}/index.html`,
    }),
    true,
  );
  assert.equal(
    allowPagePermission({
      permission: "media",
      origin,
      requestingUrl: `${origin}/`,
      mediaTypes: ["video", "audio"],
    }),
    false,
  );
  assert.equal(
    allowPagePermission({
      permission: "media",
      origin,
      requestingUrl: `${origin}/`,
      mediaType: "audio",
    }),
    false,
  );
  assert.equal(
    allowPagePermission({
      permission: "media",
      origin: "http://127.0.0.1:9",
      requestingUrl: `${origin}/`,
      mediaTypes: ["video"],
    }),
    false,
  );
  assert.equal(
    allowPagePermission({
      permission: "media",
      origin: "file://",
      requestingUrl: "file:///tmp/index.html",
    }),
    false,
  );
  assert.equal(
    allowPagePermission({
      permission: "geolocation",
      origin,
      requestingUrl: `${origin}/`,
    }),
    false,
  );
  assert.equal(
    allowPagePermission({
      permission: "media",
      origin,
      requestingUrl: `${origin}/`,
      isMainFrame: false,
    }),
    false,
  );
  assert.equal(CAMERA_PERMISSIONS_POLICY, "camera=(self), microphone=(), geolocation=()");
});
