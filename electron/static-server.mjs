// @ts-check
import { createReadStream, existsSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { CAMERA_PERMISSIONS_POLICY } from "./page-guard.mjs";

const GUARD_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": CAMERA_PERMISSIONS_POLICY,
  "Cross-Origin-Resource-Policy": "same-origin",
};

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
};

/**
 * Resolve a URL path inside root, or null when it escapes the folder.
 * @param {string} rootDir
 * @param {string} requestPath
 */
export function resolveStaticPath(rootDir, requestPath) {
  const root = path.resolve(rootDir);
  let pathname = "/";
  try {
    pathname = decodeURIComponent(String(requestPath || "/").split("?")[0] || "/");
  } catch {
    return null;
  }
  if (pathname.includes("\0")) return null;
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  if (!relative || relative.split("/").includes("..")) return null;
  const file = path.resolve(root, relative);
  if (file !== root && !file.startsWith(root + path.sep)) return null;
  return file;
}

/**
 * The page keeps the camera choice, the theme and the switches under its own address, so the
 * address should be the same every time. It is below the ports Windows hands out by itself.
 */
export const PAGE_PORT = 43117;

/**
 * Uses `port` when it is free, and any other one when it is not.
 * @param {string} rootDir
 * @param {number} [port]
 * @returns {Promise<{ origin: string, close: () => Promise<void> }>}
 */
export function startStaticServer(rootDir, port = 0) {
  const root = path.resolve(rootDir);
  const server = http.createServer((req, res) => {
    const file = resolveStaticPath(root, req.url || "/");
    const send = (status, body, type = "text/plain; charset=utf-8") => {
      res.writeHead(status, {
        "Content-Type": type,
        ...GUARD_HEADERS,
      });
      res.end(body);
    };
    if (!file) {
      send(400, "Bad path");
      return;
    }
    let target = file;
    const requestedExt = path.extname(file);
    if (!existsSync(target) || statSync(target).isDirectory()) {
      if (requestedExt) {
        send(404, "Missing file");
        return;
      }
      target = path.join(root, "index.html");
    }
    if (!existsSync(target) || statSync(target).isDirectory()) {
      send(404, "Missing page");
      return;
    }
    const type = TYPES[path.extname(target).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": type,
      ...GUARD_HEADERS,
    });
    createReadStream(target).pipe(res);
  });
  return new Promise((resolve, reject) => {
    let next = port;
    server.on("error", (error) => {
      // Taken, or kept by Windows. The choices are then asked for again, and everything else works.
      if (next === 0 || server.listening) return reject(error);
      next = 0;
      server.listen(0, "127.0.0.1");
    });
    server.listen(next, "127.0.0.1");
    server.once("listening", () => {
      const address = server.address();
      const used = address && typeof address === "object" ? address.port : 0;
      resolve({
        origin: `http://127.0.0.1:${used}`,
        close: () =>
          new Promise((done) => {
            server.close(() => done());
            // A connection the page left open must not hold up the exit.
            server.closeAllConnections();
          }),
      });
    });
  });
}
