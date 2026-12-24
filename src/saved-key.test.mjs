import assert from "node:assert/strict";
import test from "node:test";
import { KEY_BLANK, KEY_NOT_ENCRYPTED, KEY_NOT_SAVED, KEY_SAVED, KEY_SESSION, requestSaveKey } from "./saved-key.mjs";

const typed = { apiKey: "typed-key", remember: true };

test("a save that fails in any way is said in words, and never as saved", async () => {
  /** @type {(() => any)[]} */
  const failures = [
    () => Promise.reject(new Error("No handler registered for 'kindib:save-key'")),
    () => {
      throw new Error("the bridge is gone");
    },
    () => Promise.resolve(undefined),
    () => Promise.resolve({ ok: false, message: "key-not-saved" }),
    () => Promise.resolve({ ok: false, message: "rejected" }),
    () => Promise.resolve({ ok: true }),
    () => Promise.resolve({ ok: true, hasSavedKey: false }),
  ];
  for (const send of failures) assert.deepEqual(await requestSaveKey(typed, send), { note: KEY_NOT_SAVED, stored: false });
  const locked = await requestSaveKey(typed, async () => ({ ok: false, message: "key-store-unavailable" }));
  assert.deepEqual(locked, { note: KEY_NOT_ENCRYPTED, stored: false });
  assert.deepEqual(await requestSaveKey({ ...typed, remember: false }, failures[0]), { note: KEY_NOT_SAVED, stored: false });
});

test("a kept key and a key for this session are told apart", async () => {
  assert.deepEqual(await requestSaveKey(typed, async () => ({ ok: true, hasSavedKey: true })), { note: KEY_SAVED, stored: true, hasSavedKey: true });
  assert.deepEqual(await requestSaveKey({ ...typed, remember: false }, async () => ({ ok: true, hasSavedKey: true })), {
    note: KEY_SESSION,
    stored: false,
    hasSavedKey: true,
  });
});

test("an empty box saves nothing and asks the desktop side for nothing", async () => {
  let asked = 0;
  for (const remember of [true, false]) {
    const answer = await requestSaveKey({ apiKey: "  ", remember }, async () => {
      asked += 1;
      return { ok: true, hasSavedKey: false };
    });
    assert.deepEqual(answer, { note: KEY_BLANK, stored: false });
  }
  assert.equal(asked, 0);
});
