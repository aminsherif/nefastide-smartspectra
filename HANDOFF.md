# Handoff for Claude Code

`main` is BrowsUp. Branch `squintlens` is a separate backup and must not be merged.

## 1. What works (verified by automated checks and generated-landmark runs, not a real camera)

- Electron desktop app: `npm start` runs `scripts/start-desktop.mjs`. Consent requires 18+ and a webcam agreement. The Presage key comes from `.env` as `SMARTSPECTRA_API_KEY`, or from Settings, where a remembered key is encrypted with Electron `safeStorage`. **Save key** with Remember unticked keeps the typed key for this session and does not delete a key already saved on the device. Only **Remove saved key** deletes it. The save dialog title is **Save sample**, **Save self test**, or **Save camera test**, chosen from the file format. The SDK is constructed with `enableTelemetry: false` and only `FACE_LANDMARKS` (11) and `TALKING` (13).
- Camera test (`C` from Home) runs a 15 second check, then 3 minutes. `src/camera/camera-mode.mjs` picks the camera mode, `precheck.mjs` judges the check, and `brow-reading.mjs` keeps the brow holds, leaves out frames with the head moved, and allows one extra round for a noisy reading. It shows average and lowest camera frame rate, brow raise and brow lowering against neutral, and landmark dots with a Show numbers toggle. Pass needs a finished run, average frame rate at least 25, no Error 14, brow raise above 15%, and brow lowering above 5%. Save results writes numbers-only JSON: no video, no key, no landmarks.
- Plain JS face engine in `src/face-engine/`: 10 second personal calibration (neutral, brows up, brows lowered), 250 ms brow hold, blink filtering, and a 1.6 second shake/nod window. Unit tests cover these rules.
- Live mirror (`L`): five example sentences, a short grammar line under the large sentence, and meters that say above or below your mark. An ASL / EthSL toggle stays in memory only. EthSL uses four draft cards plus "Neutral face: statement." and always shows "Draft: a signer must check this card". The last five sentence changes stay in memory, newest first, and clear on Recalibrate, a camera change, or leaving the screen. A small framing cue can say "Move closer." or "Ready." Validation code 14 is distance, not Error 14. After a new calibration, one line says "Calibrated to your face." and the brow marks as a percent of that face's range. A reused calibration still says it is from earlier in this session. An optional voice-off hint appears when talking is detected. **Record sample** / **Stop & save sample** keeps up to 120 seconds of the 15 landmark points only (`browsup-sample-v1`), plus the calibration profile when one exists. It stores no video and no key. The desktop app uses the save dialog. A browser downloads `browsup-recorded-sample.json`. **Show numbers** / **Hide numbers** draws those 15 indexes beside the dots. The button is disabled when the dots are off. Numbers stay off until you turn them on.
- The last good calibration stays in memory for Live mirror, Practice, and Self test. Switching those screens skips the 10 seconds. **Recalibrate** is on each of them. Changing the chosen camera clears it. It is not written to disk.
- Practice (`P`): 6 ASL cards and 6 EthSL draft cards. EthSL cards show Amharic and English, and the line "Ethiopian Sign Language cards are drafts. A signer must check each one." Each card shows a grammar rule, such as "Yes/no question: brows up". **Grammar contrast** walks one idea from a neutral face through brows up, brows lowered, head shake, and nod. The neutral round is scored: it counts as seen only when no brow or head signal starts. Lost tracking stays "Not scored." A session line counts cards tried, seen, and not scored. It stays in memory. **Retry missed** repeats cards that were not seen or not scored. The result chart uses one drop time, the drop from the scoring code.
- Tracking loss and silence use a 500 ms wait (`src/tracking/guard.mjs`, `src/tracking/watchdog.mjs`). A lost face, bad light, or a second face freezes the timer and ends as "Not scored." Error 14 stops the session and does not reconnect. Restart Camera starts it again.
- Judge mode (`J`, and GitHub Pages at `docs/replay.html`): **Load sample** opens a `browsup-sample-v1` file. A recorded file is labeled `RECORDED SAMPLE`. **Built-in sample** returns to the generated file, labeled `SIMULATED SAMPLE`. A recorded mirror clip that includes a calibration profile is replayed with that profile. A one-line summary shows the duration, the frame count, and whether a calibration profile is included. An incomplete profile is ignored. The built-in sample says it calibrates during playback. **Show numbers** / **Hide numbers** draws the 15 landmark indexes on the line face. While the face is lost, the same-size box says "No face." Playback follows each frame's time, so a 30 fps recording and the 20 fps built-in sample both run at 1×. Speeds are 0.5×, 1×, and 2×. The timeline can be scrubbed, and section colors are also named in the section buttons. Recorded clips, including older Camera test files, are shifted so the first frame is at 0. Files over 25 MB or 25,000 frames are refused. A polite live region announces a section or sentence change, not every frame. A panel titled "How the face changes the sentence" lists the five ASL face contrasts and, on EthSL, the six draft cards. Those EthSL cards are still drafts. The shortcut line says Esc goes home only inside the app, where Esc actually goes home. `?` opens a Keyboard shortcuts dialog. Tab stays inside it, the page behind it is inert, Esc closes it before it goes home, and focus returns to the `? Keyboard shortcuts` button. The section buttons sit in a "Sample sections" group labeled Sections. Paused at the start of the built-in sample, the screen says "Press Play to watch the sentence change." The sample page's `og:url` is `replay.html`. No real screen reader has been used on the new panel.
- Self test (`T`): 24 prompts, one repeat of the prompts that were not scored, and a numbers-only JSON export. It is not a signing score.
- Home fits at 1280×720. It shows "Calibration ready" or "Not calibrated yet" for the in-memory profile. On the desktop app it also says "Key ready" or "No key yet" when that is known from a typed key, a saved key, or `.env`. The web page omits the key line. A short line says "New here? Start with Camera test, then Live mirror." The camera preview stays hidden until the camera is on. Camera test shows a framing hint before the camera starts.
- Themes: Paper (default), Slate, Forest, and High contrast, in `src/design/themes.mjs` and `src/styles.css`. Screens use the theme tokens, with no hex colors in `src/components/` or `src/lib/`. Text is at least 4.5:1, and control borders are at least 3:1, in all four. Unavailable buttons get a dashed border and muted text instead of fading.
- Live mirror shows a "Camera on" status label with a dot while the camera session runs. On the four screens with meters, the mark on each meter is a diamond, matching "The diamond is your mark." Live mirror and Self test use the same preview column on desktop. On a phone width the preview sits below the controls.
- On this Linux checkout, `npm run check` is 173 tests and passes. `npm run build`, `npm run pages`, and `npx vite build --config vite.desktop.config.ts` pass. A Chromium layout check at 1280×720, 390×844, and 360×740 covered every screen in all four themes, including running and camera-error states. It used generated landmarks and a stand-in camera session, not the SDK. The Windows workflow (`.github/workflows/windows.yml`) runs the tests, loads the SDK, opens the app with a fake webcam and a made-up key, and checks that `npm start` shows a window. No real webcam, real face, screen reader, or signer review has been done.
- Backup idea SquintLens is commit `586530a` on branch `squintlens`. That branch contains 140 `test()` cases, is not an ancestor of `main`, and was not merged. Those tests were not re-run for this handoff.

