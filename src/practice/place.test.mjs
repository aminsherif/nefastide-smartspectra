// @ts-check
import assert from "node:assert/strict";
import test from "node:test";
import { cardsFor } from "./cards.mjs";
import { createCardPlace } from "./place.mjs";

const [first, second] = cardsFor("ASL");

test("a camera restart in a round goes back to the same card", () => {
  const place = createCardPlace();
  assert.equal(place.resume(), null);
  place.begin(second);
  assert.deepEqual(place.resume(), { card: second, show: "round" });
  // A second failure while the camera opens changes nothing.
  assert.deepEqual(place.resume(), { card: second, show: "round" });
});

test("a result that was on the screen comes back, and a new calibration signs the card again", () => {
  const place = createCardPlace();
  place.begin(first);
  place.finish();
  assert.deepEqual(place.resume(), { card: first, show: "result" });
  place.recalibrated();
  assert.deepEqual(place.resume(), { card: first, show: "round" });
  place.finish();
  place.begin(second);
  assert.deepEqual(place.resume(), { card: second, show: "round" });
});

test("on the card list there is no card to go back to", () => {
  const place = createCardPlace();
  place.begin(first);
  place.finish();
  place.leave();
  place.finish();
  assert.equal(place.resume(), null);
});
