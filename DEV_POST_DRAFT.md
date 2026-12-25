---
title: "Kindib: raise your eyebrows, or nobody gets coffee"
published: false
tags: devchallenge, presagechallenge
cover_image: "[ACE TO FILL 7: a real-camera screenshot, or public/og.jpg, which is drawn art]"
---

<!--
DRAFT. NOT PUBLISHED. Delete this comment before you post.

THE GAPS, IN THE ORDER TO FILL THEM. Search for "ACE TO FILL" to find each one.
 1. Camera paragraph B holds the tests of December 25: the speed held in two of three, the raise passed, the frown did not, so it is not a pass. If a later full test passes, use A. If not, put your newest numbers in B. Fill the gaps from your saved files, and delete the other paragraph.
 2. After the camera test: what is in the SmartSpectraSDK folder, or delete that sentence.
 3. After a signer has looked, if one does: change the two sentences that say nobody has. If nobody has, just delete the two brackets.
 4. Two or three sentences of your own: why you made this, and coffee at your home.
 5. After recording: the video, under 90 seconds, with captions.
 6. After recording: one real-camera screenshot.
 7. The cover image, at the top.
 8. One sentence on what you decided and what the AI tool did. The transcript is optional.

BEFORE YOU PRESS PUBLISH
 - Merge the branch into main. The links point at main and the public page. HANDOFF.md lists what is waiting.
 - Open the link to the eyebrow study once. It was read in search results only.
 - No "ACE TO FILL" is left, and published is true.
 - Only the first post you submit counts. Deadline: Monday, Dec 28, 2026, 10:59 AM in Addis Ababa.

The headings are the official template's, in its order. Keep them.
-->

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

## What I Built

In American Sign Language, YOU WANT COFFEE can be a statement or a question. The signs are the same. Raised eyebrows make it the question, and you can't see your own eyebrows while you sign.

**Kindib** (ቅንድብ, Amharic for "eyebrow") lets you practice that part. You host an Ethiopian coffee ceremony. You sign one short line for each cup, Presage SmartSpectra reads your brows and head from the webcam, and a drawn guest answers what your face said.

In Ethiopia, coffee comes in three rounds, and staying for the third is part of being a good guest. Each round is one rule of the face:

- **Abol, YOU WANT COFFEE.** Raise your brows and the guest says "Yes, please!" Forget them and the guest says "Oh, do I?" The cup stays empty.
- **Tona, SUGAR WHERE.** This one needs lowered brows.
- **Baraka, NO.** The guest asks if the coffee is finished. Shake your head and they stay. Nod, and they get up to leave.

There is no score. Your movement weaves a strip of cloth, and you can keep it.

[ACE TO FILL 4: two or three sentences in your own words. Why did you make this? What is the coffee ceremony like at your home?]

## Demo

[ACE TO FILL 5: the video, under 90 seconds, with captions. It has to show the live signal.]

[ACE TO FILL 6: a real-camera screenshot of Three Cups with LIVE in the header. If you have none, use media/same-signs-two-faces.png and write under it that it is simulated.]

