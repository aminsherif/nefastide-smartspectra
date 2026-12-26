import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { PAGE_PORT, resolveStaticPath, startStaticServer } from "./static-server.mjs";

test("static paths cannot leave the bundle folder", () => {
  const root = path.join(tmpdir(), "kindib-static-root");
  assert.equal(resolveStaticPath(root, "/"), path.resolve(root, "index.html"));
  assert.equal(resolveStaticPath(root, "/assets/app.js"), path.resolve(root, "assets/app.js"));
  assert.equal(resolveStaticPath(root, "/../.env"), null);
  assert.equal(resolveStaticPath(root, "/%2e%2e/package.json"), null);
  assert.equal(resolveStaticPath(root, "/assets/%2e%2e/%2e%2e/etc/passwd"), null);
});

test("the desktop server answers from the built folder on loopback", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "kindib-static-"));
  writeFileSync(
    path.join(root, "index.html"),
    "<!doctype html><title>Kindib</title><p>placeholder</p>",
  );
  const server = await startStaticServer(root);
  try {
    assert.match(server.origin, /^http:\/\/127\.0\.0\.1:\d+$/);
    const response = await fetch(server.origin);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /placeholder/);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.equal(response.headers.get("x-frame-options"), "DENY");
    assert.equal(
      response.headers.get("permissions-policy"),
      "camera=(self), microphone=(), geolocation=()",
    );
    assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin");
    assert.equal(response.headers.get("cache-control"), "no-store");
    const blocked = await new Promise((resolve, reject) => {
      const url = new URL(server.origin);
      const req = http.request(
        { hostname: "127.0.0.1", port: url.port, path: "/%2e%2e/package.json" },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      );
      req.on("error", reject);
      req.end();
    });
    assert.equal(blocked, 400);
    const missing = await fetch(`${server.origin}/assets/missing.js`);
    assert.equal(missing.status, 404);
    assert.equal((await missing.text()).includes("placeholder"), false);
    const route = await fetch(`${server.origin}/practice`);
    assert.equal(route.status, 200);
    assert.match(await route.text(), /placeholder/);
  } finally {
    await server.close();
  }
});

test("the page gets the same address each time, and another one only when that is taken", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "kindib-port-"));
  writeFileSync(path.join(root, "index.html"), "placeholder");
  // Any free port, so that a Kindib that is open during the tests does no harm.
  const probe = await startStaticServer(root);
  const port = Number(new URL(probe.origin).port);
  await probe.close();
  const first = await startStaticServer(root, port);
  const second = await startStaticServer(root, port);
  try {
    assert.equal(first.origin, `http://127.0.0.1:${port}`);
    assert.notEqual(second.origin, first.origin);
    assert.equal((await fetch(second.origin)).status, 200);
  } finally {
    await first.close();
    await second.close();
    rmSync(root, { recursive: true, force: true });
  }
  // Windows gives out the ports from 49152 by itself.
  assert.ok(PAGE_PORT > 1024 && PAGE_PORT < 49152);
});
