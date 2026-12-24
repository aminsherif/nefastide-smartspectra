import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { cleanKey } from "../src/saved-key.mjs";
import { envKey, readEnvKey } from "./load-env.mjs";

test("the key is found in every way Windows tends to write the file", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "kindib-env-"));
  const line = "# Presage\r\nSMARTSPECTRA_API_KEY=abc123\r\n";
  try {
    assert.equal(readEnvKey(folder), "");
    for (const data of [Buffer.from(line), Buffer.from(`\uFEFF${line}`), Buffer.from(`\uFEFF${line}`, "utf16le"), Buffer.from(line, "utf16le")]) {
      writeFileSync(path.join(folder, ".env"), data);
      assert.equal(readEnvKey(folder), "abc123");
    }
    // The example file copied but left blank, and the real one saved by Notepad as .env.txt.
    writeFileSync(path.join(folder, ".env"), "SMARTSPECTRA_API_KEY=\n");
    assert.equal(readEnvKey(folder), "");
    writeFileSync(path.join(folder, ".env.txt"), "SMARTSPECTRA_API_KEY=second");
    assert.equal(readEnvKey(folder), "second");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("a pasted key loses its line, its quotes and its spaces, and nothing else", () => {
  for (const text of ["k-1_A=", " k-1_A= \n", '"k-1_A="', "SMARTSPECTRA_API_KEY=k-1_A=", "SMARTSPECTRA_API_KEY = 'k-1_A='"]) {
    assert.equal(cleanKey(text), "k-1_A=", text);
  }
  assert.equal(cleanKey(undefined), "");
  assert.equal(envKey("#SMARTSPECTRA_API_KEY=off\nOTHER=1"), "");
});
