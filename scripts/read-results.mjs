// @ts-check
/**
 * Reads the files saved by Camera test and Three Cups and says in plain words
 * what went wrong and which number or file to look at. It only reads. It never
 * changes a number, and it never says a pass mark should be lower.
 *
 *   node scripts/read-results.mjs              the newest files in Documents and Downloads
 *   node scripts/read-results.mjs FILE FILE    these files
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MIN_AVERAGE_FPS, MIN_BROW_LOWER_PCT, MIN_BROW_RAISE_PCT, onlyTheFrown } from "../src/camera/brow-test.mjs";
import { EXPECTED_POINTS, pointFaults } from "../src/camera/point-check.mjs";
import { RUN_REPORT_FORMAT } from "../src/cups/run-report.mjs";
import { NODS_NEEDED, NOD_DOWN, NOD_SPAN } from "../src/face-engine/nod.mjs";
import { ENTER_FRAC, HOLD_MS, MAX_CHIN_UP, METER_SPAN, MIN_FROWN_GAP, MIN_PHASE_SAMPLES, MIN_SEPARATION } from "../src/face-engine/engine.mjs";
import { raiseWithoutLid } from "../src/face-engine/geometry.mjs";
import { FINE_EYES, eyesNarrow } from "../src/face-engine/steady.mjs";
import { slowSide } from "../src/camera/speed.mjs";
import { FASTER_COMPUTER, describeCameraFailure, fasterCamera } from "../src/tracking/failures.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

/** @typedef {{ what: string, act: string, look: string }} Finding */
/** @typedef {{ title: string, good: string[], findings: Finding[] }} Explained */

/** The line where a number is set, so it can be opened at once. @param {string} file @param {string} name */
function at(file, name) {
  const lines = readFileSync(join(root, file), "utf8").split("\n");
  const line = lines.findIndex((text) => new RegExp(`(const|function) ${name}\\b`).test(text));
  return `${name} in ${file}${line < 0 ? "" : `, line ${line + 1}`}`;
}

/** @param {unknown} value */
const num = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
/** @param {unknown} value @returns {any[]} */
const list = (value) => (Array.isArray(value) ? value : []);
/** @param {number[]} values */
const middle = (values) => (values.length === 0 ? null : values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)]);
/** @param {number} value */
const pct = (value) => `${value.toFixed(1)}%`;

/**
 * Simple ways a list can be numbered differently, tried on the saved map.
 * @param {any} map
 */
function otherNumbering(map) {
  const points = list(map?.neutral?.points).map((point) => (Array.isArray(point) ? { x: point[0], y: point[1] } : null));
  const size = { width: num(map?.width) ?? 640, height: num(map?.height) ?? 480 };
  const count = points.length;
  if (count === 0) return "";
  const fits = (/** @type {(index: number) => number} */ from) =>
    pointFaults(points.map((_, index) => points[from(index)] ?? null), size).length === 0;
  if (fits((index) => index)) return "The saved map itself fits a face, so the wrong points were only there for a moment.";
  if (fits((index) => count - 1 - index)) return `The list runs backwards: point n is number ${count - 1} minus n.`;
  for (let shift = 1; shift <= 60; shift += 1) {
    for (const step of [shift, -shift]) {
      if (fits((index) => index + step)) return `Every number is off by ${shift}: use n ${step > 0 ? "plus" : "minus"} ${shift}.`;
    }
  }
  return "It is not a simple shift. The brows are the points that move most between the three faces in the map.";
}

/** @param {any} check @param {any} [map] @returns {Finding[]} */
function pointFindings(check, map) {
  if (check?.verdict !== "wrong") return [];
  const faults = list(check.faults);
  const ids = faults.map((fault) => fault.id);
  const act = map
    ? otherNumbering(map)
    : ids[0] === "swapped"
      ? "Swap the numbers of the left and the right side. No map is needed for this."
      : "Run the Camera test again with the map box ticked, and save. The map shows the right numbers.";
  const got = num(check.pointsReceived);
  const count = got != null && got !== EXPECTED_POINTS ? ` SmartSpectra sent ${got} points and Kindib expects ${EXPECTED_POINTS}.` : "";
  return [
    {
      what: `The face points are in the wrong places. ${faults.map((fault) => fault.text).join(" ")}${count} Every brow number in this file is worthless until this is fixed.`,
      act,
      look: ids.includes("outside")
        ? at("src/camera/face-session.mjs", "scaleLandmarkPoints")
        : `${at("src/face-engine/geometry.mjs", "USED_LANDMARKS")}, the numbers in readBrows and measurePose below it, and src/cups/seen.mjs`,
    },
  ];
}

