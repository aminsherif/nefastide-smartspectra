// @ts-check
import fs from "node:fs";
import path from "node:path";
import { cleanKey } from "../src/saved-key.mjs";

/** Notepad adds .txt to the name without showing it. */
const FILES = [".env", ".env.txt"];

/**
 * Windows PowerShell 5 writes UTF-16 when a line is sent to a file with ">".
 * @param {Buffer} data
 */
export function envText(data) {
  const wide = (data[0] === 0xff && data[1] === 0xfe) || (data.length > 1 && data[1] === 0);
  return data.toString(wide ? "utf16le" : "utf8");
}

/** @param {string} text */
export function envKey(text) {
  for (const line of text.split(/\r?\n/)) {
    const found = /^[\s\uFEFF]*(?:export\s+)?SMARTSPECTRA_API_KEY\s*=(.*)$/.exec(line);
    const key = cleanKey(found?.[1]);
    if (key) return key;
  }
  return "";
}

/**
 * The key from the file, read again at every camera start. A key that was
 * corrected in the file works without closing the app.
 * @param {string} folder
 */
export function readEnvKey(folder) {
  for (const name of FILES) {
    try {
      const key = envKey(envText(fs.readFileSync(path.join(folder, name))));
      if (key) return key;
    } catch {
      /* not there */
    }
  }
  return "";
}
