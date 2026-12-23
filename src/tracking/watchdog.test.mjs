import assert from "node:assert/strict";
import test from "node:test";
import { freshCardScore, practiceOutcome, roundElapsed, startRoundClock } from "./guard.mjs";
import {
  applyRoundTracking,
  armWatch,
  nextRoundClock,
  observeReading,
  tickWatch,
} from "./watchdog.mjs";

test("total silence blocks at 500 ms", () => {
  const watch = armWatch(0);
  const early = tickWatch(watch, 499);
  assert.equal(early.fed, false);
  assert.equal(early.watch.status, "ok");
  const due = tickWatch(early.watch, 500);
  assert.equal(due.fed, true);
  assert.equal(due.watch.status, "blocked");
  assert.match(due.watch.reason, /lost the face/i);
  const later = tickWatch(due.watch, 800);
  assert.equal(later.watch.status, "blocked");
});

test("a usable reading recovers 500 ms after silence", () => {
  let watch = armWatch(0);
  watch = tickWatch(watch, 500).watch;
  assert.equal(watch.status, "blocked");
  let step = observeReading(watch, 500, { usable: true, code: 0 });
  assert.equal(step.watch.status, "blocked");
  const mid = tickWatch(step.watch, 999);
  assert.equal(mid.fed, false);
  assert.equal(mid.watch.status, "blocked");
  step = observeReading(mid.watch, 1000, { usable: true, code: 0 });
  assert.equal(step.watch.status, "ok");
  assert.equal(step.watch.reason, "");
});

test("a countdown block stays scorable and then restarts", () => {
  const blocked = {
    status: "blocked",
    reason: "I lost the face. Look at the camera.",
  };
  let effect = applyRoundTracking("count", freshCardScore(), blocked, false);
  assert.equal(effect.score.notScored, false);
  assert.equal(effect.blocked, true);
  assert.equal(effect.restartCountdown, false);
  assert.equal(practiceOutcome(effect.score).counted, "open");
  let clock = startRoundClock(0);
  clock = nextRoundClock(clock, 1000, true, false);
  assert.equal(roundElapsed(clock, 1600), 1000);
  effect = applyRoundTracking("count", effect.score, { status: "ok", reason: "" }, true);
  assert.equal(effect.restartCountdown, true);
  assert.equal(effect.score.notScored, false);
  clock = nextRoundClock(clock, 1600, false, true);
  assert.equal(roundElapsed(clock, 1600), 0);
  assert.equal(roundElapsed(clock, 1800), 200);
  const signed = applyRoundTracking("sign", freshCardScore(), blocked, false);
  assert.equal(signed.score.notScored, true);
  assert.equal(practiceOutcome(signed.score).counted, "not scored");
  assert.equal(signed.score.reason, blocked.reason);
});