/** What makes a frown readable. The same words as on the screen. */
const FROWN = "Squeeze your brows together and down as if you are angry, with your eyes open, and hold.";
/** Where the two frown marks are weighed, with the lines to change. */
const FROWN_MARKS = 'If three runs with a clear frown stay below it, read "The frown mark" in HANDOFF.md before you change a number';

/** An error, and what the app itself says to do about it. @param {any} error @param {string} during @returns {Finding} */
function errorFinding(error, during) {
  const failure = describeCameraFailure({ code: error.code });
  return {
    what: `Error ${error.code} during ${during}: ${failure.title}`,
    act: failure.fixes.join(" "),
    look: "nothing to change. src/tracking/failures.mjs has these words",
  };
}

/**
 * The camera and SmartSpectra each have a speed, and only one of them is slow. Files from before
 * December 25, 2026 have no `speed`, but a Camera test always saved both numbers.
 * @param {any} file
 * @returns {{ camera: number | null, taken: number | null, offered: number | null, side: import("../src/camera/speed.mjs").SlowSide, stopped: boolean }}
 */
function speeds(file) {
  const last = list(file.errors).findLast((error) => Number(error.code) === 14);
  const stopped = Boolean(last);
  // Each part can be missing in a run that ended early, so the numbers at the error help out.
  const camera = num(file.fps?.average) ?? num(file.speed?.cameraFps) ?? num(last?.cameraFps);
  const taken = num(file.fps?.sdkPerSecond) ?? num(file.speed?.takenFps) ?? num(last?.takenFps);
  return { camera, taken, offered: num(file.speed?.offeredFps), side: slowSide({ cameraFps: camera, takenFps: taken, stopped }), stopped };
}

/** What the new files say about the computer itself. @param {any} file */
function computerSigns(file) {
  const lines = list(file.speed?.lines);
  const signs = [];
  if (lines.some((line) => line.onBattery === true)) signs.push("The laptop ran on its battery.");
  const limit = Math.min(...lines.map((line) => num(line.speedLimit) ?? 100));
  if (limit < 100) signs.push(`Windows held the processor back to ${limit}% of its speed, which happens when a laptop is hot.`);
  const lag = Math.max(0, ...lines.map((line) => num(line.pageLagMs) ?? 0));
  if (lag > 200) signs.push(`Kindib's own page was late by up to ${lag} ms.`);
  const cpu = Math.max(0, ...lines.map((line) => num(line.sdkCpu) ?? 0));
  if (cpu > 0) signs.push(`SmartSpectra's part of the app used up to ${cpu}% of the whole processor.`);
  return signs.length > 0 ? ` ${signs.join(" ")}` : "";
}

