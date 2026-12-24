# Handoff for Claude Code

`main` is Kindib. Branch `squintlens` is a separate backup and must not be merged.

## 1. What works (verified by automated checks and generated-landmark runs, not a real camera)

- Electron desktop app: `npm start` runs `scripts/start-desktop.mjs`. Consent requires 18+ and a webcam agreement. The Presage key comes from `.env` as `SMARTSPECTRA_API_KEY`, or from Settings, where a remembered key is encrypted with Electron `safeStorage`. **Save key** with Remember unticked keeps the typed key for this session and does not delete a key already saved on the device. Only **Remove saved key** deletes it. The save dialog title is **Save sample**, **Save self test**, or **Save camera test**, chosen from the file format. The SDK is constructed with `enableTelemetry: false` and only `FACE_LANDMARKS` (11) and `TALKING` (13).
- Camera test (`C` from Home) runs a 15 second check, then 3 minutes. `src/camera/camera-mode.mjs` picks the camera mode, `precheck.mjs` judges the check, and `brow-reading.mjs` keeps the brow holds, leaves out frames with the head moved, and allows one extra round for a noisy reading. It shows average and lowest camera frame rate, brow raise and brow lowering against neutral, and landmark dots with a Show numbers toggle. Pass needs a finished run, average frame rate at least 25, no Error 14, brow raise above 15%, and brow lowering above 5%. `preflightRows` in `precheck.mjs` words the six setup rows as not tested, live, or a result, and the numbers show only once the 3 minutes start. `PASS_MARKS` in `brow-test.mjs` is written from the same constants that decide the pass. A stopped run says there is no pass and no fail. Save results writes numbers-only JSON: no video, no key, no landmarks.
- Plain JS face engine in `src/face-engine/`: 10 second personal calibration (neutral, brows up, brows lowered), 250 ms brow hold, blink filtering, and a 1.6 second shake/nod window. Unit tests cover these rules.
- Live mirror (`L`): five example sentences, two faces side by side with "Your face now" under the one it reads (`face-pair.tsx`, words from `src/practice/pairs.mjs`), and meters that say above or below your mark. An ASL / EthSL toggle stays in memory only. EthSL uses four draft cards plus "Neutral face: statement." and always shows "Draft — awaiting signer review" (`DRAFT_BADGE` in `src/practice/cards.mjs`), also on EthSL lines in the recent list. The last five sentence changes stay in memory, newest first, and clear on Recalibrate, a camera change, or leaving the screen. A small framing cue can say "Move closer." or "Ready." Validation code 14 is distance, not Error 14. After a new calibration, one line says "Calibrated to your face." and where the brow marks sit in that face's range. A reused calibration still says it is from earlier in this session. An optional voice-off hint appears when talking is detected. **Record sample** / **Stop & save sample** keeps up to 120 seconds of the 15 landmark points only (`kindib-sample-v1`), plus the calibration profile when one exists. It stores no video and no key. The desktop app uses the save dialog. A browser downloads `kindib-recorded-sample.json`. **Show numbers** / **Hide numbers** draws those 15 indexes beside the dots. The button is disabled when the dots are off. Numbers stay off until you turn them on.
- The last good calibration stays in memory for Live mirror, Three Cups, Practice, and Self test. Switching those screens skips the 10 seconds. **Recalibrate** is on each of them. Changing the chosen camera clears it. It is not written to disk.
- Three Cups (`3`): three lines, one per coffee round, and a drawn guest who answers the face. `src/cups/story.mjs` holds the story and picks the face: for a question the brows count first, for an answer the head counts first, and the signal held longest wins. Under 20 readings, or a block during the 4 seconds, means the guest could not see the face and nothing is decided. During the line, `liveMood` and the wanted meter move the guest and the pot, but only the end of the line decides. `sameSigns` compares two faces on one line. `src/cups/weave.mjs` turns the brow and head readings of a line into one panel of cloth, and `cloth.tsx` draws and saves it. `TONE_MARKS` gives each tone its stitch shape, and `describeCloth` puts the cloth into words. The saved picture (`cloth-image.ts`) has one band for each cup and says **Simulated** or **Live** from `clothSource`, in the picture and in the file name. The camera screen shows the same **Live** in its header, and the run report carries it as `label`. `src/cups/run-report.mjs` picks the fields of the saved run report; the desktop side builds the file, and the no-camera version has no report. `src/cups/sound.mjs` makes the three sounds (pour, clink, two low notes) and holds `SOUND_CAPTIONS`, timed with the same numbers. `use-table-sound.ts` shows those captions on the wall whether the sound is on or off, and keeps the on or off choice in `kindib.prefs`. The sound starts off. `table-meter.tsx` is the rail on the front edge of the table: it draws the engine's brow or head readings between and during the lines, hollow below the mark and solid past it, and rests dashed with "no face seen" after 500 ms without a face. The no-camera version has the same rail with made-up readings (`pickedMeters`), and says so under the faces. `twoMeanings` shows the other meaning even when the first face was right, and marks it as not tried. The ending (`CeremonyRecord` in `cloth.tsx`) puts each cup under its own third of the cloth, with the guest's answer, the faces seen, and the number of tries. After **Finish** the focus rests on the title, so a second Enter cannot clear the run. In the no-camera version, keys 1 to 5 pick a face. `face-guide.tsx` shows the five faces on Live mirror, Practice, and Self test before the camera starts. The no-camera version is `three-cups-preview.tsx`, also at `docs/replay.html#three-cups`. It has been run only with generated landmarks, never with a real face, and no signer has checked it.
- Practice (`P`): 6 ASL cards and 6 EthSL draft cards. EthSL cards show Amharic and English, and each carries "Draft — awaiting signer review". `coffeePair` and `facePair` build the side by side faces: ASL cards compare with a neutral face and say when a sign is added, EthSL cards show one face and no comparison. The deck opens on ASL. Each card shows a grammar rule, such as "Yes/no question: brows up". **Grammar contrast** walks one idea from a neutral face through brows up, brows lowered, head shake, and nod. The neutral round is scored: it counts as seen only when no brow or head signal starts. Lost tracking stays "Not scored." A session line counts cards tried, seen, and not scored. It stays in memory. **Retry missed** repeats cards that were not seen or not scored. The result chart uses one drop time, the drop from the scoring code.
- Tracking loss and silence use a 500 ms wait (`src/tracking/guard.mjs`, `src/tracking/watchdog.mjs`). A lost face, bad light, or a second face freezes the timer and ends as "Not scored." Error 14 stops the session and does not reconnect. Restart Camera starts it again.
- Judge mode (`J`, and GitHub Pages at `docs/replay.html`): **Load sample** opens a `kindib-sample-v1` file. A recorded file is labeled `RECORDED SAMPLE`. A file that does not state `simulated` or `recorded` is refused, and the line above the timeline says if the sample is built in or loaded (`sampleOrigin`). **Built-in sample** returns to the generated file, labeled `SIMULATED SAMPLE`. A recorded mirror clip that includes a calibration profile is replayed with that profile. A one-line summary shows the duration, the frame count, and whether a calibration profile is included. An incomplete profile is ignored. The built-in sample says it calibrates during playback. **Show numbers** / **Hide numbers** draws the 15 landmark indexes on the line face. While the face is lost, the same-size box says "No face." Playback follows each frame's time, so a 30 fps recording and the 20 fps built-in sample both run at 1×. Speeds are 0.5×, 1×, and 2×. The timeline can be scrubbed, and section colors are also named in the section buttons. Recorded clips, including older Camera test files, are shifted so the first frame is at 0. Files over 25 MB or 25,000 frames are refused. A polite live region announces a section or sentence change, not every frame. A panel titled "How the face changes the sentence" lists the five ASL face contrasts and, on EthSL, the six draft cards, each with "Draft — awaiting signer review". The shortcut line says Esc goes home only inside the app, where Esc actually goes home. `?` opens a Keyboard shortcuts dialog. Tab stays inside it, the page behind it is inert, Esc closes it before it goes home, and focus returns to the **Shortcuts** button. The section buttons sit in a "Sample sections" group labeled Sections. Paused at the start of the built-in sample, the screen says "Press Play to watch the sentence change." The sample page's `og:url` is `replay.html`. No real screen reader has been used on the new panel.
- Self test (`T`): 24 prompts, one repeat of the prompts that were not scored, and a numbers-only JSON export. The file says `camera` only when the run says so. It is not a signing score.
- Home fits at 1280×720. It opens on the coffee scene with one main button, Play Three Cups. Live mirror, Practice, and Self test sit under it, and Camera test and Judge mode are links. The header shows "Calibration ready" once there is one and, on the desktop app, "Key ready" or "No key yet".
- The coffee scene in `cup-scene.tsx` is shared by consent, Home, Three Cups, and the public page. Its colors are `--s-*` in `src/styles.css`. The guest and the things on the table keep their colors. The room changes with the theme and with each cup. Headings use the bundled Gabarito font.
- The public page opens on Three Cups. `#replay` opens the face signal replay. Its first screen says "In sign language, your eyebrows ask the question.", is labeled SIMULATED, and shows an example cloth until the first face is picked. `public/og.jpg` is the share card. `scripts/share-picture.mjs` draws it from the built Home screen: build the desktop page, run `npx electron scripts/share-picture.mjs`, then `npm run pages`.
- Themes: Paper (default), Slate, Forest, and High contrast, in `src/design/themes.mjs` and `src/styles.css`. Screens use the theme tokens, with no hex colors in `src/components/` or `src/lib/`. Text is at least 4.5:1, and control borders are at least 3:1, in all four. Unavailable buttons get a dashed border and muted text instead of fading.
- Live mirror shows a "Camera on" status label with a dot while the camera session runs. On every screen with meters, the mark is a diamond. Live mirror and Self test use the same preview column on desktop. On a phone width the preview sits below the controls.
- On this Linux checkout, `npm run check` is 238 tests and passes. `scripts/run-tests.mjs` stops if a test file is not listed. `src/judge/provenance.test.mjs` holds the source labels. `npm run build`, `npm run pages`, and `npx vite build --config vite.desktop.config.ts` pass. A Chromium layout check at 1280×720, 390×844, and 360×740 covered every screen in all four themes, including running and camera-error states. That check was before the coffee scene redesign. After it, consent, Home, Three Cups, and the public page were checked again. It used generated landmarks and a stand-in camera session, not the SDK. The later art pass (one ink outline, a room for each theme, an hour for each cup) was checked the same way in all four themes, in grayscale, and with reduced motion. The later pass on Practice, Live mirror, Camera test, and Self test was checked the same way, plus the focus ring with Tab in each theme. `CONTRAST_PAIRS` in `src/design/contrast.mjs` lists the color pairs the tests hold: 4.5 for words, 3 for edges and marks. The **Live** label, the sample source line, and the saved cloth were looked at on Judge mode and Three Cups at 1280×720 and 360×740, with the same stand-in session. The Windows workflow (`.github/workflows/windows.yml`) runs the tests, loads the SDK, opens the app with a fake webcam and a made-up key, closes it with the camera and a sound on, and checks that `npm start` shows a window. It runs on pull requests to `main`, on `main`, and by hand. Its last run on this branch was commit `91972c3`, which passed. That run used a fake webcam and a made-up key. `pages.yml` also moved to the Node 24 versions of its actions, but it runs only for `main`, so that change has not been run yet. No real webcam, real face, screen reader, or signer review has been done.
- Backup idea SquintLens is commit `586530a` on branch `squintlens`. That branch contains 140 `test()` cases, is not an ancestor of `main`, and was not merged. Those tests were not re-run for this handoff.

