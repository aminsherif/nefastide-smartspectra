# BrowsUp

BrowsUp is a desktop practice mirror for people learning American Sign Language and Ethiopian Sign Language. It reads the face only. It does not judge hands, emotions, or health.

Status: in progress. The camera test is not built yet.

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

`npm start` builds the desktop page if it is missing, then opens Electron. Put a Presage key in `.env` as `SMARTSPECTRA_API_KEY`, or paste it in Settings. Do not commit a real key. The camera list waits until you confirm you are 18 or older and agree to the webcam.

The desktop app does not save webcam video. It constructs the SDK with `enableTelemetry: false`. The consent screen links the SDK privacy note.

## Layout

- `electron/main.mjs` opens the window and serves the built page
- `electron/preload.cjs` exposes `window.browsup`
- `src/components/browsup/` is the consent gate, settings, and home screen

## License

[MIT](LICENSE)
