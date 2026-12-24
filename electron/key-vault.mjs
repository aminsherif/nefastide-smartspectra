// @ts-check
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { app, safeStorage } from "electron";

function keyFile() {
  return path.join(app.getPath("userData"), "kindib-key.bin");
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
 * @param {string} apiKey
 */
export function saveKey(apiKey) {
  const trimmed = typeof apiKey === "string" ? apiKey.trim() : "";
  if (!trimmed) return clearKey();
  if (!encryptionAvailable()) return { ok: false, message: "key-store-unavailable" };
  try {
    writeFileSync(keyFile(), safeStorage.encryptString(trimmed));
    return { ok: true, hasSavedKey: true };
  } catch {
    return { ok: false, message: "key-store-unavailable" };
  }
}

export function clearKey() {
  try {
    if (existsSync(keyFile())) unlinkSync(keyFile());
  } catch {
    /* already gone */
  }
  return { ok: true, hasSavedKey: false };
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