**Try it with no camera:** [Three Cups in the browser](https://aminsherif.github.io/nefastide-smartspectra/replay.html#three-cups). It says SIMULATED, because there you pick the face with a button. The live version is the desktop app.

## Code

[github.com/aminsherif/nefastide-smartspectra](https://github.com/aminsherif/nefastide-smartspectra), MIT license. The [Windows setup](https://github.com/aminsherif/nefastide-smartspectra#2-windows-setup) is in the README. You need your own Presage API key, and there is no login. For judges there is a [90-second tour](https://github.com/aminsherif/nefastide-smartspectra/blob/main/JUDGE.md) with no camera and no key.

Kindib began in this repository as another idea, a breathing companion called NefasTide. Both were made inside the entry period, which opened on December 9. The repository keeps the old name.

[BrowUp](https://dev.to/ali_hamza_4bd92ee9f67e78702/browup-in-sign-language-your-eyebrows-are-grammar-now-you-can-see-yours-p19), from the November round, also teaches the facial grammar of ASL. It tells you if you held a marker for the whole sentence. In Kindib, a guest answers you.

## How It Responds to Human Signals

**Why not just a webcam?** A webcam alone can show you your face, like a mirror. It can't tell you what your face said. SmartSpectra turns the picture into face points, again and again while you sign, and warns when the room is too dark, a second face is there, or you have turned away. Kindib compares those points with your own face, and the guest answers.

Kindib uses expression signals, not pulse or breathing. It asks SmartSpectra for `FACE_LANDMARKS`. One side screen also asks for `TALKING`, to show a hint.

It is an Electron app on the SmartSpectra Node SDK 3.5.0. The page gives the webcam stream to the SDK with `useMediaStream()`, and the SDK sends back the face points ([`face-session.mjs`](https://github.com/aminsherif/nefastide-smartspectra/blob/main/src/camera/face-session.mjs)). Kindib turns 15 of them into brow and head movement ([`engine.mjs`](https://github.com/aminsherif/nefastide-smartspectra/blob/main/src/face-engine/engine.mjs)):

- **First, 7.5 seconds to learn your face:** neutral, brows up, brows lowered.
- **Brows** must move 60% of the way to your own raised or lowered face, and stay there for a quarter of a second.
- **A shake or a nod** needs two changes of direction inside 1.6 seconds.
- **The face you held longest** in the four seconds decides what the guest understood.

You see the reading while it happens. Your brows are drawn on your camera picture in the color of the thread you are weaving, and the coffee pot lifts as you get closer.

<!-- CAMERA PARAGRAPH: keep A or B, delete the other. Only numbers from your own saved files. -->

**A. If the camera test passed**

**On my own laptop** [ACE TO FILL 1: the model], the 3 minute camera test passed. It ran at [ACE TO FILL 1: average] frames per second on average and [ACE TO FILL 1: lowest] at the lowest. My brows rose [ACE TO FILL 1: raise %] and lowered [ACE TO FILL 1: lowering %] against my resting face, and the points sat on my brows, eyes, and nose. In Three Cups, Abol took [ACE TO FILL 1: number] tries, Tona [ACE TO FILL 1: number], and Baraka [ACE TO FILL 1: number]. That is one person in one room, so it is not an accuracy number.

**B. If it failed or only partly worked**

**On my own laptop** [ACE TO FILL 1: the model], with my phone as the camera, the 3 minute camera test has not passed yet. The first try stopped because the computer was too slow. Two later ones ran the full 3 minutes, and the speed held: 29 pictures a second read by SmartSpectra, with no errors. My brows rose 26.1% in both, over the 15% mark. My frown did not pass: 3.2%, and the mark is 5%. In the last run I was not really trying to frown, so its frown number says nothing. I did not lower the mark. [ACE TO FILL 1: if you ran it again, the newest numbers in place of these.] This part did work live: [ACE TO FILL 1: what the video really shows]. [ACE TO FILL 1: keep this sentence only if it is true: "Kindib could not read my frown, so it left the Tona cup out and said so, as it does for anyone."] That is one person in one room.

<!-- END OF THE CAMERA PARAGRAPH -->

Before that, photos and a few clips of real people went through the SDK's model file, outside SmartSpectra. That is not a camera result, but it found real faults, such as a sinking eyelid that read as raised brows. The [numbers and sources](https://github.com/aminsherif/nefastide-smartspectra/blob/main/FACE_MODEL_CHECK.md) are in the repository.

## Prize Categories

### Best Accessibility or Wellbeing Use

This is the main one. Kindib is for people learning American Sign Language, hearing or Deaf. A learner can get the signs right and still say the wrong thing. A [study of ASL questions](https://mavmatrix.uta.edu/linguistics_tesol_dissertations/73/) measured six native Deaf signers. Their brows went up 21% for yes or no questions and down 30% for questions like WHERE. It says that ASL courses do not teach the face well enough.

- **A face it can't read does not lock you out.** Frowns are hard to read: in photos and clips, five of nine people's frowns were too small for Kindib. After three tries you can go on without that cup. The app says so, and never counts it as served.
- **A lost face is not a wrong answer.** The guest says they couldn't see you, and you sign again.
- **Nothing depends on hearing or on color.** Sound starts off and every sound has a caption. Each movement has its own stitch shape.
- **It works from the keyboard,** at 200% zoom, and with your system's reduced motion and high contrast. The guest's answers are announced for screen readers.

**What it can't do.** It never reads the hands, so it can't tell you if a sign was right. It is three lines and three rules, not a course. The lines are ASL in an Ethiopian setting, not Ethiopian Sign Language. No signer has reviewed any of it yet. [ACE TO FILL 3: change this only if one has. Name them only with their permission, and say what they changed.]

It was checked with automated tests and an accessibility checker. No Deaf person has tried it yet, and nobody has used it with a real screen reader. [ACE TO FILL 3: change this sentence only if someone has.] Signer review comes next.

### Best Game or Interactive Experience

You play Three Cups with your face. It moves the pot and the guest while you sign, and it decides the answer. The fun is in getting it wrong: forget your eyebrows, and you have just told your guest what they want.

## Consent and Data Handling

**Consent.** The app opens on two boxes: "I am 18 or older" and "I agree that the webcam may be used for face landmarks and talking detection." Without both, only a version with no camera opens. The camera is on from Start until you press Esc, go back, or close the app. **Withdraw agreement** in Settings takes your consent back, and the app asks again every time it is opened.

**Storage and deletion.** No webcam video or photo is ever saved. Everything else stays on your computer:

| What | Where | How to delete it |
| --- | --- | --- |
| Your agreement, the calibration, the current run, a key you typed | Only while the app is open | Close the app |
| Your key, if you save it | Encrypted in the app's data folder, or plain text in `.env` | **Remove saved key** in Settings, or delete it from the file |
| Cloth picture, reports, test results, a recorded clip | Where you choose, only when you press save | Delete the file |
| Your settings, such as the theme and the camera | The app's local storage | Delete the app's data folder |

Two of those files can hold face points, as dots with no picture, and only if you ask: a recorded clip, and a camera test when you tick its map box. That is still data about your face.

**Retention.** Saved files and a saved key stay until you delete them, also if you withdraw your agreement.

**Sharing.** Kindib has no server, no accounts, and no analytics, and it uploads nothing itself. The SmartSpectra SDK gets the camera frames and your key inside the app. Presage says it computes the metrics on the device and uses the internet to check the key. I have not inspected that traffic.

**Telemetry.** It is on by default in the SDK. Kindib starts the SDK with `enableTelemetry: false`, and Presage says that it then [transmits nothing for telemetry](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy). The SDK also makes its own `SmartSpectraSDK` folder in the app's cache. [ACE TO FILL 2: after the real run, say what is in that folder, or delete this bracket.]

**AI services.** None in the app.

**What it is not for.** Kindib is not a medical device, makes no health claims, and does not judge emotion. Do not use it to watch anyone who has not agreed.

## Agent Session

An AI coding tool helped write the code, and the commits say so. [ACE TO FILL 8: one sentence on what you decided and what it did.]

[ACE TO FILL 8: optional. Upload a transcript at https://dev.to/agent_sessions/new, remove keys, your email, and private paths, press Make Public, and embed it here. Or delete this line.]