## 2. What does not work or is not finished

- The public page is still the older version from `main` (`e619767`). The new page, `og.jpg`, and README go live only when this branch is merged.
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
- `src/cups/story.mjs`, `src/components/kindib/three-cups.tsx`, `src/components/kindib/cup-scene.tsx`
- `src/practice/cards.mjs`, `src/practice/round.mjs`, `src/practice/signal-chart.mjs`
- `src/self-test/score.mjs`
- `src/tracking/guard.mjs`, `src/tracking/watchdog.mjs`, `src/tracking/failures.mjs`
- `src/judge/generate.mjs`, `src/judge/play.mjs`, `src/judge/sample.mjs`, `src/judge/sample-data.json`
- `src/components/kindib/`
- `scripts/start-desktop.mjs`
- `README.md`
- `docs/replay.html`

## 5. Next 5 tasks in order (for Claude Code + Ace)

1. Run the 3-minute Camera test on Windows with a real Presage key. Turn on Show numbers and check all 15 landmark indexes on Ace's face. Fix a wrong index in `src/face-engine/geometry.mjs` and `src/camera/brow-test.mjs`.
2. On Windows, open Live mirror and press **Record sample**, then **Stop & save sample**. That control is already in the app. Load the saved file in Judge mode with **Load sample**. Leave **Built-in sample** as the generated fallback. Keep `SIMULATED SAMPLE` on generated files only, and `RECORDED SAMPLE` on the real clip.
3. Run the 24-prompt Self test on a real face, save the JSON, change thresholds in `src/face-engine/engine.mjs` only if the real run shows they are wrong, and write the honest camera result in `README.md`. Do not invent a number.
4. Have an EthSL signer and an ASL signer review the 6 EthSL drafts (Amharic, English, and the face cue) and the 6 ASL cards. Change only the wording they reject.
5. Do the Friday pre-flight in `JUDGE.md`, then record the 85 second script there with the real webcam. Merge this branch into `main` so the public page and `og.jpg` match the video. Submit on DEV.to before Monday, Dec 28, 2026, 10:59 AM EAT. Say on the video what is simulated and what is live.

