---
title: "Kindib: raise your eyebrows, or nobody gets coffee"
published: false
tags: devchallenge, presagechallenge
cover_image: "[ACE TO FILL: a real-camera screenshot, or public/og.jpg, which is drawn art]"
---

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

<!--
DRAFT. NOT PUBLISHED. Replace or delete every [ACE TO FILL: ...] before you post, and delete this comment.
MERGE THE BRANCH INTO main FIRST, if it has anything new. The links below point at main and the public page. HANDOFF.md lists what is waiting.
The headings down to "Agent Session" are the official template, in its order. Keep "Consent and Data Handling".
Deadline: Monday, Dec 28, 2026, 10:59 AM in Addis Ababa. Only the first post you submit counts.
Everything outside the brackets was checked against the code. If the code changes, check it again.
-->

## What I Built

In American Sign Language, YOU WANT COFFEE can be a statement or a question. The signs are the same. Raised eyebrows make it the question, and you can't see your own eyebrows while you sign.

**Kindib** (ቅንድብ, Amharic for "eyebrow") is a practice mirror for that part. You host an Ethiopian coffee ceremony. You sign one short line for each cup, Presage SmartSpectra reads your brows and head from the webcam, and a drawn guest answers what your face said.

In Ethiopia, coffee comes in three rounds, and staying for the third is part of being a good guest. Each round is one rule of facial grammar:

- **Abol, YOU WANT COFFEE.** Raise your brows and the guest says "Yes, please!" Forget them and the guest says "Oh, do I?" The cup stays empty.
- **Tona, SUGAR WHERE.** This one needs lowered brows.
- **Baraka, NO.** The guest asks if the coffee is finished. Shake your head and they stay. Nod, and they get up to leave.

There is no score. Each line also weaves a strip of cloth from your movement, and you can save the cloth at the end.

[ACE TO FILL: two or three sentences in your own words. Why did you make this? What is the coffee ceremony like at your home?]

## Demo

[ACE TO FILL: the video, under 90 seconds, with captions. It has to show the live signal.]

[ACE TO FILL: a real-camera screenshot of Three Cups with LIVE in the header. If you have none, use media/same-signs-two-faces.png and write under it that it is simulated.]