/** @param {any} file @returns {Finding[]} */
function slowFindings(file) {
  const { camera, taken, offered, side, stopped } = speeds(file);
  if (!stopped && side === "") return [];
  const error14 = stopped ? ", and SmartSpectra stopped with Error 14" : "";
  if (side === "computer") {
    // A test that passed needs no repair.
    if (!stopped && file.judgment?.overall === "pass") return [];
    const share = camera && taken != null ? ` It kept up with ${taken.toFixed(1)} of them.` : "";
    const lost = offered != null && camera != null && offered < camera * 0.8;
    return [
      {
        what: `This computer was too slow for SmartSpectra${error14}. The camera is not the reason: it gave ${camera?.toFixed(1)} frames per second, and ${MIN_AVERAGE_FPS} are enough.${share}${lost ? ` Kindib itself handed over only ${offered.toFixed(1)}.` : ""}${computerSigns(file)}`,
        act: `${FASTER_COMPUTER} Then press Restart Camera. More light or another camera does not help here.`,
        look: file.speed
          ? `speed.lines in this file. ${lost ? "offered is far below camera, so Kindib's own page was too slow" : "offered is near camera and taken is far below it, so the frames were dropped inside SmartSpectra"}`
          : "nothing to change. A newer Kindib also saves how busy the computer was",
      },
    ];
  }
  const given = file.camera?.atEnd ?? file.camera?.given ?? {};
  const phone = file.camera?.virtualCamera === true;
  const rate = camera == null ? "The frame rate was not measured" : `The camera gave ${camera.toFixed(1)} frames per second and needs ${MIN_AVERAGE_FPS}`;
  const start = num(file.camera?.measuredFps);
  const fell = start != null && camera != null && start - camera > 4 ? ` It started at ${start.toFixed(1)} and got slower.` : "";
  const light = list(file.check?.items).find((item) => item.id === "light" && item.text)?.text ?? "";
  if (camera == null) {
    return [
      {
        what: `SmartSpectra stopped with Error 14, because it got too few pictures. ${rate}, so this file cannot say if the camera or the computer was slow.`,
        act: `${FASTER_COMPUTER} If the room is dim, turn on a lamp too. Run again and save the file.`,
        look: "nothing to change",
      },
    ];
  }
  return [
    {
      what: `The camera is too slow. ${rate}${error14}.${fell}${light ? ` The 15 second check said: ${light}` : ""}`,
      act: phone
        ? `${fasterCamera(true)} Do not change anything in the code for this.`
        : fell && !light
          ? "Plug in the charger, close Teams, Zoom, and the browser, and let the laptop cool down. If it is still slow, put a lamp in front of your face."
          : "Put a lamp in front of your face, plug in the charger, close Teams, Zoom, and the browser, and run again. Dim light is the usual cause with a webcam. With a phone over Wi-Fi it is the Wi-Fi.",
      look: `src/camera/camera-mode.mjs chooses the camera mode. This run used ${file.camera?.mode || "an unknown mode"}, ${given.width ?? "?"} by ${given.height ?? "?"}. Do not change the ${MIN_AVERAGE_FPS}, Presage asks for it`,
    },
  ];
}

/** Readings of the holds, with the sinking eyelid taken off as the app does. @param {any[]} holds */
function holdReadings(holds) {
  const mid = (/** @type {any} */ hold, /** @type {string} */ name) => num(hold?.[name]?.middle) ?? NaN;
  const neutral = holds.filter((hold) => hold.face === "neutral");
  const of = (/** @type {string} */ name) => middle(neutral.map((hold) => mid(hold, name)).filter(Number.isFinite)) ?? NaN;
  const rest = { brow: of("browToLid"), inner: of("innerBrows"), open: of("eyeOpening"), turn: of("headTurn"), nod: of("headNod"), tilt: of("headTilt") };
  return holds.map((hold) => ({
    face: hold.face,
    second: hold.startSecond,
    leftOut: (num(hold.leftOut) ?? 0) / Math.max(1, num(hold.frames) ?? 0),
    raise: (raiseWithoutLid(mid(hold, "browToLid"), mid(hold, "eyeOpening"), rest.open) / rest.brow - 1) * 100,
    closer: (1 - mid(hold, "innerBrows") / rest.inner) * 100,
    gap: rest.inner - mid(hold, "innerBrows"),
    lid: (1 - mid(hold, "eyeOpening") / rest.open) * 100,
    turn: mid(hold, "headTurn") - rest.turn,
    nod: mid(hold, "headNod") - rest.nod,
    tilt: mid(hold, "headTilt") - rest.tilt,
  }));
}

/** @param {any} file @param {ReturnType<typeof holdReadings>} holds @returns {Finding[]} */
function movedFindings(file, holds) {
  const moved = holds.filter((hold) => hold.leftOut > 0.3);
  if (holds.length === 0 || moved.length < Math.max(2, holds.length / 4)) return [];
  const most = (/** @type {"turn" | "nod" | "tilt"} */ way) => middle(moved.map((hold) => Math.abs(hold[way])).filter(Number.isFinite)) ?? 0;
  const ways = /** @type {[string, number][]} */ ([
    ["turned to one side", most("turn") / 0.12],
    ["tipped up or down", most("nod") / 0.08],
    ["leaned to one shoulder", most("tilt") / 8],
  ]).sort((a, b) => b[1] - a[1]);
  const during = moved.every((hold) => hold.face === "raise") ? "raise" : moved.every((hold) => hold.face === "lower") ? "frown" : "";
  return [
    {
      what: `Your head moved in ${moved.length} of ${holds.length} holds${during ? `, always when you ${during}` : ""}, so ${num(file.brows?.framesLeftOut) ?? "many"} frames were left out. Mostly it ${ways[0][0]}.`,
      act: `Run again. Sit against the back of the chair, look at one spot, and move only your brows.${during ? ` Your head must stay where it is when you ${during}.` : ""}`,
      look: `If your head was still, look at ${at("src/camera/brow-reading.mjs", "MAX_TURN")} (MAX_NOD and MAX_TILT_DEG are beside it)`,
    },
  ];
}