## 2. What does not work or is not finished

- No real camera or real face has been run. Windows has only been run on GitHub with a fake webcam.
- Judge mode's built-in file is still generated data from `src/judge/generate.mjs` (`src/judge/sample-data.json`). **Load sample** can play a recorded file, but no real face clip has been saved.
- EthSL cards are drafts. No ASL or EthSL signer has reviewed the app.
- No real screen reader (NVDA or Narrator) pass has been done, including the Judge live region, the shortcuts dialog, and the "Camera on" status.

## 3. What was never tested on a real camera

- A real webcam at 640×480, 30 fps ideal, held for the full test on Ace's Lenovo L13 Yoga on Windows.
- Whether SDK 3.5.0 landmark indexes `1, 10, 33, 55, 105, 133, 152, 159, 234, 263, 285, 334, 362, 386, 454` sit on the real face through the SDK. They were right on one still photo, using the face model file that ships in the SDK package, run outside the SDK. Camera test and Live mirror both have Show numbers for that check.
- Real brow raise (above 15%), brow lowering (above 5%), blink rejection, shake versus nod, and `TALKING` accuracy.
- Real Error 14 recovery, unplug or busy recovery, and the Windows PowerShell `npm.cmd` steps with a real Presage key. `scripts/with-app-env.mjs` now starts Vite with `node` and `node_modules/vite/bin/vite.js` instead of bare `vite`, so Windows does not need `vite.cmd`. That path was not run on Windows here.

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
2. On Windows, open Live mirror and press **Record sample**, then **Stop & save sample**. That control is already in the app. Load the saved file in Judge mode with **Load sample**. Leave **Built-in sample** as the generated fallback. Keep `SIMULATED SAMPLE` on generated files only, and `RECORDED SAMPLE` on the real clip.
3. Run the 24-prompt Self test on a real face, save the JSON, change thresholds in `src/face-engine/engine.mjs` only if the real run shows they are wrong, and write the honest camera result in `README.md`. Do not invent a number.
4. Have an EthSL signer and an ASL signer review the 6 EthSL drafts (Amharic, English, and the face cue) and the 6 ASL cards. Change only the wording they reject.
5. Record the DEV.to Round Two demo video on Windows with the real webcam, open the live sample at `https://aminsherif.github.io/nefastide-smartspectra/replay.html`, and prepare the DEV.to submission before Monday, Dec 28, 2026, 10:59 AM EAT. Say on the video what is simulated and what is live.
