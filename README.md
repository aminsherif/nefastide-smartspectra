# SquintLens

This is the `squintlens` backup branch. It is not merged into `main`. Do not merge it.

SquintLens is a reading comfort tool. It can make on-screen text larger when you squint or lean closer to the screen. It does not measure eyesight, diagnose vision, or suggest treatment.

The no-camera sample is a simulated sample: [https://aminsherif.github.io/nefastide-smartspectra/replay.html](https://aminsherif.github.io/nefastide-smartspectra/replay.html). It says SIMULATED SAMPLE on the screen. It does not use a webcam, an API key, or the SmartSpectra SDK.

## 1. What SquintLens does

After you agree to the camera, the reading screen is the home of this branch. It shows two short sample passages, or text you paste. The text size starts at 100% and can step up to 175%.

You can also change the size yourself with −, +, Reset (100%), and Lock size. Lock size keeps the current size until you unlock it.

Judge mode does not open a camera and does not ask for a key. It plays a generated 60 second sample through the same rules: neutral reading, a blink that is ignored, a squint that grows the text, a lean closer that grows it more, a missing face that freezes the size, then neutral again.

Camera test and Settings stay available. Esc on the reading screen releases the camera and returns home.

## 2. Windows setup

You need Node.js 20 or newer. In PowerShell:

```powershell
node -v
git clone https://github.com/aminsherif/nefastide-smartspectra.git
cd nefastide-smartspectra
git checkout squintlens
Copy-Item .env.example .env
npm.cmd install
npm.cmd start
```

`node -v` should print v20 or higher. `package.json` sets `"engines": { "node": ">=20" }`.

Open `.env` and set `SMARTSPECTRA_API_KEY` to your Presage key. The file name is `.env`, copied from `.env.example`. The app reads only that variable. You can leave it blank and paste the key in Settings instead. Do not commit a real key.

`npm.cmd install` installs the packages in `package.json`, including Electron. `npm.cmd start` runs `node scripts/start-desktop.mjs`. That builds the desktop page, then opens the app.

PowerShell often blocks `npm.ps1` because of the script execution policy. `npm.cmd` is the Node command that does not go through that policy. Use `npm.cmd` for `install` and `start`.

After the window opens, confirm you are 18 or older and agree to the webcam. Choose Read, or press R on Home.

If the camera is unplugged or another app has it, the app says "The camera is unplugged or busy." Close the other app or plug the camera in, then press Restart Camera. It does not start again by itself.

Error 14 is `kSustainedLowFrameRate`. The app says "The camera is running too slowly," stops the session, and does not reconnect. The text size stays where it was. Close other apps that use the camera, plug the camera directly into the computer, then press Restart Camera.

## 3. How squint and lean closer work

The session asks for two SDK metrics only: `FACE_LANDMARKS` (11) and `TALKING` (13). Blinking and expression metrics are not requested. Talking is not used to change the text size.

The landmark numbers follow a usual face-mesh order. They have not been checked on a real face.

| Signal      | Points                                                                                                                                                | Rule in the code                                                                                                                                                                                                                                                                                                      |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Squint      | Eyelid opening: upper to lower lid `159–145` (left) and `386–374` (right), divided by eye width `33–133` (left) and `362–263` (right), then averaged. | The opening must reach 60% of the way from this person's neutral opening toward their squint, and stay there for 400 ms. A normal blink is under 350 ms, so it does not hold long enough. A fully closed eye (under 25% of the neutral opening) is ignored for 400 ms, and a longer close is not treated as a squint. |
| Lean closer | Outer eye distance `33–263`, compared with the neutral distance from calibration.                                                                     | The distance must reach 60% of the way from neutral to the calibrated lean-closer pose, and stay there for 400 ms. Calibration only accepts a lean that is at least 15% larger than neutral and separate from neutral noise.                                                                                          |

400 ms is `HOLD_MS`. The text size then moves in steps of 15 percentage points, from 100% to 175%, with 1.2 seconds between steps so it does not jitter. Squint aims at 130%. Lean closer aims at 160%. Both together aim at 175%. After 4 seconds of neutral reading, the size eases back one step at a time, unless Lock size is on. A lost face freezes the size. The screen says No face.

Personal thresholds come from a 10 second calibration: neutral seated pose, then squint, then lean closer. If either pose does not separate cleanly from neutral noise, the setup asks for a retry. It does not invent a result.

## 4. Screens

- **Read.** The default after consent. Sample passages or your own text, the current size, and why it changed: Squinting, Leaning closer, Neutral, Locked, or Paused. Optional camera preview with dots and landmark numbers. Light or dark background. Esc releases the camera.
- **Camera test.** The 3 minute check from the desktop shell. It does not score reading.
- **Settings.** API key, camera choice, and withdraw agreement.
- **Judge mode.** No camera and no API key. A 60 second simulated sample. The public page is the same sample.

## 5. Limits

- One face. A second person blocks tracking.
- The light has to be usable. The face should be in view. The capture asks for 640×480 at 30 frames per second as an ideal, not a guarantee.
- The landmark numbers are not yet checked on a real face.
- SquintLens changes text size only. It does not say how well someone can see.
- A lost face freezes the zoom. It does not guess.

## 6. Results

Camera results: not tested yet.

## 7. Consent and data handling

The camera stays off until you check both boxes: you are 18 or older, and you agree that the webcam may be used for face landmarks and talking detection. Judge mode does not need that, because it never opens a camera.

The camera is used to read those two face metrics and to draw the optional preview on this computer. The app does not save webcam video. Preview frames are not written to disk.

What stays on the computer:

- Consent and the chosen camera id, in local storage under `browsup.prefs`. That store does not hold the API key.
- A key you type and do not save stays in page memory for that start only.
- A key you choose to remember is encrypted with Electron `safeStorage` and written to `browsup-key.bin` in the app user-data folder. Settings says when a key is saved. Remove saved key deletes that file.
- If no saved key exists, start uses `SMARTSPECTRA_API_KEY` from `.env`.

The app constructs the SDK with `enableTelemetry: false` and with only `FACE_LANDMARKS` and `TALKING`. The [SDK privacy note](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy) says telemetry defaults to on. When it is on, Presage says the SDK sends aggregate measurement-session summaries and device-readiness reports over the same authenticated TLS channel as its other server requests. Those reports do not include raw video frames or measured physiological values. The same note says that when telemetry is disabled, the SDK starts no telemetry session and transmits nothing. This app does not add an upload of its own. The API key is still passed to the SDK so it can authenticate.

Saved JSON from the camera test is numbers and short text. It drops landmarks, pictures, and keys. The judge sample is simulated points, also without a key. There is no video file to delete.

To delete saved files, delete the JSON files you saved. Use Remove saved key for the encrypted key. Withdraw agreement clears the two consent flags in `browsup.prefs`.

## 8. Development

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run lint
npm.cmd run dev
npm.cmd run build
npm.cmd run pages
npm.cmd start
```

`npm run check` is the typecheck, then lint, then the tests. `npm run dev` serves the web app at `http://127.0.0.1:8080`. `npm run build` is the production web build. `npm run pages` writes the public sample into `docs/`. `npm start` is the desktop app.

Layout:

- `electron/` is the desktop process, the key vault, and the camera permission
- `src/camera/` is the camera session and the 3 minute test
- `src/squint-engine/` is the squint, lean-closer, zoom, and simulated sample rules
- `src/face-engine/geometry.mjs` is the shared landmark math, including eyelid opening
- `src/tracking/` is the face guard and the silence watchdog
- `src/components/browsup/` is the screens
- `replay.html` and `docs/` are the public sample

License: [MIT](LICENSE). Copyright (c) 2026 Amin Mohammed.