/** @param {ReturnType<typeof holdReadings>} holds @param {"raise" | "closer"} which */
function eachHold(holds, which) {
  const own = holds.filter((hold) => hold.face === (which === "raise" ? "raise" : "lower") && Number.isFinite(hold[which]));
  return own.length < 2 ? "" : ` Hold by hold: ${own.map((hold) => pct(hold[which])).join(", ")}.`;
}

/** @param {any} file @param {ReturnType<typeof holdReadings>} holds @returns {Finding[]} */
function browFindings(file, holds) {
  /** @type {Finding[]} */
  const found = [];
  const raise = num(file.brows?.raisePct);
  const lower = num(file.brows?.lowerPct);
  if (raise != null && raise <= MIN_BROW_RAISE_PCT) {
    const lids = middle(holds.filter((hold) => hold.face === "raise").map((hold) => hold.lid).filter(Number.isFinite)) ?? 0;
    found.push({
      what: `The brow raise is weak: ${pct(raise)}, and the mark is more than ${MIN_BROW_RAISE_PCT}%.${eachHold(holds, "raise")}${lids > 25 ? " Your eyes were half shut or looking down during the raise." : ""}`,
      act: "Sit closer, light your brows from the front, look at the camera, and lift both brows as if you are surprised. Do not lift your chin.",
      look: `${at("src/camera/brow-test.mjs", "MIN_BROW_RAISE_PCT")}. Change it only if several honest runs with a big raise stay below it`,
    });
  }
  const lowers = holds.filter((hold) => hold.face === "lower");
  const down = middle(lowers.map((hold) => -hold.raise).filter(Number.isFinite)) ?? 0;
  const gap = middle(lowers.map((hold) => hold.gap).filter(Number.isFinite));
  if (lower != null && lower <= MIN_BROW_LOWER_PCT) {
    // The same line as in the app: under 65% of the resting opening is half shut.
    const shut = lowers.filter((hold) => eyesNarrow(100 - hold.lid, 100)).length;
    const steps = num(file.brows?.eyeSteps);
    const small = steps != null && steps < FINE_EYES;
    const eyes = shut > 0 ? ` Your eyes were half shut in ${shut} of ${lowers.length} frowns, and that hides a frown.` : "";
    const size = small ? ` Your face was small: ${Math.round(steps)} pixels between the outer eye corners, and ${FINE_EYES} is good. One pixel was about ${pct(100 / (steps * 0.29))} of the distance between your brows.` : "";
    found.push({
      what: `The brow lowering is weak: ${pct(lower)}, and the mark is more than ${MIN_BROW_LOWER_PCT}%.${eachHold(holds, "closer")}${eyes}${size}${down > 5 ? ` Your brows did come down by ${pct(down)}, but they did not come together.` : ""}`,
      act: `${small ? "Come closer until the check says that your face is large enough. " : ""}${shut > 0 ? "Keep your eyes open, and squeeze only your brows. " : ""}${FROWN} This mark reads how far the inner ends come together.`,
      look: `${at("src/camera/brow-test.mjs", "MIN_BROW_LOWER_PCT")}. ${FROWN_MARKS}`,
    });
  } else if (lower != null && gap != null && gap < MIN_FROWN_GAP) {
    found.push({
      what: `The brow lowering passes this test (${pct(lower)}), but Practice and Live mirror ask for more. Three Cups needs no frown. Your inner brows came ${gap.toFixed(3)} closer and their calibration needs ${MIN_FROWN_GAP}. It may say that your frown was too small to read.`,
      act: `In the calibration, frown harder than you did here. ${FROWN}`,
      look: `${at("src/face-engine/engine.mjs", "MIN_FROWN_GAP")}. ${FROWN_MARKS}`,
    });
  }
  if (raise == null || lower == null) {
    const own = holds.filter((hold) => (raise == null && hold.face === "raise") || (lower == null && hold.face === "lower"));
    const moved = own.length > 0 && own.every((hold) => hold.leftOut > 0.9);
    found.push({
      what: `${raise == null && lower == null ? "The brows were" : raise == null ? "The brow raise was" : "The brow lowering was"} not measured${moved ? ", because your head moved in every one of those holds" : ""}.`,
      act: moved ? "Keep your chin level and move only your brows. The number then appears." : "Run the full 3 minutes with your face in the picture.",
      look: "nothing to change",
    });
  }
  return found;
}

