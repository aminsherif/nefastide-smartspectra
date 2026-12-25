---
title: "Kindib: raise your eyebrows, or nobody gets coffee"
published: false
tags: devchallenge, presagechallenge
cover_image: "[ACE TO FILL: a real-camera screenshot, or public/og.jpg, which is drawn art]"
---

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

<!--
DRAFT. NOT PUBLISHED. Do not post until every [ACE TO FILL: ...] is replaced or its line is deleted.
The headings down to "Agent Session" are the official template, in its order. Keep "Consent and Data Handling": an entry without it may count as incomplete.
Deadline: Dec 27, 2026, 11:59 PM PST, which is Dec 28, 10:59 AM EAT.
Only Ace can confirm these rules: 18 or older, working alone, one entry, and not a project entered in November.
Every claim outside the brackets was checked against this branch. If the code changes, check them again.
-->

## What I Built

In American Sign Language, YOU WANT COFFEE can tell someone they want coffee or ask them if they do. The signs are the same. Raised eyebrows make it the question.

You can't see your own eyebrows while you sign. **Kindib** (ቅንድብ, Amharic for "eyebrow") is a practice mirror for that part. Presage SmartSpectra reads your brows and head from the webcam, and a drawn guest at a coffee table answers what your face said.

**Why three cups?** In Ethiopia, coffee is served in three rounds: abol (first), tona (second), and baraka (third, the blessing). Staying for the third is part of being a good guest. In Kindib each round is one rule of facial grammar: raised brows for a yes or no question, lowered brows for WHERE, a head shake for no.

[ACE TO FILL: one or two sentences, in your own words, on why you made this.]

You host an Ethiopian coffee ceremony with three cups: abol, tona, and baraka. For each cup you sign one short line, and a drawn guest answers what your face said.

- **Abol, YOU WANT COFFEE.** Raise your brows and the guest says yes, so you pour. Keep a neutral face and the guest says "Oh, do I?" The cup stays empty.
- **Tona, SUGAR WHERE.** This one needs lowered brows.
- **Baraka, NO.** The guest asks if the coffee is finished. Shake your head and they stay. Nod, and they get up to leave.

There is no score. If the camera loses your face, the guest says they couldn't see it, and you sign the line again.

Each line also weaves a strip of cloth from your brow and head movement. You can save the cloth at the end. It holds the movement and no picture of you.

The desktop app also has a live mirror, practice cards, and a self test.

## Demo