## 6. Notes for the DEV post (not published)

These are for Ace to rewrite in their own words. Fill in a camera result only from a saved report.

**Problem**

- In ASL, part of the grammar is on the face. YOU WANT COFFEE is a statement with a neutral face and a yes or no question with raised brows.
- You cannot see your own eyebrows while you sign, so a learner can get the signs right and still say the wrong thing.

**How the SmartSpectra face signals drive Three Cups**

- The app asks for two metrics only: `FACE_LANDMARKS` and `TALKING`. Three Cups uses the landmarks.
- A 10 second calibration (neutral, brows up, brows lowered) sets the marks for that face.
- During each 4 second line, the brow and head readings lift the pot, change the guest's look, move the rail on the table edge, and weave the cloth.
- At the end of the line, the signal held longest decides what the guest understood. Raised brows pour abol, lowered brows pour tona, a head shake keeps the guest for baraka, and a nod there sends them home.
- A lost face gets no answer, and the line can be signed again. There is no score.

**Deaf-first choices**

- The sound starts off. Every sound has a caption on the wall, with the sound on or off, and one button turns it on. Nothing depends on hearing.
- The guest acts out the face to copy, during calibration and on request.
- Each movement has its own stitch shape, so the cloth reads without color, and the cloth is also described in words.
- It works by keyboard, with four themes and reduced motion.
- No Deaf person or signer has tried it yet. Say so, and do not call it Deaf-approved.

**Honest limits**

- It reads the face only. It cannot tell if the hands were right.
- It is not a medical device and does not judge emotion or health.
- The lines are ASL in an Ethiopian setting. The EthSL cards are drafts awaiting signer review.
- Until Ace runs it, there is no result from a real webcam. The checks used generated landmarks and a fake webcam.
- The public page has no camera. Its movement is simulated and labeled that way.
- The landmark numbers have been checked on one still photo only, outside the SDK.
