# NefasTide

NefasTide is a desktop companion for mindful breathing, for adults 18 and older. It speaks and shows captions in English, Amharic, and Afaan Oromo. It is an everyday calm and accessibility tool. The app is NefasTide.

Everyday wellbeing experience only. Not cleared for medical diagnosis, treatment, or clinical decision-making.

Try the breath clock with no install: [Scripted Sample on GitHub Pages](https://aminsherif.github.io/nefastide-smartspectra/). That page is a sine clock written in this app. It does not load `@smartspectra/node-sdk`, it does not play a video file, and it is not a camera session. Live camera sensing and SDK file playback run in the Electron app on this computer.

What a judge can check without a camera:

- The Pages link above starts on its own. The gold pin says SCRIPTED SAMPLE. Any number there is a fixture.
- `npm test` needs no key and no camera. One test encodes a Metrics protobuf with the installed SDK and runs the same gates. Those numbers stay in the test.
- The table near the end of this file stays `pending, not yet recorded` until a real camera session is written down. This file does not fill it in.

![Guided breathing tide](screenshots/tide-guiding.png)

There are four modes:

| Mode                  | Camera                                                     | Network                                                                      | What it does                                                                                                                                                                                                                        |
| --------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scripted Sample**   | Never opens                                                | Works offline, no API key                                                    | Plays a sine clock written in this app so the tide, stability pills, language switch, and audio pacer can be tried at once. The gold pin says SCRIPTED SAMPLE. The numbers are fixtures, not measurements.                          |
| **SDK file playback** | Never opens                                                | Internet is required, only to validate the Presage API key and count credits | Desktop only. `useFile` reads a video you choose. Numbers appear only when the SDK emits them. A missing file does not start the SDK. Playback spacing of 33 ms and a 120 second cap are requests to the SDK, not measured results. |
| **Live SDK mode**     | Opens only after you confirm you are 18 or older and agree | Internet is required, only to validate the Presage API key and count credits | `@smartspectra/node-sdk` v3.5.0 reads supported signals on-device. Frames are not saved or uploaded.                                                                                                                                |
| **Camera-free timer** | Never opens                                                | Works offline                                                                | A Web Audio tide starts from a gentle pace, or from three breaths you mark yourself, then eases toward 6 breaths a minute. Those paces are guides you chose, not camera readings.                                                   |

Live SDK mode does not work offline. If the network drops during Presage's key check, NefasTide says so, tears the old session down, and starts a new one when the check returns. It does not invent readings. Error 14 on the error event is `kSustainedLowFrameRate`: that session is finished, and NefasTide does not restart it on its own, even when the SDK marks it retryable. Validation code 14 is a different event. It means the face is too far, and the coach says to come a little closer. It does not end the session. The only way back after error 14 is the Try the camera again button, or Play the file again when the input was a video. Esc calls `stopAsync()` and then `destroy()`, each with a short timeout so the camera is released in under a second.

## Quick start

Three judge paths. All start from this folder.

**Scripted sample, no camera and no key**

```bash
npm install
npm start
```

Choose Scripted Sample. The badge stays on the screen the whole time that clock is showing. No Presage key and no camera. The pills that show a number also say they are scripted, not measured.

**SDK file playback**

Confirm you are 18 or older. Choose a local video in Settings, or with Choose a video file. Then choose Play a video file. The camera stays off. The pin says VIDEO FILE. If the SDK sends stable numbers, the same gates used for the camera decide whether they are shown. If it sends none, the pills stay on settling. The path is kept for the session only and is not written into page storage.

**Live camera**

```bash
cp .env.example .env
```

Put your Presage key in `.env` as `SMARTSPECTRA_API_KEY`, or paste it in Settings. Confirm you are 18 or older, agree to the camera, then choose Live companion. Pulse waits 12 seconds, breathing rate waits 30 seconds, and heart rhythm variation (HRV) waits 60 seconds. During that wait the pill says Warming up, not 0. Talking, or an unstable signal, hides the number. Breathing-only mode does not request talking, and the screen says the talking guard is off. A slow picture hides the numbers until the camera is steady again.

## Setup

Desktop only. Node.js 20 or newer and Electron 33 on Windows, macOS, or Linux. This repo has no Android SDK target and no Xcode target. A browser page cannot load the native camera runtime.

One command opens the app after dependencies are installed: `npm start`. It builds the production bundle if needed, then opens Electron. Replay needs no API key. Live camera needs a blank-to-fill key in `.env`.

```bash
npm install
cp .env.example .env
# Put your Presage key in .env as SMARTSPECTRA_API_KEY, or paste it in Settings.
npm start
npm test
```

### Windows

Run `npm -v` before `npm install`. Current npm can skip dependency install scripts until you allow them. Electron's postinstall is what downloads the Electron binary, so if that download never starts, allow the electron install script when npm asks and run `npm install` again.

The window is Electron because the SmartSpectra SDK has to open the camera from a Node main process. A browser page cannot load that native runtime. The page only draws the tide and the captions. Measurements stay in the main process and reach the window over IPC, with context isolation on. The page response denies camera, microphone, and geolocation. The SDK opens the camera from the main process, not from the page.

- `npm start` opens the Electron window and serves the built companion on 127.0.0.1. If a build is missing, it builds first. It does not attach to whatever else might already be listening. The page is the production bundle, so the window does not need `unsafe-eval`. Closing the window stops that server, including on Windows. On macOS, opening the app again from the dock starts a fresh server instead of reloading a port that already stopped.
- `npm test` runs the pacer, stability gate, and language unit tests. It needs no API key and no camera.
- `npm run dev` serves the same companion on 127.0.0.1:8080 for the camera-free timer, using the dev server.

You can also paste the API key in Settings. Remember the key stores it with the operating system encryption in the desktop app. It is not written into page storage. Leave "Remember the key on this device" off if you do not want it stored. Delete local preferences asks once more, then removes the encrypted key, language, speech, sound, and camera choice.

![Settings](screenshots/settings.png)

## Live SDK mode

The SDK is created in the Electron main process and streams to the window over IPC with `contextIsolation: true`.

```js
const sdk = new SmartSpectraSDK({
  apiKey,
  requestedMetrics: [...breathingMetrics, ...pulseAndHrv],
  enableTelemetry: false,
});
```

Requested signals are the supported breathing bundle, plus pulse and HRV:

- `breathing.upperTrace`
- `breathing.lowerTrace`
- `breathing.rate`
- `cardio.pulseRate`
- `cardio.hrv`

The SDK lists pulse (15), `ARTERIAL_PRESSURE_TRACE` (16), and HRV (17). NefasTide drops 16 and asks only for pulse and HRV.

These unavailable metrics are never requested, because they make `start()` fail with `CONFIGURATION_FAILED`:

- `BREATHING_AMPLITUDE`
- `APNEA`
- `RESPIRATORY_LINE_LENGTH`
- `BASELINE`
- `INHALE_EXHALE_RATIO`

A unit test builds a Metrics protobuf with the installed SDK, decodes that buffer, and runs the same stability gates. The numbers in that test are a fixture. They are not a camera reading, and they are not written in the live validation table. Processing status 5 is `kError`: the session stops and the camera is released. Error code 5 is `kNetworkError`, a different event, and that one may reconnect. The two fives are not the same.

A readiness check uses the session that is already running. It does not construct a second SDK next to a live one.

### Cameras on Windows

`CameraSelection.front` and `CameraSelection.back` fail with `kInputUnavailable` on Windows. NefasTide calls `availableCameras()` only after you confirm you are 18 or older and agree to the camera. The empty choice, labeled Default camera, opens `CameraSelection.default`. A chosen id opens `CameraSelection.byId(id)`. It does not silently open the first camera in the list.

### When a number appears

A live number is shown only when that signal is `stable === true` and confidence is at least:

- pulse 40
- breathing rate 45
- heart rhythm variation (HRV) 50

Pulse and heart rhythm variation (HRV) update on their own, whenever each one is stable. They do not have to be stable in the same frame as breathing. HRV in particular arrives slowly, so tying the tide to all three made the guide flicker and, in breathing-only mode, never lock.

The tide follows the breathing signal alone. It locks only after several peak-to-peak intervals on the upper trace agree, and it keeps following later breaths. One interval is not enough. The period is the gap on the upper trace, so a constant pipeline delay does not lengthen it. The main process keeps about 45 seconds of that trace, one point per timestamp, with no short cap that would throw the older breaths away. Until the trace settles you see a real settling countdown (30 seconds) and the words "Settling". The countdown ending does not unlock the tide by itself. If the trace still cannot settle after it has had time, and the breathing rate is stable under the same confidence floor, the tide follows that rate and the screen says the trace has not settled. An unstable or low-confidence rate is not used. Live and scripted tides do not ease toward six breaths a minute. That ease belongs to the camera-free timer. Poor light or a low frame rate never becomes a fake reading. If a number was showing and that signal then sends nothing new for a few seconds, the pill turns grey and says it is not fresh.

`checkDeviceReadiness()` is shown as Ready, Limited, Blocked, or Inconclusive. A live session reports that same check, or the last real verdict. It never invents Ready. When the session ends, that verdict is cleared, the camera pill does not stay Ready, and the sticky pin no longer says LIVE CAMERA. Blocked and Inconclusive leave the camera off.

Positioning cues come from `validationStatus(code, timestampUs, hint)` and are spoken, with captions, in the language you picked.

## Camera-free timer

Press Space to start or pause a gentle tide. Or choose Match my breath first and press Space at the top of three easy breaths. The camera-free guide then eases toward six breaths a minute. A live or scripted tide does not. Esc ends the session. In live mode, Esc turns the camera off immediately.

## Keyboard and captions

- Space starts, pauses, or resumes. R toggles the scripted sample. M toggles the eyes-closed status voice. L cycles language. Both M and L announce the new state. Esc ends the session. On a live camera session, Esc turns the camera off. The Stop button uses that same line.
- Enter activates the focused control. Tab moves through the language switch, the 18+ confirmation, the camera agreement, and every action. A focused control stays clear of the shortcut bar. On a narrow screen that bar shows Space, R, M, L, and Esc, and the words stay available to a screen reader. A click inside Settings does not close it. Esc, Close, and a click on the dimmed page do.
- Captions stay on even if this device has no Amharic or Oromo voice. Speech uses the device speech engine (Web Speech API), not a cloud model. Phase changes are also announced with a polite live region.
- Tide sound is synthesized in the browser with the Web Audio API. The tone rises on the inhale, holds steady, then falls on the exhale. A short chime marks in, hold, and out. Spoken coach says those three cues when "Speak in, hold, and out" is on, so a full session works with your eyes closed. The audio pacer button mutes the tone. M toggles the eyes-closed status voice and speaks that change once. It does not stop the spoken in, hold, and out words. L speaks the new language name when spoken coach or the status voice is on.
- Motion that is only decoration stops when the system asks for reduced motion. The tide level still follows the breath.

![Amharic](screenshots/amharic.png)

## Consent and data handling

NefasTide is a non-medical wellness tool for mindful breathing, for adults 18 and older. It is not for diagnosis or treatment. The same six points are on the consent screen before the camera can open.

| Topic                  | What NefasTide does                                                                                                                                                                                                                                                                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Camera frames          | Processed in memory on this device. Not stored and not uploaded. The small preview stays in memory for the session and is dropped when the camera stops.                                                                                                                                                                                                  |
| Presage network        | `enableTelemetry: false` stops telemetry sessions and readiness reports. Authenticated TLS calls to Presage servers still run for the key check and for measurement processing. This is not an offline mode and it is not anonymous telemetry. See the [telemetry and privacy note](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy). |
| Local storage          | Language, speech, tide sound, status voice, and camera choice live in page storage under `nefastide.prefs`. A remembered API key is encrypted by the desktop app and is not written into that entry. A chosen video path stays in memory for this session and is not written there either. No breathing or pulse history is saved.                        |
| Retention and deletion | Delete local preferences asks once more, then clears page storage and the encrypted key. There is no folder of saved frames.                                                                                                                                                                                                                              |
| SDK telemetry          | The SDK is constructed with `enableTelemetry: false`.                                                                                                                                                                                                                                                                                                     |
| Optional AI services   | None. Cues are written in this app and spoken by the operating system Web Speech API.                                                                                                                                                                                                                                                                     |

Live Camera, SDK file playback, and the scripted sample stay separate. The scripted sample never opens the camera and never needs a key. SDK file playback never opens the camera. The header badge names the mode you are in.

Closing the window calls `destroy()`. If that method is missing, shutdown falls back to `stop()` with a short timeout so the window can close instead of waiting forever.

<details>
<summary>End-user terms</summary>

The Presage developer terms govern this companion. Presage gives no warranty for it and accepts no liability for it. Do not reverse engineer the SDK. This companion is not for diagnosis or treatment. Support goes to the developer.

</details>

## How Judges Can Test

Zero install: open [the browser sample](https://aminsherif.github.io/nefastide-smartspectra/). It starts as a scripted clock. The gold pin says SCRIPTED SAMPLE. A banner says to run Electron locally for live camera sensing. No API key and no native SDK download. Do not treat any number on that page as an SDK result.

Path 1, Scripted Sample. On the desktop app, press Scripted Sample, or press R. No camera and no API key. The header says Scripted Sample in English, and the same idea in Amharic or Afaan Oromo. The pinned badge says SCRIPTED SAMPLE. For a few seconds the badge says "Center face in soft light" and the metric pills say Warming up instead of a number. Pulse is labeled Pulse 12s, breathing Breath 30s, and heart rhythm variation HRV RMSSD 60s. A later stretch shows Talking, then Hold still, and numbers stay hidden during those pauses. A quiet stretch sends nothing new, so a shown fixture can turn grey and say it is not fresh. Eyes-closed status cues, on by default, speak "Camera signal paused, holding steady pace." and "Breathing signal locked." They wait at least 2.5 seconds between repeated warnings. The audio pacer rises on the inhale, holds, and falls on the exhale, with spoken in, hold, and out cues. Those three parts come from one phase clock. M toggles the status voice and announces the new state. L cycles English, Amharic, and Afaan Oromo and announces the language name. Every shown fixture is labeled scripted, not measured.

Path 2, SDK file playback. This is a real SDK input, and it is not the live camera. Confirm you are 18 or older, add a Presage key, and choose a video file on this computer. NefasTide calls `useFile`. It does not call `useCamera` on that path. `interframeDelayMs` is 33 and `maxDurationMs` is 120000. Those are requests so a clip plays near realtime and then stops. The SDK still measures frame rate from the file timestamps, not from the delay. Numbers appear only when the SDK emits them and they pass the same stability gates. A shown number is labeled SDK file, not the camera. An end-of-session summary, when the SDK sends one, is labeled "From the SDK, not typed in." A missing file, a URL, or a non-video name never constructs a session and never fills a number. Read the installed SDK on the home screen prints the package version, whether the decoder, `useFile`, and `useCamera` exist, and the metric ids this app requests. It does not list cameras. Camera discovery waits until you confirm you are 18 or older and agree to the camera. An empty camera list stays empty. That panel is not a pulse or breathing reading. Metric cadence on the session screen counts packets the SDK sent. It is not a camera frame rate, and it stays blank until a packet arrives. If the file pauses, or the picture is slow, the spoken line says the camera stays off. It does not say the camera signal paused. When that file goes idle after the SDK has been running, the session is released. It does not reconnect, and it does not fill a number.

Path 3, Live Camera. Confirm you are 18 or older, agree to the camera, and add a Presage key in Settings. The header says Live Camera. The desktop app opens the camera at 1280x720, 30 fps. Those are capture requests, not a measured frame rate. The same warm-up pills, framing pauses, and stale greying apply to the real sensor. Esc stops the camera at once. Close your eyes and follow the tone: it rises, holds, then falls. Spoken cues match those three parts when speech is left on.

Also:

- Space starts, pauses, or resumes. The shortcut bar at the bottom lists Space, R, M, L, and Esc.
- Spoken cues follow the language you picked, including "Center face in soft light" and "Breathing signal locked".
- If the system asks for reduced motion, the tide becomes a quiet progress bar. The level still follows the breath.
- Metric cadence is in Settings during a live session. It counts metric packets, not camera frames, and it is measured, not guessed. A slow picture is a separate note, from `frameSentThrough`, when camera frames fall below 25 per second. Telemetry stays off. Closing the window calls `destroy()`.

## Live validation sessions

These four rows need a real camera session on a person's face. They are still pending. This revision does not include a camera recording, so lock time, metric cadence, frame rate, and Esc stop time are not filled in. Do not treat blank cells as results. A demo video is supplied separately from this repository. This file does not link one. The scripted clock and SDK file playback do not fill this table. A file can only show numbers if you supply a video and the SDK emits them. Those numbers, if any, are file playback, not this table. Screenshots of the 18+ consent gate and the scripted sample are in this folder. A live camera lock screenshot is not, because no live session was captured.

What only a camera recording by Amin can fill in this table: a measured lock time, a measured metric cadence, a measured frame rate, and a measured Esc stop time. Code, tests, and the scripted clock cannot supply those.

| Condition                                 | Observed signal behavior  | Tide behavior             | Notes                     |
| ----------------------------------------- | ------------------------- | ------------------------- | ------------------------- |
| Even diffuse daylight                     | pending, not yet recorded | pending, not yet recorded | pending, not yet recorded |
| Dim indoor light, breathing-only fallback | pending, not yet recorded | pending, not yet recorded | pending, not yet recorded |
| Talking, or an unstable signal left out   | pending, not yet recorded | pending, not yet recorded | pending, not yet recorded |
| Camera covered, then Esc                  | pending, not yet recorded | pending, not yet recorded | pending, not yet recorded |

![18+ consent gate](screenshots/consent-gate.png)

![Scripted sample](screenshots/sample-replay.png)

A public DEV post for this repository was not found, so this file does not link one. Do not invent a submission URL.

## Signal mapping

| SDK field                      | App behavior                                                                                                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `breathing.upperTrace`         | Peak-to-peak gaps over about 45 seconds, deduped by timestamp. The tide locks only after several intervals agree, then keeps following new ones. |
| `breathing.lowerTrace`         | Received on device. Not shown as a number.                                                                                                                       |
| `breathing.rate`               | Shown only when stable is true and confidence is at least 45. Otherwise it stays on settling.                                                                    |
| `cardio.pulseRate`             | Shown only when stable is true and confidence is at least 40. Otherwise it stays on settling.                                                                    |
| `cardio.hrv`                   | Shown as heart rhythm variation (HRV) only when stable is true and confidence is at least 50. Otherwise it stays on settling.                                    |
| `face.talking` (13)            | Requested with the camera and file bundles, except breathing-only mode, which leaves it off and says the talking guard is off. If the key refuses it, NefasTide drops it and says so. It is not shown as a number. Talking hides the other numbers when the guard is on. |
| `ARTERIAL_PRESSURE_TRACE` (16) | Never requested.                                                                                                                                                 |

## Project layout

- `electron/main.mjs`: window, context isolation, IPC, and the local server the window loads
- `electron/preload.cjs`: desktop bridge on `window.nefastide`, IPC channels `nefastide:*`
- `src/sample-replay.mjs`: scripted sine clock, labeled in the UI, not an SDK reading
- `src/recorded-file.mjs`: which local videos may be handed to `useFile`
- `electron/smartspectra-session.mjs`: SDK lifecycle, camera or file input, safe camera selection, no frame storage
- `src/pacer.mjs`: peak-to-peak period and the inhale, hold, and exhale clock
- `src/stability-gate.mjs`: confidence gates, readiness, camera choice, rejected metrics
- `src/signal-rate.mjs`: metric cadence and camera frame rate, kept separate
- `src/vital-gate.mjs`: per-signal warm-up, talking hide, and staleness
- `src/i18n.mjs`: English, Amharic, and Afaan Oromo copy
- `src/components/nefastide/`: the companion interface

## License

[MIT](LICENSE)
