---
title: "[ACE TO FILL: headline. Working option: Kindib: in sign language, your eyebrows ask the question]"
published: false
tags: "[ACE TO FILL: the challenge's required tags]"
cover_image: "[ACE TO FILL: a real-camera screenshot, or public/og.jpg, which is drawn art]"
---

<!--
DRAFT. NOT PUBLISHED. Do not post until every [ACE TO FILL: ...] is replaced or its line is deleted.
Aim: Best Accessibility or Wellbeing Use first, Best Overall Human-Sensing App second.
Every claim outside the brackets was checked against this branch. If the code changes, check them again.
-->

[ACE TO FILL: check the challenge's submission template, and its rule on saying where AI tools helped. Match both.]

In American Sign Language, YOU WANT COFFEE can tell someone they want coffee or ask them if they do. The signs are the same. Raised eyebrows make it the question.

You can't see your own eyebrows while you sign. **Kindib** (ቅንድብ, Amharic for "eyebrow") is a practice mirror for that part. Presage SmartSpectra reads your brows and head from the webcam, and a drawn guest at a coffee table answers what your face said.

[ACE TO FILL: one or two sentences, in your own words, on why you made this.]

## Demo

- **Video:** [ACE TO FILL: link, under 90 seconds, with captions in the video]
- **Try it with no camera:** [Three Cups](https://aminsherif.github.io/nefastide-smartspectra/replay.html#three-cups). It is labeled SIMULATED, because you pick the face with a button. [ACE TO FILL: merge the branch first. Until then this link shows an older version.]
- **Code:** [github.com/aminsherif/nefastide-smartspectra](https://github.com/aminsherif/nefastide-smartspectra)

[ACE TO FILL: real-camera screenshot of Three Cups, with LIVE in the header. If you have none, use media/same-signs-two-faces.png and write under it that it is simulated]

## What happens

You host an Ethiopian coffee ceremony with three cups: abol, tona, and baraka. For each cup you sign one short line, and a drawn guest answers what your face said.

- **Abol, YOU WANT COFFEE.** Raise your brows and the guest says yes, so you pour. Keep a neutral face and the guest says "Oh, do I?" The cup stays empty.
- **Tona, SUGAR WHERE.** This one needs lowered brows.
- **Baraka, NO.** The guest asks if the coffee is finished. Shake your head and they stay. Nod, and they get up to leave.

There is no score. If the camera loses your face, the guest says they couldn't see it, and you sign the line again.

Each line also weaves a strip of cloth from your brow and head movement. You can save the cloth at the end. It holds the movement and no picture of you.

The desktop app also has a live mirror, practice cards, and a self test.

## How it uses SmartSpectra

Kindib is an Electron app on the SmartSpectra Node SDK. It asks for two metrics, `FACE_LANDMARKS` and `TALKING`. The landmarks do the work, and talking only shows a hint in the live mirror.

Faces differ, so it starts with a 7.5 second calibration: neutral, brows up, brows lowered. After that it reads 15 landmark points.

- A brow signal must get 60% of the way from your neutral face to your own raised or lowered face, and stay there for 250 ms.
- A shake or a nod needs two changes of direction inside 1.6 seconds.
- In Three Cups, a question is read from the brows first and an answer from the head first. The one you held longest over the four seconds decides what the guest understood.

The readings also lift the coffee pot while you sign, so you see your face doing something before the answer comes.

## Accessibility

- **Sound is off until you turn it on.** Every sound has a caption, such as [coffee pours], either way. The app never needs hearing.
- **Color is never the only sign.** Each movement has its own stitch shape, and the finished cloth is also described in words.
- **It works from the keyboard,** and the single-key shortcuts can be turned off. When a button goes away, focus moves to the next button or the page title.
- **Changes are sent to screen readers as short, polite messages:** the guest's answer, each calibration step, a lost face, and a face that is back.
- **Reduced motion is respected,** from the system setting or a switch in the app. The cup is simply full, with the same words beside it.
- **Four themes,** including high contrast, which comes on by itself if your system asks for more contrast.
- **Large enough to read and press.** Words are at least 14 px, and the buttons in the game and the replay are at least 44×44 px, down to a 320 px wide screen.
- **One problem, one message, one button.** A closed privacy shutter or an unplugged camera doesn't cost you a cup you already served.

These were checked with automated tests, an accessibility checker, and a browser. No screen reader user has tried it, and no Deaf person has tested it. [ACE TO FILL: change this sentence only if one of them has.]

## Live, recorded, or simulated

The label follows the source, on the screen and in saved files. Webcam runs say **Live**. Runs with buttons say **Simulated**. In the replay, a clip saved from a camera says **RECORDED SAMPLE**, and the built-in one says **SIMULATED SAMPLE**, because a script generated its face points.

The app doesn't save webcam video. A saved clip holds the 15 points and their times. The SDK is started with telemetry off.

## Results on my laptop

[ACE TO FILL: use only numbers from your saved files on the Lenovo L13 Yoga, Windows. Delete any line you did not measure.]

- Camera test, 3 minutes: [ACE TO FILL: pass or fail, average and lowest camera frame rate]
- Presage SmartSpectra readings: [ACE TO FILL: face readings per second, brow raise %, brow lowering %, any error codes]
- Latency: [ACE TO FILL: median detection time from the Self test file. It includes your own reaction time, so do not call it SDK latency.]
- Self test, 24 prompts: [ACE TO FILL: right, wrong, not scored. This is how well Kindib read one face, not a signing score.]
- Landmark points on a real face: [ACE TO FILL: did all 15 sit in the right place with Show numbers on?]

The 297 automated tests pass. They use generated face points, so they say nothing about a real camera.

## What it can't do

- It reads the face and never the hands, so it can't tell you if a sign was right.
- The grammar is simplified, and the example lines are fixed.
- It doesn't judge emotion or health, and it is not a medical device.
- The lines are ASL in an Ethiopian setting. They are not Ethiopian Sign Language.
- The Ethiopian Sign Language cards are drafts, and each one says **Draft — awaiting signer review**.
- No signer has reviewed the ASL lines either. [ACE TO FILL: ASL and EthSL signer review. Name the reviewer only with their permission, and say what they changed. If nobody has reviewed it, leave the sentence as it is.]

## Related work

[BrowUp](https://dev.to/ali_hamza_4bd92ee9f67e78702/browup-in-sign-language-your-eyebrows-are-grammar-now-you-can-see-yours-p19), from the November round of this challenge, also teaches the facial grammar of ASL. It gives a verdict on whether you held a marker for the whole sentence. In Kindib, a guest answers what your face said.

[ACE TO FILL: the headline and BrowUp's title share the same opening words. Keep it or pick another.]

## Next

Signer review comes first, for both languages. Then a screen reader pass with people who use one. [ACE TO FILL: anything else you plan to do]
