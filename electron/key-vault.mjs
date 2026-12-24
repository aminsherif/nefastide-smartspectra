// @ts-check
import { existsSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { app, safeStorage } from "electron";
import { cleanKey } from "../src/saved-key.mjs";
import { removeKeyFile, writeKeyFile } from "./save-choice.mjs";

function keyFile() {
  return path.join(app.getPath("userData"), "kindib-key.bin");
}

/** Holds a new key only until it takes the place of the saved one. */
function newKeyFile() {
  return `${keyFile()}.new`;
}

function encryptionAvailable() {
  try {
    return (
      typeof safeStorage?.isEncryptionAvailable === "function" &&
      safeStorage.isEncryptionAvailable()
    );
  } catch {
    return false;
  }
}

export function hasSavedKey() {
  try {
    return existsSync(keyFile());
  } catch {
    return false;
  }
}

/**
 * Encrypt the key in the desktop vault. Never returns the plaintext.
 * An empty key is refused. Only Remove saved key deletes the file.
 * @param {string} apiKey
 */
export function saveKey(apiKey) {
  const trimmed = cleanKey(apiKey);
  if (!trimmed) return { ok: false, message: "key-missing" };
  if (!encryptionAvailable()) return { ok: false, message: "key-store-unavailable" };
  return writeKeyFile({
    encrypt: () => safeStorage.encryptString(trimmed),
    write: (data) => writeFileSync(newKeyFile(), data),
    replace: () => renameSync(newKeyFile(), keyFile()),
    discard: () => rmSync(newKeyFile(), { force: true }),
  });
}

export function clearKey() {
  return removeKeyFile(() => {
    rmSync(newKeyFile(), { force: true });
    unlinkSync(keyFile());
  });
}

/**
 * Main process only. After the agreement, `kindib:session-key` passes the key to
 * this app's own page, because the SDK's renderer needs it to start a session.
 */
export function readSavedKey() {
  if (!hasSavedKey() || !encryptionAvailable()) return "";
  try {
    const plain = safeStorage.decryptString(readFileSync(keyFile()));
    return typeof plain === "string" ? plain.trim() : "";
  } catch {
    return "";
  }
}
