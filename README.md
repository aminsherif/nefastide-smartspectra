# Kindib

## 1. What Kindib does

Kindib (ቅንድብ) is the Amharic word for eyebrow. It is a practice mirror for people learning American Sign Language, with draft Ethiopian Sign Language cards. It reads only the face. It does not read hands, emotions, or health.

The face carries part of the grammar. In ASL, the signs YOU LIKE COFFEE are a statement with a neutral face and a yes or no question with raised eyebrows. In Kindib the sentence on screen changes as your face changes, so you see what your face just said. The wh-question, negative, and yes examples also add a sign (WHAT, NOT, YES), because the face alone does not add that word.

**Related work.** [BrowUp](https://dev.to/ali_hamza_4bd92ee9f67e78702/browup-in-sign-language-your-eyebrows-are-grammar-now-you-can-see-yours-p19), an entry in the November round of the same challenge, also teaches the facial grammar of ASL. It gives a verdict on whether a marker was held for the whole sentence.

Try [Three Cups without a camera](https://aminsherif.github.io/nefastide-smartspectra/replay.html#three-cups) first. You pick the face with a button.

The face signal replay is a simulated sample: [https://aminsherif.github.io/nefastide-smartspectra/replay.html#replay](https://aminsherif.github.io/nefastide-smartspectra/replay.html#replay). It starts with SIMULATED SAMPLE on the screen. It does not use a webcam, an API key, or the SmartSpectra SDK. **Load sample** can open a recorded `kindib-sample-v1` file, which is then labeled RECORDED SAMPLE. **Built-in sample** switches back to the simulated file.

## Architecture

```mermaid
flowchart LR
  webcam[Webcam] --> sdk["SmartSpectra SDK FACE_LANDMARKS 11 and TALKING 13"]
  sdk --> engine["Face engine: calibration, brow and head signals"]
  engine --> mirror[Live mirror]
  engine --> practice[Practice]
  engine --> cups[Three Cups]
  engine --> selftest[Self test]
  sample["Recorded or built-in sample"] --> judge[Judge mode]
  judge --> pages[GitHub Pages replay]
```

| Piece | What it is |
| --- | --- |
| Built-in sample | Generated landmarks. Not a recording of a person. |
| Recorded sample | Landmark points only. No video. |
| Real camera results | Not yet tested. |

## 2. Windows setup

You need Node.js 20 or newer. In PowerShell:

```powershell
node -v
git clone https://github.com/aminsherif/nefastide-smartspectra.git
cd nefastide-smartspectra
Copy-Item .env.example .env
npm.cmd install
npm.cmd start
```

`node -v` should print v20 or higher. `package.json` sets `"engines": { "node": ">=20" }`.

Open `.env` and set `SMARTSPECTRA_API_KEY` to your Presage key. The file name is `.env`, copied from `.env.example`. The app reads only that variable. You can leave it blank and paste the key in Settings. Settings is the button in the Home header. Do not commit a real key.

`npm.cmd install` installs the packages in `package.json`, including Electron. `npm.cmd start` runs `node scripts/start-desktop.mjs`. That builds the desktop page, then opens the app.

PowerShell often blocks `npm.ps1` because of the script execution policy. `npm.cmd` is the Node command that does not go through that policy. Use `npm.cmd` for `install` and `start`.

After the window opens, confirm you are 18 or older and agree to the webcam. On Home, choose Camera test, or press C.

If the camera is unplugged or another app has it, the app says "The camera is unplugged or busy." Close the other app or plug the camera in, then press Restart Camera. A camera another app has just let go of is tried three times before that message appears.

Error 14 is `kSustainedLowFrameRate`. The app says "The camera is running too slowly," stops the session, and does not reconnect. Close other apps that use the camera, plug the camera directly into the computer, then press Restart Camera.

## 3. Camera test

On Home, choose Camera test or press C.

**Opening the camera.** The app asks for 640×480 at 30 frames per second, reads back what the camera gave, and counts the frames for about a second. If it is slow, which is common in dim light, the app tries a shorter shutter time and then 640×360 and 1280×720, and keeps the fastest. Windows webcams that do not offer a manual shutter skip that step.

**A 15 second check** runs first: key, camera, black picture or closed shutter, light, face, and frame rate. Each problem gets one sentence that says how to fix it. Dim light and a small face are shown but do not stop a camera that keeps up. If Error 14 or a network error arrives during the check, the camera is started again once by itself.

**The test** then runs for 3 minutes. Prompts cycle through a neutral face, raised eyebrows, neutral again, and lowered eyebrows. Each prompt stays up for 8 seconds. The first 2 seconds of a prompt are not used in the brow numbers. A frame counts for the prompt that was on screen when the picture was taken. Frames with the head turned, nodded, or tilted away from your own neutral position are left out and counted.

**One extra round.** If the holds for a brow reading disagree with each other, or your head moved through most of them, a 32 second round reads it again once. That new number is used whether it is higher or lower, and both are saved. A clear reading below the mark is a fail and gets no extra round.

Pass means all of these, and only if the 3 minutes finish:

- Average camera frame rate is at least 25.
- Error 14 did not happen.
- Brow raise is above 15% of the neutral reading.
- Brow lowering is above 5% of the neutral reading.

Stopping early is "not complete", not a pass. Face readings under 15 per second are a warning. They do not pass or fail the test.

Choose Save results. A save dialog opens. The report has the camera mode asked for and given, every mode that was tried, the frame rates, the check, errors, restarts, the brow numbers with any extra round, and `failReasons` in plain sentences. It has no pictures, landmarks, key, or camera name. The suggested file is `kindib-camera-test-<time>.json` in your Documents folder. Cancel leaves nothing saved. If the dialog itself fails, the app writes that file under its user-data folder in `camera-tests`. Save sample writes a separate landmarks sample through the same dialog.

## 4. How each signal is used

The session asks for two SDK metrics only: `FACE_LANDMARKS` (11) and `TALKING` (13). Blinking and expression metrics are not requested.

| Metric | What the app does with it |
| --- | --- |
| `FACE_LANDMARKS` (11) | `x` and `y` for the points below, plus `stable`, `reset`, and a timestamp. |
| `TALKING` (13) | The latest `detected` flag. The live mirror can show "Voice off: try it with your face only." Talking does not choose the sentence. |

The landmark numbers follow a usual face-mesh order. They have not been checked on a real face.

| Signal | Points | Rule in the code |
| --- | --- | --- |
| Brows up | Brow to upper eyelid: 105–159 and 334–386. Eye width: 33–133 and 362–263. | The average raise ratio must reach 60% of the way from this person's neutral pose to their raised pose, and stay there for 250 ms. |
| Brows lowered | The same raise points, plus inner brows 55–285 divided by the outer eye distance 33–263. | Both the raise ratio and the inner-brow ratio must reach 60% of the way toward the lowered pose, and stay for 250 ms. Inner brows alone do not count. |
| Head shake | Nose 1 along the cheek line 234–454. | Two direction changes, each at least 0.035 of that line, inside 1.6 seconds. The signal ends after 500 ms with no new movement. If a nod is also present, the shake must be more than 1.35 times the nod. |
| Nod | Nose 1 along the forehead-to-chin line 10–152. | The same 1.6 second window and the same 500 ms quiet end as a shake. |

250 ms is `HOLD_MS`: how long a brow signal must hold before it counts. 500 ms is `HEAD_QUIET_MS`: how long a shake or nod must stay quiet before it ends. The same 500 ms is `TRACK_GAP_MS`: a missing face, too much motion, or a face that is not toward the camera blocks only after it lasts that long. 1.6 seconds is `MOTION_WINDOW_MS` (1600 ms): head reversals outside that window do not count. A closed eye may keep the last brow reading for at most 400 ms.

The other points used with these are the forehead 10, chin 152, and cheeks 234 and 454. The camera test lists the same fifteen indexes: 1, 10, 33, 55, 105, 133, 152, 159, 234, 263, 285, 334, 362, 386, 454.

Personal thresholds come from a 10 second calibration: neutral, then brows up, then brows lowered. The last good calibration stays in memory for Live mirror, Three Cups, Practice, and Self test until you quit the app or change the chosen camera. It is not written to disk. **Recalibrate** runs the 10 seconds again.

## 5. Screens

- **Camera test.** The 3 minute check in section 3. Before it runs, every setup row (camera, privacy shutter, light, your face, Presage signal, frame rate) says **Not tested**. During the first 15 seconds the rows are live, and after them each row keeps its result. A row that was never read stays Not tested. It does not score signing.
- **Live mirror.** After calibration, one example sentence changes with the face: a statement, a yes or no question, a wh-question, a negative, or a yes. An ASL / EthSL toggle stays in memory. Each EthSL sentence carries **Draft — awaiting signer review**. The ASL side shows two faces next to each other, with your face now marked and one line for what changed. The last five sentence changes stay on screen until Recalibrate, a camera change, or leaving. Four meters show brows up, brows lowered, head shake, and nod. **Recalibrate** runs calibration again. **Record sample** / **Stop & save sample** keeps up to 2 minutes of the 15 landmark points, with the calibration numbers when a profile exists. It saves no video and no key. **Show numbers** / **Hide numbers** draws those 15 indexes. Numbers stay off until you turn them on, and the button is disabled while the dots are off.
- **Three Cups.** You host an Ethiopian coffee ceremony: abol, tona, baraka. You sign one short line for each cup, and a drawn guest answers what your face said. Raised brows on YOU WANT COFFEE ask, so the guest says yes and you pour. A neutral face states it, so the guest says "Oh, do I?" and the cup stays empty. The second cup needs lowered brows, and the third needs a head shake. A nod there sends the guest home. While you sign, the pot lifts as your face gets closer to the one the cup needs, and the guest smiles or looks puzzled. After two different faces on the same line, the screen shows both meanings side by side. The four seconds of each line are also woven into the cloth on the table: raised brows open the pattern in green, lowered brows press in from the edges in red, a head shake makes blue diamonds, and a nod makes gold steps. At the end the whole cloth can be saved as a PNG. Each movement also has its own stitch shape, so the pattern does not depend on color, and the finished cloth is described in words from its own stitches. The picture has one band for each cup, names the movements beside it, and is marked **Simulated** or **Live**. It holds movement only, not a picture of a face, and it is saved only when you press **Save the cloth**. **Show me the face** makes the guest act out the face to copy, and the guest does the same during calibration. The sounds are made in the app. Each one has a caption on the wall at the same moment, such as [coffee pours], with the sound on or off, and turning them off is remembered. The front edge of the table is a rail that follows your brows or head, with a diamond at your mark. At the end each cup stands under its own part of the cloth, with the faces your guest saw and what they answered. There is no score. A face the camera lost gets no answer, and you can sign the line again. The lines are ASL in an Ethiopian setting. They are not Ethiopian Sign Language, no signer has checked the scene, and the hands are never read. Press 3. **Try it without a camera** runs the same story with buttons, and the public page has it at `replay.html#three-cups`.
- **Practice cards.** Six ASL cards and six EthSL cards. Each card names one face signal and a short grammar rule. An ASL card shows the same line with a neutral face beside it, and says so when a sign is added as well as the face. An EthSL card shows only its own face, because no signer has checked a comparison, and carries **Draft — awaiting signer review**. **Grammar contrast** walks one coffee idea from a neutral face through brows up, brows lowered, head shake, and nod. A 3, 2, 1 countdown leads into 4 seconds of "Sign now." The result is a sentence and one chart. The chart's drop mark is the drop time from that result. Session counts stay in memory. **Retry missed** repeats cards that were not seen or not scored. **Recalibrate** is on this screen too, and a calibration from earlier in the same session is reused.
- **Self test.** After calibration, 24 prompts: five brows up, five brows lowered, five shakes, five nods, and four neutral. A trial is right or wrong only at the end. A blocked face is not scored. The saved line says this is how well Kindib read the face, not a signing score. It reuses the same in-memory calibration, and **Recalibrate** is available.
- **Judge mode.** No camera and no API key. It is a link on Home, and it is also available before consent. Press J. The public page has the same sample at `replay.html#replay`. Playback controls sit in three groups: transport (Play, Restart, Step), speed (0.5×, 1×, 2×), and utilities (Show numbers, Save sample, Load sample, keyboard shortcuts). The timeline can be scrubbed. Sections 1 to 9 are a numbered strip. A panel titled "How the face changes the sentence" lists the face cue beside the sentence and highlights the row that is playing. Every EthSL row carries **Draft — awaiting signer review**. **Load sample** opens a `kindib-sample-v1` file and labels a recorded one RECORDED SAMPLE. A recorded mirror clip that includes a calibration profile is replayed with that profile. **Built-in sample** returns to the simulated file. A short tour for reviewers is in [JUDGE.md](JUDGE.md).

The meters on Live mirror, Practice, Self test, and Judge mode show your mark with a diamond. Live mirror shows a "Camera on" status while the camera runs. In Judge mode, `?` opens the Keyboard shortcuts dialog, and Esc closes it. There are four color themes: Paper, Slate, Forest, and High contrast. The app changes them in Settings. Below desktop width, the camera preview sits under the controls.

## 6. Limits

- One face. A second person blocks the round at once.
- The light has to be usable: not too dim, not too bright. The face should be in the centre, not too close and not too far. The camera test wants an average of at least 25 frames per second. The capture asks for 640×480 at 30 frames per second as an ideal, not a guarantee.
- The landmark numbers are not yet checked on a real face.
- The EthSL cards are drafts, and each one says **Draft — awaiting signer review**. No signer has reviewed the ASL cards either, and the screen says so.
- The grammar is simplified. The mirror uses five fixed example sentences. Practice checks the named face movement, not the hands.

## 7. Results

Camera results: not tested yet.

Self test accuracy: not tested yet.

The screens have been checked with automated tests, generated landmarks, and a GitHub Windows machine that opens the app with a fake webcam. These still need a person: a real key with a real webcam, the landmark numbers on a real face, a screen reader, and an ASL and an EthSL signer.

## 8. Consent and data handling

The camera stays off until you check both boxes: you are 18 or older, and you agree that the webcam may be used for face landmarks and talking detection. Judge mode does not need that, because it never opens a camera.

The camera is used to read those two face metrics and to draw the preview on this computer. The app does not save webcam video. Preview frames are not written to disk.

What stays on the computer:

- Consent, the chosen camera id, and the color theme, in local storage under `kindib.prefs`. The themes are Paper, Slate, Forest, and High contrast. That store does not hold the API key.
- A key you type and do not save stays in page memory for that start only.
- A key you choose to remember is encrypted with Electron `safeStorage` and written to `kindib-key.bin` in the app user-data folder. Settings says when a key is saved. Remove saved key deletes that file.
- If no saved key exists, start uses `SMARTSPECTRA_API_KEY` from `.env`.

The app constructs the SDK with `enableTelemetry: false` and with only `FACE_LANDMARKS` and `TALKING`. The [SDK privacy note](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy) says telemetry defaults to on. When it is on, Presage says the SDK sends aggregate measurement-session summaries and device-readiness reports over the same authenticated TLS channel as its other server requests. Those reports do not include raw video frames or measured physiological values. The same note says that when telemetry is disabled, the SDK starts no telemetry session and transmits nothing. This app does not add an upload of its own. The API key is still passed to the SDK so it can authenticate.

Saved JSON is numbers and short text. A camera-test file has versions, the date, frame-rate numbers, brow percents, face share, tracking codes, error codes, and the pass or fail lines. It drops landmarks, pictures, and keys. A self-test file has counts, a confusion table, and timings, and it is labeled camera or SIMULATED SAMPLE. A judge sample file is the simulated points, also without a key.

A recorded mirror sample (`kindib-sample-v1`) stores only the 15 rounded landmark points as `[index, x, y]`, a timestamp on each frame, and the calibration numbers when a profile was saved with the clip. It has no video, no photo, and no API key. On the desktop app the save dialog suggests `kindib-sample-<time>.json` in Documents. Cancel leaves nothing saved. If the dialog itself fails, the app writes that file under its user-data folder in `camera-tests`. In a browser the download is `kindib-recorded-sample.json`.

A saved cloth (`kindib-cloth.png`) is a pattern made from brow and head movement. It has no photo and no landmarks.

**Save run report** on Three Cups writes a small JSON file: the app version, the camera mode, the average camera frame rate, and for each cup the target face, the face the guest saw, and whether the face was lost. It also lists camera error codes. It has no photo, no key, and no raw frames, and a number that was not measured is `null`.

To delete them, delete the JSON files you saved. Use Remove saved key for the encrypted key. Withdraw agreement clears the two consent flags in `kindib.prefs`. There is no video file to delete.

## 9. Development

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run lint
npm.cmd run dev
npm.cmd run build
npm.cmd run pages
npm.cmd start
```

`npm run check` is the typecheck, then lint, then the tests (225 tests on this checkout). `npm run dev` serves the web app at `http://127.0.0.1:8080`. `npm run build` is the production web build. `npm run pages` writes the public sample into `docs/`. `npm start` is the desktop app. `npx electron scripts/desktop-smoke.mjs` opens the desktop app with a fake webcam and a made-up key. The Windows workflow runs the check, loads the SDK, runs that script, and runs `npm start`.

Layout:

- `electron/` is the desktop process, the key vault, and the camera permission
- `src/camera/` is the camera session, the camera modes, the 15 second check, and the 3 minute test
- `src/face-engine/` is the signal rules
- `src/mirror/` maps a face state to a sentence
- `src/cups/` is the Three Cups story: the lines, the guest's answers, and how a face picks one
- `src/practice/` is the cards, the round, and the signal chart
- `src/self-test/` is the 24-prompt score
- `src/tracking/` is the face guard and the silence watchdog
- `src/judge/` is the simulated sample, and it can also load a recorded one
- `src/components/kindib/` is the screens
- `replay.html` and `docs/` are the public page. It opens on Three Cups, and `#replay` opens the face signal replay

License: [MIT](LICENSE). Copyright (c) 2026 Amin Mohammed.