/** @param {any} file @returns {Explained} */
export function explainCameraTest(file) {
  /** @type {Finding[]} */
  const findings = [...pointFindings(file.pointCheck, file.pointMap)];
  const pointsWrong = findings.length > 0;
  /** @type {string[]} */
  const good = [];
  findings.push(...slowFindings(file));
  for (const error of list(file.errors)) {
    if (Number(error.code) === 14) continue;
    findings.push(errorFinding(error, error.during === "check" ? "the 15 second check" : "the test"));
  }
  if (file.ended === "check") {
    const known = findings.length > 0;
    const problems = list(file.check?.items).filter((item) => item.status === "fail").map((item) => item.text);
    if (!known || problems.length > 0) {
      findings.push({
        what: `The 15 second check did not pass, so the 3 minutes never started. ${problems.join(" ")}`.trim(),
        act: "Fix that first, and run again.",
        look: "src/camera/precheck.mjs has the check",
      });
    }
    return { title: "Camera test: did not start.", good, findings };
  }
  if (file.ended === "stopped") {
    findings.push({ what: "The test was stopped before the 3 minutes were over.", act: "Run it to the end.", look: "nothing to change" });
  }
  if (!pointsWrong) {
    const holds = holdReadings(list(file.brows?.holds));
    if (file.dotsOnFace === "no") {
      findings.push({
        what: "You said the dots did not sit on your brows, eyes, nose, and the edge of your face, but the point check found nothing wrong.",
        act: "Run again with Show numbers on, and write down which number sits where. Tick the map box before you save.",
        look: at("src/face-engine/geometry.mjs", "USED_LANDMARKS"),
      });
    }
    if (file.pointCheck?.verdict === "unsure") {
      findings.push({ what: "The point check could not decide.", act: "Look straight at the camera for a few seconds at the start.", look: "src/camera/point-check.mjs" });
    }
    findings.push(...movedFindings(file, holds), ...browFindings(file, holds));
    const alone = onlyTheFrown(file.judgment);
    const last = findings.at(-1);
    if (alone && last) last.act = `${last.act} ${alone}`;
    if (file.pointCheck?.verdict === "ok") good.push("The face points fit a face.");
    const raise = num(file.brows?.raisePct);
    const lower = num(file.brows?.lowerPct);
    if (raise != null && raise > MIN_BROW_RAISE_PCT) good.push(`Brow raise ${pct(raise)}, above ${MIN_BROW_RAISE_PCT}%.`);
    if (lower != null && lower > MIN_BROW_LOWER_PCT) good.push(`Brow lowering ${pct(lower)}, above ${MIN_BROW_LOWER_PCT}%.`);
  }
  const average = num(file.fps?.average);
  if (average != null && average >= MIN_AVERAGE_FPS) good.push(`The camera gave ${average.toFixed(1)} frames per second.`);
  const word = file.judgment?.overall === "pass" ? "passed" : file.ended === "finished" ? "did not pass" : "did not finish";
  return { title: `Camera test: ${word}.`, good, findings };
}

/** What each cup waits for, and the reading that shows it. @type {Record<string, { key: string, name: string }>} */
const WANTS = {
  "raised brows": { key: "up", name: "brow raise" },
  "lowered brows": { key: "lowered", name: "brow lowering" },
  "head shake": { key: "shake", name: "head shake" },
  nod: { key: "nod", name: "nod" },
};

