import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { SELF_TEST_FORMAT } from "../src/self-test/score.mjs";
import { applySaveKey, pickSessionKey, removeKeyFile, saveDialogTitle, writeKeyFile } from "./save-choice.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test("saving with remember off never clears a saved key", () => {
  let cleared = 0;
  let saved = 0;
  /** @type {{ ok: boolean, hasSavedKey?: boolean, message?: string }} */
  let stored = { ok: true, hasSavedKey: true };
  const vault = {
    hasSavedKey: () => stored.hasSavedKey === true,
    clearKey: () => {
      cleared += 1;
      stored = { ok: true, hasSavedKey: false };
      return stored;
    },
    saveKey: (apiKey) => {
      saved += 1;
      stored = { ok: true, hasSavedKey: apiKey.trim().length > 0 };
      return stored;
    },
  };
  const session = applySaveKey({ apiKey: "session-only", remember: false }, vault);
  assert.equal(cleared, 0);
  assert.equal(saved, 0);
  assert.deepEqual(session, { ok: true, hasSavedKey: true, remembered: false });
  const omitted = applySaveKey({ apiKey: "session-only" }, vault);
  assert.equal(cleared, 0);
  assert.deepEqual(omitted, { ok: true, hasSavedKey: true, remembered: false });
  const remembered = applySaveKey({ apiKey: "stored-key", remember: true }, vault);
  assert.equal(saved, 1);
  assert.equal(cleared, 0);
  assert.equal(remembered.hasSavedKey, true);
  assert.equal("remembered" in remembered, false);
});

test("the save dialog title follows the export format", () => {
  assert.equal(saveDialogTitle({ format: "kindib-sample-v1" }), "Save sample");
  assert.equal(saveDialogTitle({ format: SELF_TEST_FORMAT }), "Save self test");
  assert.equal(saveDialogTitle({ format: "kindib-camera-test-v1" }), "Save camera test");
  assert.equal(saveDialogTitle({ format: "kindib-three-cups-v1" }), "Save run report");
  assert.equal(saveDialogTitle(null), "Save camera test");
  const main = readFileSync(join(root, "electron/main.mjs"), "utf8");
  assert.match(main, /applySaveKey/);
  assert.match(main, /saveDialogTitle/);
  assert.equal(main.includes('if (body.remember !== true) return clearKey()'), false);
  assert.equal(main.includes('title: "Save camera test"'), false);
});

test("a key is reported as removed only when its file is gone", () => {
  /** @param {string} code */
  const failWith = (code) => () => {
    throw Object.assign(new Error(code), { code });
  };
  const gone = { ok: true, hasSavedKey: false };
  assert.deepEqual(removeKeyFile(() => {}), gone);
  assert.deepEqual(removeKeyFile(failWith("ENOENT")), gone);
  for (const code of ["EPERM", "EBUSY", "EACCES"]) {
    assert.deepEqual(removeKeyFile(failWith(code)), { ok: false, hasSavedKey: true, message: "key-not-removed" }, code);
  }
});

test("a key that cannot be written is not reported as saved, and the old one stays", () => {
  let disk = "old";
  let beside = "";
  const steps = {
    encrypt: () => new Uint8Array([1]),
    write: () => {
      beside = "new";
    },
    replace: () => {
      disk = beside;
      beside = "";
    },
    discard: () => {
      beside = "";
    },
  };
  const fail = () => {
    throw new Error("ENOSPC");
  };
  assert.deepEqual(writeKeyFile({ ...steps, encrypt: fail }), { ok: false, message: "key-store-unavailable" });
  for (const broken of [{ write: fail }, { replace: fail }, { write: fail, discard: fail }]) {
    assert.deepEqual(writeKeyFile({ ...steps, ...broken }), { ok: false, message: "key-not-saved" });
    assert.equal(disk, "old");
    assert.equal(beside, "");
  }
  assert.deepEqual(writeKeyFile(steps), { ok: true, hasSavedKey: true });
  assert.equal(disk, "new");
});

test("a saved key that cannot be decrypted is named, unless .env has a key", () => {
  assert.deepEqual(pickSessionKey({ saved: "", hasSavedKey: true, envKey: "" }), { ok: false, apiKey: "", message: "key-unreadable" });
  assert.deepEqual(pickSessionKey({ saved: "", hasSavedKey: true, envKey: "env" }), { ok: true, apiKey: "env", from: "env" });
  assert.deepEqual(pickSessionKey({ saved: "saved", hasSavedKey: true, envKey: "env" }), { ok: true, apiKey: "saved", from: "saved" });
  assert.deepEqual(pickSessionKey({ saved: "", hasSavedKey: false, envKey: "" }), { ok: true, apiKey: "", from: "" });
});
