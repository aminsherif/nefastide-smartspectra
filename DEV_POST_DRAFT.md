---
title: "Kindib: raise your eyebrows, or nobody gets coffee"
published: false
tags: devchallenge, presagechallenge
cover_image: "[ACE TO FILL 7: a real-camera screenshot, or public/og.jpg, which is drawn art]"
---

<!--
DRAFT. NOT PUBLISHED. Delete this comment before you post.

THE GAPS, IN THE ORDER TO FILL THEM. Search for "ACE TO FILL" to find each one.
 1. Done: the camera test that passed on December 25, with the numbers Ace read from the screen. Compare them with your saved file once.
 2. What is in the SmartSpectraSDK folder after a real run, or delete that sentence.
 3. If a signer has looked: change the two sentences that say nobody has. If not, just delete the brackets.
 4. Two or three sentences of your own: why you made this, and coffee at your home.
 5. The video, under 90 seconds, with captions.
 6. One real-camera screenshot.
 7. The cover image, at the top.
 8. One sentence on what you decided and what the AI tool did. The transcript is optional.

BEFORE YOU PRESS PUBLISH
 - Merge the branch into main. Every repository link points at main. HANDOFF.md, section 8, lists them.
 - Open the link to the eyebrow study once. Claude Code could only read its summary in search results.
 - No "ACE TO FILL" is left, and published is true.
 - Only the first post you submit counts. Deadline: Monday, Dec 28, 2026, 10:59 AM in Addis Ababa.

The headings are the official template's, in its order. Keep them.
-->

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

## What I Built

In American Sign Language, YOU WANT COFFEE can be a statement or a question. The signs are the same. Raised eyebrows make it a question, and you can't see your own eyebrows while you sign.

**Kindib** (ቅንድብ, Amharic for eyebrow) is a small game for practicing that. You host an Ethiopian coffee ceremony. You sign one short line for each cup, Presage SmartSpectra reads your face from the webcam, and a drawn guest answers what your face said.

Coffee comes in three rounds, and each one is a rule of the face.

- **Abol, the first cup.** You sign YOU WANT COFFEE. Raise your brows and the guest says "Yes, please!" Forget them and the guest says "Oh, do I?" and the cup stays empty.
- **Tona, the second cup.** The guest asks if there is sugar. You sign SUGAR and nod, twice. With a still face they say "Sugar? Is that a yes?"
- **Baraka, the third cup.** The guest asks if the coffee is finished. Shake your head and they stay. Nod and they get up to leave.

[ACE TO FILL 4: two or three sentences in your own words. Why did you make this? What is the coffee ceremony like at your home?]

## Demo

[ACE TO FILL 5: the video, under 90 seconds, with captions. It has to show the live signal.]

The voice in the video is an AI voice. I added it after filming, to fit the real clips.

[ACE TO FILL 6: a real-camera screenshot of Three Cups with LIVE in the header. If you have none, use media/same-signs-two-faces.png and write under it that it is simulated.]

