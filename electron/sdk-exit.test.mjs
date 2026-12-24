import assert from "node:assert/strict";
import test from "node:test";
import { quitAfter, trackSessions } from "./sdk-exit.mjs";

/** @param {(session: any) => any} destroy */
function fakeSdk(destroy) {
  return class {
    start() {
      return "started";
    }
    destroy() {
      return destroy(this);
    }
  };
}

test("quitting waits until a running session has closed", async () => {
  let closed = false;
  const Sdk = fakeSdk(
    () =>
      new Promise((resolve) =>
        setTimeout(() => {
          closed = true;
          resolve(undefined);
        }, 40),
      ),
  );
  const sessions = trackSessions(Sdk);
  assert.equal(new Sdk().start(), "started");
  assert.equal(sessions.count(), 1);
  assert.equal(await sessions.closeAll(), true);
  assert.equal(closed, true);
  assert.equal(sessions.count(), 0);
});

test("a session still closing is waited for, and a closed one is forgotten", async () => {
  /** @type {(value?: unknown) => void} */
  let finish = () => {};
  const teardown = new Promise((resolve) => (finish = resolve));
  const Sdk = fakeSdk(() => teardown);
  const sessions = trackSessions(Sdk);
  const session = new Sdk();
  session.start();
  session.destroy();
  assert.equal(sessions.count(), 1);
  setTimeout(finish, 20);
  assert.equal(await sessions.closeAll(), true);
  assert.equal(sessions.count(), 0);
});

test("a session that never closes or throws cannot keep the app open", async () => {
  const Stuck = fakeSdk(() => new Promise(() => {}));
  const stuck = trackSessions(Stuck);
  new Stuck().start();
  assert.equal(await stuck.closeAll(30), false);

  const Broken = fakeSdk(() => {
    throw new Error("native failure");
  });
  const broken = trackSessions(Broken);
  new Broken().start();
  assert.equal(await broken.closeAll(30), true);
});

test("a second quit waits for the cleanup too, and the app leaves once", async () => {
  /** @type {(value?: unknown) => void} */
  let finish = () => {};
  let cleanups = 0;
  let quits = 0;
  const held = () => {
    let stopped = false;
    hold({ preventDefault: () => (stopped = true) });
    return stopped;
  };
  const hold = quitAfter(
    () => {
      cleanups += 1;
      return new Promise((resolve) => (finish = resolve));
    },
    () => {
      quits += 1;
    },
  );
  assert.equal(held(), true);
  assert.equal(held(), true);
  assert.deepEqual([cleanups, quits], [1, 0]);
  finish();
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(quits, 1);
  assert.equal(held(), false);
  assert.equal(cleanups, 1);
});

test("a cleanup that fails still lets the app leave", async () => {
  let quits = 0;
  const hold = quitAfter(() => Promise.reject(new Error("no")), () => {
    quits += 1;
  });
  hold({ preventDefault() {} });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(quits, 1);
});
