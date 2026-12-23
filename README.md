# BrowsUp

BrowsUp is a desktop practice mirror for people learning American Sign Language and Ethiopian Sign Language. It reads the face only. It does not judge hands, emotions, or health.

Status: in progress. The desktop app opens the camera, reads face landmarks and talking, and runs a 3 minute camera test. Practice cards are not built yet.

The browser page at [https://aminsherif.github.io/nefastide-smartspectra/](https://aminsherif.github.io/nefastide-smartspectra/) is a placeholder. It does not open a camera and it does not load `@smartspectra/node-sdk`.

## Install

Node.js 20 or newer.

```bash
npm install
```

## Start

```bash
cp .env.example .env
npm start
```

`npm start` rebuilds the desktop page, copies it into place, then opens Electron. Put a Presage key in `.env` as `SMARTSPECTRA_API_KEY`, or paste it in Settings. Do not commit a real key. The camera waits until you confirm you are 18 or older and agree to the webcam.

The desktop app does not save webcam video. It constructs the SDK with `enableTelemetry: false`. The consent screen links the SDK privacy note.

## What the renderer receives

After both agreements, Start can ask the main process for a key once (`browsup:session-key`). The reply is the saved vault key, or `SMARTSPECTRA_API_KEY` when nothing is saved. A key typed in Settings and not yet saved stays in page memory for that Start only. It is not written to `browsup.prefs`, and the app does not log it.

Start constructs `SmartSpectraSDK` from `@smartspectra/node-sdk/renderer` with:

- `apiKey`: that string
- `requestedMetrics`: `MetricType.FACE_LANDMARKS` and `MetricType.TALKING` only
- `enableTelemetry: false`

The renderer SDK posts `{ kind: "configure", options }` on the preload `MessagePort`, including the API key, so the main process can construct its SDK. The main process does not print that payload. Omitting `enableTelemetry` would leave telemetry on, and omitting `requestedMetrics` would select the SDK default bundle, so both are always set.

The page captures its own `MediaStream` at 640×480 and 30 fps (ideal) and calls `useMediaStream(stream)` before `start()`. The SDK does not stop that stream. The page stops every track on Stop, Esc, an error, and when the window closes. Error 14 (`kSustainedLowFrameRate`) stops the session and does not reconnect.

The renderer receives protobuf metrics buffers on the SDK `metrics` event. It decodes them with `@smartspectra/node-sdk/messages` into `metrics.face.landmarks[]` (`value[].x`, `value[].y`, `stable`, `reset`, `timestamp`) and `metrics.face.talking[]` (`detected`, `stable`). The SDK worker also ships RGBA frames over the same bridge, because that is how `@smartspectra/node-sdk/renderer` feeds the main process. The app does not save those frames.

Landmark `value` is `Point2dFloat`. The installed type comment calls it floating-point coordinates for precise positioning, normalized coordinates, and sub-pixel accuracy. `Point2dInt32` is the pixel type, and landmarks do not use it. The SDK states no numeric range and no point count. `scaleLandmarkPoints` treats a set as normalized when every finite absolute coordinate is at most 1.5, and otherwise treats the values as pixels. Check on a real face.

## Layout

- `electron/main.mjs` binds `bindSmartSpectraIpc`, the camera permission, and the key vault
- `electron/preload.cjs` exposes `window.browsup` and loads `@smartspectra/node-sdk/preload`
- `src/camera/face-session.mjs` is the camera session
- `src/components/browsup/` is the consent gate, settings, and the mirror

## License

[MIT](LICENSE)
