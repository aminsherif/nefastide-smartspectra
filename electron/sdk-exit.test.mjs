import assert from "node:assert/strict";
import test from "node:test";
import { trackSessions } from "./sdk-exit.mjs";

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