You can [play Three Cups in the browser](https://aminsherif.github.io/nefastide-smartspectra/replay.html#three-cups) with no camera and no key. It says SIMULATED, because there you pick the face with a button. The live version is the desktop app.

## Code

[github.com/aminsherif/nefastide-smartspectra](https://github.com/aminsherif/nefastide-smartspectra), under the MIT license. The [setup for Windows](https://github.com/aminsherif/nefastide-smartspectra#2-windows-setup) is in the README. You need your own Presage API key, and there is no login. The [notes for judges](https://github.com/aminsherif/nefastide-smartspectra/blob/main/JUDGE.md) have a 90 second tour.

The repository has the name of my first idea, NefasTide, a breathing companion. Both were made after the entry period opened on December 9.

[BrowUp](https://dev.to/ali_hamza_4bd92ee9f67e78702/browup-in-sign-language-your-eyebrows-are-grammar-now-you-can-see-yours-p19) from the November round also teaches the facial grammar of ASL. It gives you a verdict. In Kindib a guest answers you.

## How It Responds to Human Signals

Kindib uses expression signals, not pulse or breathing. The app gives the webcam stream to the SmartSpectra Node SDK ([the code](https://github.com/aminsherif/nefastide-smartspectra/blob/main/src/camera/face-session.mjs)). The SDK sends back `FACE_LANDMARKS`, the points of your face, many times a second. One side screen also uses `TALKING` for a hint.

1. **It learns your face first.** You hold a neutral face and then raised brows, 5 seconds in all.
2. **It follows you while you sign.** Two lines sit on your brows in your camera picture. The coffee pot lifts as you get closer to your own mark.
3. **It decides what you said.** Your brows have to go 60% of the way to your own mark and stay there for a quarter of a second. A nod is your head going down and up again, twice. One look down is not a yes. The guest answers the face you held longest. The [exact rules](https://github.com/aminsherif/nefastide-smartspectra#4-how-each-signal-is-used) are in the README.

A plain webcam can show you your face. It can't tell you what your face said.

**What failed, and what I changed**

I tested it on my own laptop with my phone as the camera. The first test stopped because the computer was too slow. SmartSpectra kept up with only 13 of 29 pictures a second. I made the app ask for less and draw less, and set Windows to best performance. The next two tests held 29 for the full 3 minutes. I don't know which change helped.

My raised brows passed in both. My frown did not. The first time it read 3.2%, and the mark is 5%. My face was small in the picture and my eyes were half shut, and that may be why. So now the app asks you to come closer and keep your eyes open. The second time I wasn't really trying to frown.

I tried again in dim light with an older version, and my frown read 4.2%. That was another fail. I did not lower the mark.

Then I put a lamp in front of me, sat closer, and ran the newest version. That test passed. My brows rose 32.7% and my frown read 5.8%, so it only just cleared the mark. SmartSpectra gave 29 face readings a second for the full 3 minutes. I changed the light, my seat, and the version together, so I can't say which one helped. This is one person in one room, not an accuracy number.

The frown was still my weakest reading, and the coffee game needed a stronger one than the test. So I took it out of the game. The second cup now asks for a nod, which is a much bigger movement. The practice cards still use the frown.

## Prize Categories

### Best Accessibility or Wellbeing Use

This is the main one. Kindib is for people learning American Sign Language, hearing or Deaf. You can get every sign right and still say the wrong thing with your face. A [study of ASL questions](https://mavmatrix.uta.edu/linguistics_tesol_dissertations/73/) measured eyebrows in 270 signed sentences, and it says that ASL courses do not teach the face well enough.

- **The game never asks you to frown.** In photos and clips of nine people, run through the SDK's face model outside SmartSpectra, [five frowns were too small](https://github.com/aminsherif/nefastide-smartspectra/blob/main/FACE_MODEL_CHECK.md) for Kindib. A nod is easier to see. You can also skip a cup.
- **A lost face is not a wrong answer.** The guest says so, and you sign again. There is no score.
- **You don't need sound or color.** Sound starts off, and every sound has a caption. Each movement weaves its own stitch shape into a cloth that you can keep.
- **You can play with only the keyboard.** It also works at 200% zoom, with reduced motion, and with high contrast.

It never reads your hands, so it can't tell you if a sign was right. It is three lines, not a course. The lines are ASL in an Ethiopian setting, not Ethiopian Sign Language.

No signer has reviewed it yet. [ACE TO FILL 3: change this only if one has. Name them only with their permission, and say what they changed.] No Deaf person has tried it, and nobody has used it with a real screen reader. [ACE TO FILL 3: change this only if someone has.]

### Best Game or Interactive Experience

You play with your face. It lifts the pot, moves the guest, and decides the answer. The fun is in getting it wrong. Forget your eyebrows and you have just told your guest what they want.

## Consent and Data Handling

**Consent.** The app opens with two boxes. One says "I am 18 or older" and the other says "I agree that the webcam may be used for face landmarks and talking detection." Without both, only a version with no camera opens. The camera turns on when you press Start. It turns off when you press Esc, go back, or close the app. You can take your agreement back in Settings, and the app asks again every time you open it.

**Storage.** Kindib never saves webcam video or photos. What it learned about your face stays in memory until you close the app. The cloth, reports, and test results are saved only when you press save. Two of those files can hold face points, as dots with no picture, and only if you ask. That is still data about your face. Your settings stay on your computer. A key you save in the app is encrypted. A key in the `.env` file is plain text.

**Retention and deletion.** Saved files, settings, and a saved key stay until you delete them, even if you take your agreement back. Delete the files yourself. A button in Settings removes the saved key. Deleting the app's data folder removes the settings.

**Sharing.** Kindib has no server, no accounts, and no analytics, and it uploads nothing itself. The SmartSpectra SDK gets the camera frames and your key inside the app. Presage says it computes the metrics on your device and uses the internet to check the key. I have not inspected that traffic.

**Telemetry.** The SDK has it on by default. Kindib starts the SDK with `enableTelemetry: false`, and Presage says that then [nothing is sent for telemetry](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy). The SDK also makes its own `SmartSpectraSDK` folder in the app's cache. [ACE TO FILL 2: after the real run, say what is in that folder, or delete this bracket.]

**AI services.** The app uses none.

Kindib is not a medical device. It makes no health claims and does not judge emotion. Do not use it to watch anyone who has not agreed.

## Agent Session

An AI coding tool helped write the code, and the commits say so. [ACE TO FILL 8: one sentence on what you decided and what it did.]

[ACE TO FILL 8: optional. Upload a transcript at https://dev.to/agent_sessions/new, remove keys, your email, and private paths, press Make Public, and embed it here. Or delete this line.]