/** @param {any} cup @param {any} calibration @param {any} [nod] the marks of the nod, in files since it replaced the frown @returns {Finding[]} */
function cupFindings(cup, calibration, nod) {
  const tries = list(cup.tries);
  const missed = tries.filter((item) => item.detected !== cup.targetFace);
  if (missed.length === 0) return [];
  const name = `${String(cup.name).charAt(0).toUpperCase()}${String(cup.name).slice(1)}`;
  const after = cup.served ? ` It was served in the end, after ${tries.length} tries.` : "";
  const lost = missed.filter((item) => item.lostFace).length;
  if (lost > 0 && lost >= missed.length / 2) {
    return [
      {
        what: `${name}: the face was lost in ${lost} of ${tries.length} tries. ${missed.find((item) => item.lostFace)?.reason ?? ""}${after}`,
        act: "Stay in the middle of the picture, keep your hands below your brows, and add light.",
        look: "src/tracking/guard.mjs decides when a face is lost",
      },
    ];
  }
  const few = missed.filter((item) => item.detected == null);
  if (few.length === missed.length) {
    return [{ what: `${name}: there were too few face readings.${after}`, act: "The camera or the computer was too slow. Close other apps, set Power mode to Best performance, and try again.", look: "speed in this file, which has both" }];
  }
  const want = WANTS[cup.targetFace];
  const seen = [...new Set(missed.map((item) => item.detected).filter(Boolean))].join(" and ");
  const best = Math.max(0, ...missed.map((item) => num(item.strongest?.[want?.key]) ?? 0));
  const head = want?.key === "shake";
  const reached = Math.round(best * 100);
  const enough = head ? best > 0.3 : best >= ENTER_FRAC;
  const what = `${name}: the guest needed a ${want?.name ?? cup.targetFace} and saw ${seen}.`;
  if (head) {
    return [
      {
        what: `${what} ${enough ? "Your head moved enough, but it did not go back and forth, or another movement lasted longer." : "Your head hardly moved."}${after}`,
        act: "Shake your head left, right, left, right, at a normal speed, for the whole line.",
        look: `${at("src/face-engine/engine.mjs", "MIN_REVERSAL")}, and ${at("src/face-engine/engine.mjs", "MOTION_WINDOW_MS")}`,
      },
    ];
  }
  if (want?.key === "nod") {
    const most = Math.max(0, ...missed.map((item) => num(item.nods) ?? 0));
    const mark = (num(nod?.mark) ?? NOD_DOWN) / (num(nod?.fullAt) ?? NOD_SPAN);
    return [
      {
        what: `${what} ${most > 0 ? `Kindib saw ${most === 1 ? "one nod" : `${most} nods`}, and it takes ${NODS_NEEDED} in a row.` : best < mark ? `Your head moved ${Math.round((best / mark) * 100)}% of what one nod takes.` : "Your head moved enough, but it did not go down and up again quickly."}${after}`,
        act: "Nod twice, down and up, one right after the other, as you do when you clearly say yes. Start as soon as the picture says Sign.",
        look: `${at("src/face-engine/nod.mjs", "NOD_DOWN")}. Read "The nod mark" in HANDOFF.md before you change it`,
      },
    ];
  }
  const raised = want?.key === "up";
  // The app does not count brows while the chin is up, and the nod number then shows the tip.
  const tipped = raised && missed.some((item) => (num(item.strongest?.up) ?? 0) < ENTER_FRAC && (num(item.strongest?.nod) ?? 0) > MAX_CHIN_UP / (num(nod?.fullAt) ?? METER_SPAN));
  if (!enough && tipped) {
    return [
      {
        what: `${what} Your head tipped during the line, and brows do not count while the chin is up.${after}`,
        act: "Look straight at the camera and lift only your brows.",
        look: `If your chin was level: ${at("src/face-engine/engine.mjs", "MAX_CHIN_UP")}`,
      },
    ];
  }
  if (!enough && best < 0.25) {
    return [
      {
        what: `${what} Your brows hardly moved: ${reached}% of the movement you made in the calibration, and it takes ${Math.round(ENTER_FRAC * 100)}%.${after}`,
        act: raised ? "Lift your brows when the line starts, and hold them up to its end." : `Start when the line starts. ${FROWN}`,
        look: "nothing to change",
      },
    ];
  }
  // A calibration with the smaller frown would be refused, so then only a bigger one in the line helps.
  const frown = (num(calibration?.medians?.neutralInner) ?? NaN) - (num(calibration?.medians?.loweredInner) ?? NaN);
  const tooSmall = !raised && best * frown < MIN_FROWN_GAP;
  return [
    enough
      ? {
          what: `${what} The movement was big enough (${reached}% of your calibrated one), but it did not last ${HOLD_MS} ms, or another movement lasted longer.${after}`,
          act: "Hold the face for the whole line and keep your head still.",
          look: `${at("src/face-engine/engine.mjs", "HOLD_MS")}, and faceSaid in src/cups/story.mjs`,
        }
      : {
          what: `${what} The most you reached was ${reached}% of the movement you made in the calibration, and it takes ${Math.round(ENTER_FRAC * 100)}%.${after}`,
          act: raised
            ? "Press Recalibrate and make a normal raise there, not your biggest one. Then make the same face in the line."
            : tooSmall
              ? `Frown harder in the line. A calibration with this smaller frown would be refused. ${FROWN}`
              : "Press Recalibrate and frown there as you do in the line, not harder. Then frown the same way in the line, brows down and together.",
          look: `If that does not help: ${at("src/face-engine/engine.mjs", "ENTER_FRAC")}`,
        },
  ];
}