- **Video:** [ACE TO FILL: link, under 90 seconds, with captions in the video. It has to show the live signal.]
- **Try it with no camera:** [Three Cups](https://aminsherif.github.io/nefastide-smartspectra/replay.html#three-cups). It is labeled SIMULATED, because you pick the face with a button. [ACE TO FILL: merge the branch first. Until then this link shows an older version.]

[ACE TO FILL: real-camera screenshot of Three Cups, with LIVE in the header. If you have none, use media/same-signs-two-faces.png and write under it that it is simulated]

The label follows the source, on the screen and in saved files. Webcam runs say **Live**. Runs with buttons say **Simulated**. In the replay, a clip saved from a camera says **RECORDED SAMPLE**, and the built-in one says **SIMULATED SAMPLE**, because a script generated its face points.

## Code

[github.com/aminsherif/nefastide-smartspectra](https://github.com/aminsherif/nefastide-smartspectra), MIT license. [ACE TO FILL: merge the branch first. Judges read the default branch.]

- **Setup:** the [README](https://github.com/aminsherif/nefastide-smartspectra#2-windows-setup) has the Windows steps. You need Node.js 20 or newer and your own Presage API key. There is no account and no login.
- **For judges:** [JUDGE.md](https://github.com/aminsherif/nefastide-smartspectra/blob/claude/three-cups-live-guest/JUDGE.md) is a 90-second tour that needs no camera and no key. [ACE TO FILL: after the merge, change the branch in this link to `main`.]

## How It Responds to Human Signals

Kindib uses expression signals, not pulse or breathing. It asks SmartSpectra for two live metrics, `FACE_LANDMARKS` and `TALKING`. The landmarks do the work, and talking only shows a hint in the live mirror.

It is an Electron app on the SmartSpectra Node SDK (`@smartspectra/node-sdk`, 3.5.0). The page opens the webcam and hands the stream to the SDK with `useMediaStream()`. The SDK sends back `metrics` events, and Kindib decodes the landmarks from them. That code is in [`src/camera/face-session.mjs`](https://github.com/aminsherif/nefastide-smartspectra/blob/claude/three-cups-live-guest/src/camera/face-session.mjs), and the signal rules are in [`src/face-engine/engine.mjs`](https://github.com/aminsherif/nefastide-smartspectra/blob/claude/three-cups-live-guest/src/face-engine/engine.mjs). [ACE TO FILL: after the merge, change `claude/three-cups-live-guest` to `main` in both links.]

Faces differ, so it starts with a 7.5 second calibration: neutral, brows up, brows lowered. After that it reads 15 landmark points.

- A brow signal must get 60% of the way from your neutral face to your own raised or lowered face, and stay there for 250 ms.
- A shake or a nod needs two changes of direction inside 1.6 seconds.
- In Three Cups, a question is read from the brows first and an answer from the head first. The one you held longest over the four seconds decides what the guest understood.

You can see the reading while it happens. Your brows are drawn on your camera picture from the points SmartSpectra sends, and they take the color of the thread your face is weaving: green for raised, red for lowered, blue for a head shake. The coffee pot lifts as you get closer.

## Prize Categories

I'm entering both. Each entry can win only one prize.

### 1. Best Accessibility or Wellbeing Use

This is the main one. Kindib is for people learning American Sign Language, hearing or Deaf. A learner can get the signs right and still say the wrong thing, because part of the grammar is on the face, where they can't see it.

It is designed Deaf-first, so nothing depends on hearing:

- **Sound is off until you turn it on.** Every sound has a caption, such as [coffee pours], either way. The app never needs hearing.
- **Color is never the only sign.** Each movement has its own stitch shape, and the finished cloth is also described in words.
- **It works from the keyboard,** and the single-key shortcuts can be turned off. When a button goes away, focus moves to the next button or the page title.
- **Changes are sent to screen readers as short, polite messages:** the guest's answer, each calibration step, a lost face, and a face that is back.
- **Reduced motion is respected,** from the system setting or a switch in the app, which is already on the first screen. The cup is simply full, with the same words beside it.
- **Four themes,** including high contrast, which comes on by itself if your system asks for more contrast.
- **Large enough to read and press.** Words are at least 14 px, and the buttons in the game and the replay are at least 44×44 px, down to a 320 px wide screen.
- **One problem, one message, one button.** Another app has the camera, the shutter is closed, the key is wrong: each says what to do, in plain words. You never lose a cup you already served.

These were checked with automated tests, an accessibility checker, and a browser. No screen reader user has tried it, and no Deaf person has tested it. [ACE TO FILL: change this sentence only if one of them has.]

### 2. Best Game or Interactive Experience

Three Cups is a coffee ceremony you play with your face. While you sign, your brows and head lift the pot, move the rail on the table edge, and change the guest's look. When the line ends, they decide the guest's answer. The same movement is woven into the cloth, so the cloth is a record of how you played.

The fun is in getting it wrong. Forget your eyebrows and you have told your guest what they want. Nod at the wrong moment and they get up to leave. You can always sign the line again.

## Consent and Data Handling

**Consent.** The desktop app opens on two checkboxes: "I am 18 or older" and "I agree that the webcam may be used for face landmarks and talking detection." **Continue** stays off until both are ticked. After that, the camera stays off until you start it on a camera screen.

- **If you don't agree,** the only thing you can open is Judge mode, which plays a sample and never uses a camera.
- **To stop the camera,** press Esc, go back, or close the app. It stays on while a camera screen is open, also after the third cup.
- **To take consent back,** press **Withdraw agreement** in Settings. The two questions come back, and no camera screen opens until you agree again. The app also asks again every time it is opened.
- **If you close the privacy shutter,** no face is read. After 5 seconds the app says it can't see you and names the shutter. The camera itself stays on until you leave the screen.

**What is stored.** Kindib never saves webcam video or photos. What it does keep is on your own computer:

| What | Where | How to delete it |
| --- | --- | --- |
| Your consent, camera choice, theme, and switches | The app's local storage | In the app's data folder. A new launch does not read the old ones |
| API key, only if you tick **Remember** | `kindib-key.bin` in the app's data folder, encrypted through Electron `safeStorage`. If the computer can't encrypt it, the app refuses to save it | **Remove saved key** in Settings. If the file can't be deleted, the app says so |
| API key, if you put it in `.env` instead | Plain text in the project folder | Delete it from the file |
| Cloth picture, run report, camera test, self test, and recorded clip | Where you choose in the save window, only when you press save. If that window fails to open, the app puts the JSON files in `camera-tests` in its data folder | Delete the file |
| Your calibration, the run you are playing, face points during a recording or a camera test, and a key you typed | Memory only | Close the app. **Start over** clears the run, **Withdraw agreement** clears the typed key, and **Clear** empties the live mirror's list |

A recorded clip holds 15 face points for each frame, their times, and, from the live mirror, your calibration numbers. It has no picture, but it is still data about your face, so share it with care. The cloth and the reports hold no face points, no picture, and no key.

**Retention.** Saved files stay until you delete them. The app has no timer that removes them, and it makes no other copy. **Withdraw agreement** does not delete saved files or a saved key.

**What leaves the computer.**

- **The SmartSpectra SDK** gets the camera frames and your API key inside the app. Presage's documentation says the SDK computes its metrics on the device, and needs the internet to check the key and the subscription. I have not inspected that traffic.
- **SDK telemetry is off.** It is on by default, and Kindib starts the SDK with `enableTelemetry: false`. Presage says that with it off, the SDK [starts no telemetry session and transmits nothing](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy).
- **Electron**, which the app is built on, normally asks a Google server for a spelling dictionary when it starts. Kindib turns that off.
- **Kindib itself** uploads nothing. It has no server, no accounts, and no analytics.

The SDK also makes its own folder, `SmartSpectraSDK`, in the app's cache folder. Kindib writes nothing there. [ACE TO FILL: after a real run, look in that folder and say what is in it, or delete this bracket.]

**AI services.** None. The app does not call a language model, and it does not use the SDK's optional LLM Insights.

**What it is not for.** Kindib makes no medical, diagnosis, or treatment claims, and no health decisions. It does not judge emotion or health. It must not be used to watch anyone covertly or without their consent. It is made for one person who has agreed, in front of their own camera, and it shows them that camera's picture while they sign.

## Agent Session

[ACE TO FILL: optional. Upload a transcript at https://dev.to/agent_sessions/new and cut it to the parts worth showing. Read it first for API keys, your email, folder paths with your name, and anything else private. Press Make Public before you embed it, or judges can't open it. If you don't include one, delete this section. The commits in the repo credit an AI coding tool, so think about saying in one line how you used it.]

## Results on my laptop

[ACE TO FILL: use only numbers from your saved files on the Lenovo L13 Yoga, Windows. Delete any line you did not measure.]

- Camera test, 3 minutes: [ACE TO FILL: pass or fail, average and lowest camera frame rate]
- Presage SmartSpectra readings: [ACE TO FILL: face readings per second, brow raise %, brow lowering %, any error codes]
- Latency: [ACE TO FILL: median detection time from the Self test file. It includes your own reaction time, so do not call it SDK latency.]
- Self test, 24 prompts: [ACE TO FILL: right, wrong, not scored. This is how well Kindib read one face, not a signing score.]
- Landmark points on a real face: [ACE TO FILL: did all 15 sit in the right place with Show numbers on?]

The 332 automated tests pass. They use generated face points, so they say nothing about a real camera.

## What it can't do

- It reads the face and never the hands, so it can't tell you if a sign was right.
- The grammar is simplified, and the example lines are fixed.
- It doesn't judge emotion or health, and it is not a medical device.
- The lines are ASL in an Ethiopian setting. They are not Ethiopian Sign Language.
- The Ethiopian Sign Language cards are drafts, and each one says **Draft — awaiting signer review**.
- No signer has reviewed the ASL lines either. [ACE TO FILL: ASL and EthSL signer review. Name the reviewer only with their permission, and say what they changed. If nobody has reviewed it, leave the sentence as it is.]

## Related work

[BrowUp](https://dev.to/ali_hamza_4bd92ee9f67e78702/browup-in-sign-language-your-eyebrows-are-grammar-now-you-can-see-yours-p19), from the November round of this challenge, also teaches the facial grammar of ASL. It gives a verdict on whether you held a marker for the whole sentence. In Kindib, a guest answers what your face said.

## Next

Signer review comes first, for both languages. Then a screen reader pass with people who use one. [ACE TO FILL: anything else you plan to do]
