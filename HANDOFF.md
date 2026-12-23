# Handoff for Claude Code

`main` is BrowsUp. Branch `squintlens` is a separate backup and must not be merged.

## 1. What works (verified by automated checks and generated-landmark runs, not a real camera)

- Electron desktop app: `npm start` runs `scripts/start-desktop.mjs`. Consent requires 18+ and a webcam agreement. The Presage key comes from `.env` as `SMARTSPECTRA_API_KEY`, or from Settings, where a remembered key is encrypted with Electron `safeStorage`. The SDK is constructed with `enableTelemetry: false` and only `FACE_LANDMARKS` (11) and `TALKING` (13).
- Camera test (`C` from Home) runs for 3 minutes. It shows average and lowest camera frame rate, brow raise and brow lowering against neutral, and landmark dots with a Show numbers toggle. Pass needs a finished run, average frame rate at least 25, no Error 14, brow raise above 15%, and brow lowering above 5%. Save results writes numbers-only JSON: no video, no key, no landmarks.
- Plain JS face engine in `src/face-engine/`: 10 second personal calibration (neutral, brows up, brows lowered), 250 ms brow hold, blink filtering, and a 1.6 second shake/nod window. Unit tests cover these rules.
- Live mirror (`L`): five example sentences, meters that say above or below your mark, and an optional voice-off hint when talking is detected.
- Practice (`P`): 6 ASL cards and 6 EthSL draft cards. EthSL cards show Amharic and English. The result chart uses one drop time, the drop from the scoring code.
- Tracking loss and silence use a 500 ms wait (`src/tracking/guard.mjs`, `src/tracking/watchdog.mjs`). A lost face, bad light, or a second face freezes the timer and ends as "Not scored." Error 14 stops the session and does not reconnect. Restart Camera starts it again.
- Judge mode (`J`, and GitHub Pages at `docs/replay.html`) stays labeled `SIMULATED SAMPLE`. While the face is lost, the same-size box says "No face."
- Self test (`T`): 24 prompts, one repeat of the prompts that were not scored, and a numbers-only JSON export. It is not a signing score.
- On this Linux checkout of `main`: `npm run check` is 117 tests, and `npm run build`, `npm run pages`, and the desktop Vite build passed. A second fresh clone was not repeated for this file. `npm start` was not opened as a window here.
- Backup idea SquintLens is commit `586530a` on branch `squintlens`. That branch contains 140 `test()` cases, is not an ancestor of `main`, and was not merged. Those tests were not re-run for this handoff.

## 2. What does not work or is not finished

- No real camera, real face, or Windows machine has been run.
- Judge mode plays generated data from `src/judge/generate.mjs` (`src/judge/sample-data.json`). It is not a recorded face.
- EthSL cards are drafts. No ASL or EthSL signer has reviewed the app.
- `npm run build` and the desktop Vite build warn that a chunk is over 500 kB. The build still finishes.
- No real screen reader (NVDA or Narrator) and no 200% browser zoom pass has been done.

## 3. What was never tested on a real camera

- A real webcam at 640×480, 30 fps ideal, held for the full test on Ace's Lenovo L13 Yoga on Windows.
- Whether SDK 3.5.0 landmark indexes `1, 10, 33, 55, 105, 133, 152, 159, 234, 263, 285, 334, 362, 386, 454` sit on the real face. Camera test has Show numbers for that check.
- Real brow raise (above 15%), brow lowering (above 5%), blink rejection, shake versus nod, and `TALKING` accuracy.
- Real Error 14 recovery, unplug or busy recovery, and the Windows PowerShell `npm.cmd` steps with a real Presage key.

## 4. Main files

- `electron/main.mjs`, `electron/key-vault.mjs`, `electron/load-env.mjs`, `electron/preload.cjs`
- `src/camera/face-session.mjs`, `src/camera/brow-test.mjs`
- `src/face-engine/geometry.mjs`, `src/face-engine/engine.mjs`
- `src/mirror/sentence.mjs`
- `src/practice/cards.mjs`, `src/practice/round.mjs`, `src/practice/signal-chart.mjs`
- `src/self-test/score.mjs`
- `src/tracking/guard.mjs`, `src/tracking/watchdog.mjs`, `src/tracking/failures.mjs`
- `src/judge/generate.mjs`, `src/judge/play.mjs`, `src/judge/sample.mjs`, `src/judge/sample-data.json`
- `src/components/browsup/`
- `scripts/start-desktop.mjs`
- `README.md`
- `docs/replay.html`

## 5. Next 5 tasks in order (for Claude Code + Ace)

1. Run the 3-minute Camera test on Windows with a real Presage key. Turn on Show numbers and check all 15 landmark indexes on Ace's face. Fix a wrong index in `src/face-engine/geometry.mjs` and `src/camera/brow-test.mjs`.
2. Tick Record sample, then Save sample. Use that real landmark file for Judge mode, or keep the generated sample as a labeled fallback. Keep the `SIMULATED SAMPLE` label off any file that is a real recording, and keep it on anything generated.
3. Run the 24-prompt Self test on a real face, save the JSON, change thresholds in `src/face-engine/engine.mjs` only if the real run shows they are wrong, and write the honest camera result in `README.md`. Do not invent a number.
4. Have an EthSL signer and an ASL signer review the 6 EthSL drafts (Amharic, English, and the face cue) and the 6 ASL cards. Change only the wording they reject.
5. Record the DEV.to Round Two demo on Windows, open the live sample at `https://aminsherif.github.io/nefastide-smartspectra/replay.html`, and prepare the DEV.to submission before Monday, Dec 28, 2026, 10:59 AM EAT.
