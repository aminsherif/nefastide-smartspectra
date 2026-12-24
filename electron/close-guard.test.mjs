import assert from "node:assert/strict";
import test from "node:test";
import { CLOSE_QUESTION, createCloseGuard } from "./close-guard.mjs";

const settle = () => new Promise((resolve) => setImmediate(resolve));

/** @param {(() => Promise<boolean>)} ask */
function desk(ask) {
  const seen = { asked: 0, stopped: 0, went: 0 };
  const guard = createCloseGuard({
    ask: () => {
      seen.asked += 1;
      return ask();
    },
  });
  const close = () => guard.hold({ preventDefault: () => (seen.stopped += 1) }, () => (seen.went += 1));
  return { guard, seen, close };
}

test("nothing to lose, no question", () => {
  const { guard, seen, close } = desk(async () => false);
  assert.equal(close(), false);
  guard.setUnsaved(true);
  guard.setUnsaved(false);
  assert.equal(close(), false);
  assert.deepEqual(seen, { asked: 0, stopped: 0, went: 0 });
});

test("an unsaved run is asked about, going back keeps it, and the next close asks again", async () => {
  let reply = false;
  const { guard, seen, close } = desk(async () => reply);
  guard.setUnsaved(true);
  assert.equal(close(), true);
  await settle();
  assert.deepEqual(seen, { asked: 1, stopped: 1, went: 0 });
  reply = true;
  assert.equal(close(), true);
  await settle();
  assert.deepEqual(seen, { asked: 2, stopped: 2, went: 1 });
  // The close that follows the answer goes through, and so does the quit after it.
  assert.equal(close(), false);
  assert.equal(close(), false);
});

test("the question can never trap the app", async () => {
  const silent = desk(() => new Promise(() => undefined));
  silent.guard.setUnsaved(true);
  assert.equal(silent.close(), true);
  assert.equal(silent.close(), false);

  const broken = desk(() => Promise.reject(new Error("no window")));
  broken.guard.setUnsaved(true);
  assert.equal(broken.close(), true);
  await settle();
  assert.equal(broken.seen.went, 1);

  const shutdown = desk(async () => false);
  shutdown.guard.setUnsaved(true);
  shutdown.guard.letGo();
  assert.equal(shutdown.close(), false);
});

test("an answer that comes after the window is gone does nothing", async () => {
  /** @type {(value: boolean) => void} */
  let answer = () => undefined;
  const { guard, seen, close } = desk(() => new Promise((resolve) => (answer = resolve)));
  guard.setUnsaved(true);
  close();
  guard.reset();
  answer(true);
  await settle();
  assert.equal(seen.went, 0);
  assert.equal(close(), false);
});

test("the safe answer is first, and Esc picks it", () => {
  assert.equal(CLOSE_QUESTION.buttons[CLOSE_QUESTION.defaultId], "Go back");
  assert.equal(CLOSE_QUESTION.cancelId, CLOSE_QUESTION.defaultId);
  assert.match(CLOSE_QUESTION.detail, /Save run report/);
});