/** Which of the three movements was too small in the last refused calibration. @param {any[]} refused @param {string} then what happened after it @returns {Finding[]} */
function refusedFindings(refused, then) {
  const last = refused[refused.length - 1];
  const head = `The calibration was refused ${refused.length === 1 ? "once" : `${refused.length} times`}${then}.`;
  const samples = Object.values(last.samples ?? {}).map(num);
  if (samples.some((count) => count == null || count < MIN_PHASE_SAMPLES)) {
    return [{ what: `${head} The last one had too few face readings. The app said: "${last.reason}"`, act: "Keep your face in the picture, close other apps, and set Power mode to Best performance.", look: at("src/face-engine/engine.mjs", "MIN_PHASE_SAMPLES") }];
  }
  /** @type {[string, unknown, unknown, unknown, string, string][]} */
  const checks = [
    ["Your raised brows went up", last.upRaise, last.neutralRaise, last.upNeeds, "Lift your brows higher as if you are surprised, with your chin level.", "MIN_SEPARATION"],
    ["Your lowered brows came down", last.neutralRaise, last.loweredRaise, last.loweredRaiseNeeds, FROWN, "MIN_SEPARATION"],
    ["Your inner brows came closer by", last.neutralInner, last.loweredInner, last.innerNeeds, FROWN, "MIN_FROWN_GAP"],
  ];
  const short = checks.flatMap(([words, high, low, need, act, mark]) => {
    const [a, b, needs] = [num(high), num(low), num(need)];
    if (a == null || b == null || needs == null || a - b >= needs) return [];
    // Past the fixed mark, only the jumping readings hid the movement.
    const shaky = a - b >= (mark === "MIN_FROWN_GAP" ? MIN_FROWN_GAP : MIN_SEPARATION);
    return [
      {
        what: `${head} ${words} ${(a - b).toFixed(3)}, and it takes ${needs.toFixed(3)}.${shaky ? " It takes that much because the readings jumped." : ""}`,
        act: shaky ? "Keep your head still, hold each face to the end of its count, and add light." : act,
        look: shaky ? "nothing to change" : `${at("src/face-engine/engine.mjs", mark)}. ${mark === "MIN_FROWN_GAP" ? FROWN_MARKS : "Change it only if several clear faces stay below it"}`,
      },
    ];
  });
  return short.length > 0 ? short : [{ what: `${head} The app said: "${last.reason}"`, act: "Press Try again.", look: at("src/face-engine/engine.mjs", "finishCalibration") }];
}

