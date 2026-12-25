/**
 * A stand-in for the native SmartSpectra library, for checking the app without a key or a real face.
 * It is not SmartSpectra and proves nothing about SmartSpectra. Only the library itself is replaced:
 * the window, both preloads and every frame copy stay the real ones.
 *
 * It keeps one frame at a time, as the real one does. A frame that comes while it is busy is
 * dropped and reported as not sent through.
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { Metrics } = require("@smartspectra/node-sdk/messages");

/**
 * @typedef {{
 *   workMs: number,
 *   startMs?: number,
 *   code?: number,
 *   silent?: boolean,
 *   stopAfterMs?: number,
 *   points: (atMs: number) => { x: number, y: number }[] | null,
 * }} Plan
 * `workMs` is how long one frame keeps it busy. 72 gives between 10 and 15 readings a second.
 * `stopAfterMs` ends the session with Error 14 after that long, and `silent` never answers.
 * The plan is read again for every frame, so a script can change it while the app runs.
 */

/** @param {{ prototype: any }} Sdk @param {Plan} plan */
export function standIn(Sdk, plan) {
  const seen = { offered: 0, taken: 0, sessions: 0, metrics: /** @type {number[]} */ ([]) };
  Sdk.prototype.start = function () {
    const session = { on: true, busyUntil: 0, startedAt: Date.now(), running: false };
    this.madeUp = session;
    seen.sessions += 1;
    seen.metrics = this._options.requestedMetrics;
    this._emit("processingStatus", 2);
    if (plan.silent) return;
    setTimeout(() => {
      if (!session.on) return;
      session.running = true;
      session.startedAt = Date.now();
      this._emit("processingStatus", 3);
    }, plan.startMs ?? 300);
  };
  Sdk.prototype.sendFrame = function (_buffer, _width, _height, _stride, _format, timestampUs) {
    const session = this.madeUp;
    if (!session?.running) return true;
    const now = Date.now();
    seen.offered += 1;
    if (now < session.busyUntil) {
      this._emit("frameSentThrough", false, timestampUs);
      return true;
    }
    // Some pictures take longer than others.
    const workMs = plan.workMs * (0.7 + Math.random() * 0.6);
    session.busyUntil = now + workMs;
    seen.taken += 1;
    this._emit("frameSentThrough", true, timestampUs);
    const at = now - session.startedAt;
    setTimeout(() => {
      if (!session.on) return;
      const points = plan.points(at);
      this._emit("validationStatus", plan.code ?? (points ? 0 : 1), timestampUs, "");
      const landmarks = points ? [{ value: points, stable: true, reset: false, timestamp: timestampUs }] : [];
      this._emit("metrics", Buffer.from(Metrics.encode({ face: { landmarks } }).finish()), timestampUs);
      if (plan.stopAfterMs != null && at >= plan.stopAfterMs) {
        session.on = false;
        session.running = false;
        this._emit("error", 14, "", true);
      }
    }, Math.max(0, workMs - 2));
    return true;
  };
  const end = function () {
    if (this.madeUp) this.madeUp.on = this.madeUp.running = false;
    return Promise.resolve();
  };
  Sdk.prototype.stopAsync = end;
  Sdk.prototype.destroy = end;
  return seen;
}
