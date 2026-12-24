import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createSaver, readStartKey } from "./start-key.mjs";

const isOpen = () => true;
/** @param {{ ok: boolean, apiKey?: string, from?: string, message?: string } | undefined} answer */
const load = (answer) => async () => answer;

test("a screen that is left while the key is read gets no key, so its camera stays off", async () => {
  let open = true;
  /** @type {(answer: { ok: boolean, apiKey: string }) => void} */
  let answer = () => undefined;
  const read = readStartKey({ typed: "", load: () => new Promise((resolve) => (answer = resolve)), isOpen: () => open });
  open = false;
  answer({ ok: true, apiKey: "key" });
  assert.deepEqual(await read, { apiKey: "", problem: "closed", from: "" });
  assert.equal((await readStartKey({ typed: "typed", load: load(undefined), isOpen: () => false })).problem, "closed");
});

test("every way the key can be missing has its own name, and a failed call is not left unhandled", async () => {
  const from = (/** @type {Parameters<typeof load>[0]} */ answer) => readStartKey({ typed: " ", load: load(answer), isOpen });
  assert.deepEqual(await from({ ok: true, apiKey: " key ", from: "env" }), { apiKey: "key", problem: "", from: "env" });
  assert.equal((await from({ ok: true, apiKey: "" })).problem, "key-missing");
  assert.equal((await from({ ok: false, message: "consent-required" })).problem, "consent-required");
  assert.equal((await from({ ok: false, message: "key-unreadable" })).problem, "key-unreadable");
  assert.equal((await from(undefined)).problem, "key-unreadable");
  const broken = () => Promise.reject(new Error("no answer"));
  assert.equal((await readStartKey({ typed: "", load: broken, isOpen })).problem, "key-unreadable");
  assert.equal((await readStartKey({ typed: "typed", load: broken, isOpen })).apiKey, "typed");
});

test("every camera screen asks if it is still open before the camera starts", () => {
  for (const name of ["three-cups", "live-mirror", "practice-screen", "self-test-screen", "camera-test"]) {
    const screen = readFileSync(new URL(`../components/kindib/${name}.tsx`, import.meta.url), "utf8");
    const start = screen.slice(screen.indexOf("await readStartKey("), screen.indexOf("await session.start("));
    assert.match(start, /problem === "closed"\) return;/, name);
    // Stopping the last camera takes time too, so it is asked again after that.
    assert.match(start, /current\?\.stop\(\);[^]*if \(!(isOpen\(\)|openRef\.current)\) return;[^]*createFaceSession\(/, name);
  }
});

test("a double-click opens one save window, and a failed save is an answer", async () => {
  let opened = 0;
  /** @type {(answer: { ok: boolean }) => void} */
  let close = () => undefined;
  const save = createSaver(() => {
    opened += 1;
    return new Promise((resolve) => (close = resolve));
  });
  const first = save({});
  assert.equal(await save({}), null);
  close({ ok: true });
  assert.deepEqual(await first, { ok: true });
  assert.equal(opened, 1);
  const failing = createSaver(() => Promise.reject(new Error("gone")));
  assert.deepEqual(await failing({}), { ok: false, message: "not-saved" });
  assert.deepEqual(await failing({}), { ok: false, message: "not-saved" });
});