/** @param {any} file @returns {Explained} */
export function explainRunReport(file) {
  const cups = list(file.cups);
  const first = cups.filter((cup) => cup.served && !cup.retried).length;
  const served = cups.filter((cup) => cup.served).length;
  const findings = pointFindings(file.pointCheck);
  const pointsWrong = findings.length > 0;
  const live = file.source === "camera";
  if (!live) findings.push({ what: "This run was made with buttons, not with the camera.", act: "Play Three Cups with the camera on.", look: "nothing to change" });
  // In the first files the average was the speed of SmartSpectra, under the name of the camera.
  const old = file.fps && !("sdkPerSecond" in file.fps);
  const fps = old ? { average: file.camera?.fpsAtStart, sdkPerSecond: file.fps.average } : file.fps;
  findings.push(...slowFindings({ fps, speed: file.speed, errors: file.errors, camera: { mode: file.camera?.mode, given: file.camera, measuredFps: file.camera?.fpsAtStart, virtualCamera: file.camera?.virtualCamera } }));
  for (const error of list(file.errors)) {
    if (Number(error.code) !== 14) findings.push(errorFinding(error, error.during === "line" ? "a line" : error.during || "the run"));
  }
  if (live && !pointsWrong) {
    const refused = list(file.refusedCalibrations);
    if (refused.length > 0) findings.push(...refusedFindings(refused, file.frownNotRead ? ", and you went on without the frown" : file.calibration ? ", but one also worked" : ""));
    else if (!file.calibration) findings.push({ what: "There is no finished calibration in this file.", act: "Finish the calibration before the first line.", look: at("src/face-engine/engine.mjs", "MIN_SEPARATION") });
    findings.push(...cups.flatMap((cup) => cupFindings(cup, file.calibration, file.nod)));
  }
  const good = [`${served} of ${cups.length} cups served, ${first} at the first try.`];
  if (file.pointCheck?.verdict === "ok") good.push("The face points fit a face.");
  const average = num(fps?.average);
  if (average != null && average >= MIN_AVERAGE_FPS) good.push(`The camera gave ${average.toFixed(1)} frames per second.`);
  return { title: `Three Cups: ${file.finished ? "finished" : "not finished"}.`, good, findings };
}

/** @param {any} file @returns {Explained | null} null for a file from somewhere else */
export function explain(file) {
  if (file?.format === RUN_REPORT_FORMAT) return explainRunReport(file);
  if (file?.format == null && file?.thresholds && file?.brows) return explainCameraTest(file);
  return null;
}

/** @param {Explained} result */
export function asText(result) {
  const lines = [result.title];
  for (const line of result.good) lines.push(`  OK: ${line}`);
  if (result.findings.length === 0) lines.push("", "  Nothing went wrong. Nothing to change.");
  else if (result.findings.length > 1) lines.push("", "  Start with number 1. It can cause the others.");
  result.findings.forEach((item, index) => {
    lines.push("", `  ${index + 1}. ${item.what}`, `     Do: ${item.act}`, `     Look at: ${item.look}.`);
  });
  return lines.join("\n");
}

/** The newest file of each kind, where the save window opens and where a browser puts them. */
function newestFiles() {
  const home = homedir();
  const places = ["Documents", "OneDrive/Documents", "Downloads", "Desktop"].map((name) => join(home, name));
  /** @type {{ path: string, at: number, kind: string }[]} */
  const files = [];
  for (const place of [...places, process.cwd()]) {
    if (!existsSync(place)) continue;
    let names;
    try {
      names = readdirSync(place);
    } catch {
      continue;
    }
    for (const name of names) {
      const kind = /^kindib-(camera-test|three-cups)-.*\.json$/.exec(name)?.[1];
      if (kind) files.push({ path: join(place, name), at: statSync(join(place, name)).mtimeMs, kind });
    }
  }
  files.sort((a, b) => b.at - a.at);
  return ["camera-test", "three-cups"].flatMap((kind) => files.find((file) => file.kind === kind)?.path ?? []);
}

/** @param {string[]} args */
function main(args) {
  const paths = args.length > 0 ? args : newestFiles();
  if (paths.length === 0) {
    console.log("No saved Kindib file was found in Documents, Downloads, or on the Desktop. Give the file: node scripts/read-results.mjs FILE");
    return 1;
  }
  let bad = 0;
  for (const path of paths) {
    console.log(`\n${basename(path)}`);
    /** @type {unknown} */
    let file;
    try {
      file = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
    } catch {
      console.log("  This file could not be read.");
      bad = 1;
      continue;
    }
    const result = explain(file);
    if (result) console.log(asText(result));
    else {
      console.log("  This is not a saved Camera test or a Three Cups run report.");
      bad = 1;
    }
  }
  return bad;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