**Try it with no camera:** [Three Cups in the browser](https://aminsherif.github.io/nefastide-smartspectra/replay.html#three-cups). It says SIMULATED, because there you pick the face with a button. The live version is the desktop app.

## Code

[github.com/aminsherif/nefastide-smartspectra](https://github.com/aminsherif/nefastide-smartspectra), MIT license.

- **Setup:** the [Windows steps](https://github.com/aminsherif/nefastide-smartspectra#2-windows-setup) are in the README. You need Node.js 20 or newer and your own Presage API key. There is no login.
- **For judges:** [JUDGE.md](https://github.com/aminsherif/nefastide-smartspectra/blob/main/JUDGE.md) is a 90-second tour with no camera and no key.

## How It Responds to Human Signals

Kindib uses expression signals, not pulse or breathing. It asks SmartSpectra for `FACE_LANDMARKS` and `TALKING`. The landmarks do the work. Talking only shows a hint in a side screen.

It is an Electron app on the SmartSpectra Node SDK 3.5.0. The page hands the webcam stream to the SDK with `useMediaStream()`, and the SDK sends back the face points ([`face-session.mjs`](https://github.com/aminsherif/nefastide-smartspectra/blob/main/src/camera/face-session.mjs)). Kindib turns 15 of them into brow and head movement ([`engine.mjs`](https://github.com/aminsherif/nefastide-smartspectra/blob/main/src/face-engine/engine.mjs)):

- **First, 7.5 seconds to learn your face:** neutral, brows up, brows lowered.
- **Brows** must move 60% of the way to your own raised or lowered face, and stay there for a quarter of a second.
- **A shake or a nod** needs two changes of direction inside 1.6 seconds.
- **The face you held longest** in the four seconds decides what the guest understood.

You see the reading while it happens. Your brows are drawn on your camera picture and take the color of the thread you are weaving. The coffee pot lifts as you get closer.

## Prize Categories

### Best Accessibility or Wellbeing Use

This is the main one. Kindib is for people learning American Sign Language, hearing or Deaf. A learner can get the signs right and still say the wrong thing, because part of the grammar is on the face.

- **Nothing depends on hearing.** Sound is off until you turn it on, and every sound has a caption, such as [coffee pours].
- **Color is never the only sign.** Each movement has its own stitch shape, and the cloth is also described in words.
- **Keyboard and screen reader.** The app works from the keyboard, and the guest's answers are announced.
- **Zoom.** At 200% the guest, the words, your picture, and the button still fit in one window.
- **Reduced motion and high contrast** follow your system settings, or a switch in the app.
- **A lost face is not a wrong answer.** The guest says they couldn't see you, and you sign the line again.
- **One problem, one plain message.** The shutter is closed, another app has the camera, the key is wrong: each says what to do.

These were checked with automated tests and an accessibility checker. No Deaf person has tried it yet, and nobody has checked it with a real screen reader. [ACE TO FILL: change this sentence only if someone has.]

### Best Game or Interactive Experience

You play Three Cups with your face. It moves the pot, the guest, and the cloth while you sign, and it decides how the guest answers. The fun is in getting it wrong: forget your eyebrows, and you have just told your guest what they want.

## Consent and Data Handling

**Consent.** The app opens on two boxes: "I am 18 or older" and "I agree that the webcam may be used for face landmarks and talking detection." Without both, only a sample with no camera opens. The camera stays off until you press Start. Esc, going back, or closing the app turns it off. **Withdraw agreement** in Settings takes your consent back, and the app asks again every time it is opened.

**What is stored.** No webcam video or photo is ever saved. Everything else stays on your computer:

| What | Where | How to delete it |
| --- | --- | --- |
| Calibration, the current run, a key you typed | Memory only | Close the app |
| Your key, if you tick **Remember** | Encrypted, in the app's data folder | **Remove saved key** in Settings |
| Your key, if you use `.env` | Plain text, in the project folder | Delete it from the file |
| Cloth picture, reports, test results, a recorded clip | Where you choose, only when you press save | Delete the file |
| Your agreement, theme, and switches | The app's local storage. The next launch does not read them | Delete the app's data folder |

Two of those files can hold face points, as dots with no picture, and only if you ask: a recorded clip, and a camera test when you tick its map box. That is still data about your face, so share it with care.

**Retention.** Saved files stay until you delete them. Withdrawing agreement does not delete them, or a saved key.

**Sharing.** Kindib has no server, no accounts, and no analytics, and it uploads nothing itself. The SmartSpectra SDK gets the camera frames and your key inside the app. Presage says it computes the metrics on the device and uses the internet to check the key. I have not inspected that traffic.

**Telemetry.** The SDK's telemetry is on by default. Kindib starts the SDK with `enableTelemetry: false`, and Presage says that with it off, the SDK [starts no telemetry session and transmits nothing](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy). The SDK also makes its own `SmartSpectraSDK` folder in the app's cache. [ACE TO FILL: after the real run, say what is in that folder, or delete this bracket.]

**AI services.** None in the app.

**What it is not for.** Kindib is not a medical device and makes no health claims. It does not judge emotion. Do not use it to watch anyone who has not agreed.

## Agent Session

[ACE TO FILL: optional. Upload a transcript at https://dev.to/agent_sessions/new, remove keys, your email, and private paths, and press Make Public before you embed it. If you leave it out, delete this heading and keep the next sentence somewhere.]

An AI coding tool helped write the code, and the commits say so. [ACE TO FILL: one sentence on what you decided and what it did.]

## Results on my laptop

[ACE TO FILL: only numbers from your own saved files. Delete every line you did not measure.]

- **Camera test, 3 minutes:** [ACE TO FILL: pass or fail, and the average and lowest frames per second]
- **My brows:** [ACE TO FILL: raise % and lowering %]
- **Face points on a real face:** [ACE TO FILL: did they sit in the right places?]
- **Three Cups:** [ACE TO FILL: how many tries each cup took]

The 364 automated tests use made-up face points, so they say nothing about a real camera. Before the camera test, 348 openly licensed photos and a few clips of real people were run through the SDK's model file, outside SmartSpectra. That is not a camera result, but it found real faults: a sinking eyelid read as raised brows, and so did a head tipped back. The [numbers and sources](https://github.com/aminsherif/nefastide-smartspectra/blob/main/FACE_MODEL_CHECK.md) are in the repository.

## What it can't do

- It reads the face and never the hands, so it can't tell you if a sign was right.
- No signer has reviewed the lines. [ACE TO FILL: change this only if one has. Name them only with their permission, and say what they changed.]
- The lines are ASL in an Ethiopian setting, not Ethiopian Sign Language. A side screen has Ethiopian Sign Language cards, and each one is marked as a draft.
- The grammar is simplified, and there are only three coffee lines.

Signer review comes next, for both languages.

## Credits

[BrowUp](https://dev.to/ali_hamza_4bd92ee9f67e78702/browup-in-sign-language-your-eyebrows-are-grammar-now-you-can-see-yours-p19), from the November round, also teaches the facial grammar of ASL. It gives a verdict on whether you held a marker for the whole sentence. In Kindib, a guest answers what your face said.

The headings use the [Gabarito](https://github.com/naipefoundry/gabarito) font, under the SIL Open Font License. Kindib began in this repository as another idea, a breathing companion called NefasTide. Both were made inside the entry period, which opened on December 9. The repository keeps the old name.
