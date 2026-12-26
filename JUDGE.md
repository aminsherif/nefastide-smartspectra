# Judge notes

In Kindib (ቅንድብ, Amharic for "eyebrow"), you host an Ethiopian coffee ceremony in sign language, and a drawn guest answers what your eyebrows and head said.

**Why three cups?** In Ethiopia, coffee is served in three rounds: abol (first), tona (second), and baraka (third, the blessing). Staying for the third is part of being a good guest. In Kindib each round is one rule of facial grammar: raised brows for a yes or no question, a nod for yes, a head shake for no.

**The idea in two presses.** Sign YOU WANT COFFEE with a neutral face, and the guest says "Oh, do I?" Sign the same line with raised brows, and the guest says "Yes, please!" and you pour. The signs did not change. Your eyebrows did.

**What SmartSpectra does.** In the desktop app it reads your brows and head from the webcam. You see your own brows drawn on your picture, in the color of the thread they are weaving. The same reading lifts the pot and decides what the guest understood. Without it there is no live version.

**Why not just a webcam?** A webcam alone can show you your face, like a mirror. It cannot tell you what your face said, and you cannot watch a mirror and sign to someone at the same time. SmartSpectra turns the picture into face points, again and again while you sign, and warns when the room is too dark, a second face is there, or you have turned away. Kindib compares those points with your own calibrated face, and the guest answers.

**How to run it live.** You need Windows, a webcam, and your own Presage API key: [Windows setup](README.md#2-windows-setup). There is no account and no login.

**What is not proven.** One camera test has passed, by one person on one laptop. It has no nod in it, and the nod in Three Cups was missed in its first real run. It was rebuilt with made-up faces, and not tried on a camera since. No accuracy number and no signer review exists yet, so none is given here. It reads the face only, never the hands.

## 90-second tour, no camera and no key

1. Open [Three Cups](https://aminsherif.github.io/nefastide-smartspectra/replay.html#three-cups). It says **SIMULATED**, because you pick the face with a button.
2. The line is YOU WANT COFFEE. Pick **Neutral face**. The guest says "Oh, do I?" and the cup stays empty.
3. Pick **Raised brows**. The signs are the same, but now they ask, so the coffee is poured. Both meanings are shown side by side. The front edge of the table passes its mark. Here that is simulated. In the desktop app, SmartSpectra moves it from your own face.
4. The sound starts off, and the captions on the wall, such as [coffee pours], tell the same story. Press **Sound off** to turn it on. The captions stay.
5. Play the other two cups. On the second, a neutral face gets "Sugar? Is that a yes?" and a nod gets the sugar. On the third, try **Nod** first and the guest gets up to leave.
6. At the end, each cup stands under the part of the cloth it wove. A saved cloth says **Simulated**.
7. Open [the replay](https://aminsherif.github.io/nefastide-smartspectra/replay.html#replay) and press Play. It says **SIMULATED SAMPLE**. **Colors, keys, and motion** at the bottom has the other themes, High contrast too. The same guest shows the face. The face points come from a script and run through the same signal rules as the camera.

## Live or simulated?

**Live** means the webcam, through the SmartSpectra SDK, in the desktop app only. **Simulated** means faces picked with buttons, or points made by a script. The label is on the screen, in the saved cloth picture, and in every saved file.

## The two prize categories

**Best Accessibility or Wellbeing Use** (the main one). It is a practice mirror for people learning American Sign Language, about a part of the grammar that is on the face. The sound starts off, and every sound has a caption either way. Each movement has its own stitch shape, so the cloth does not depend on color. It never asks for a frown, the reading that failed for most people in our check, and any cup can be skipped. A lost face gets "Your guest could not see your face" and another try, not a wrong answer. A closed privacy shutter, an unplugged camera, or a refused key gets one plain message and one main button on every camera screen, and a cup that was served stays served. All three cups can be played with the keyboard alone, and at 200% zoom the guest, the words, and the button fit in one window. No Deaf person or screen reader user has tested it yet.

**Best Game or Interactive Experience.** Three Cups is played with your face. Kindib asks the SmartSpectra SDK for face landmarks, and in Live mirror for a talking flag, and nothing else. A 5 second calibration learns your own neutral face and raised brows. Live brow and head movement then lifts the pot, moves the rail on the table edge, decides what the guest understood, and weaves the cloth.

## Consent and data, in short

The app asks for your age and your agreement before any camera screen, every time it is opened. It saves no video and no photo. SDK telemetry is off (`enableTelemetry: false` in `src/camera/face-session.mjs`), and there is no AI service. Files are saved only when you press save. Two of them can hold face points, as dots with no picture, and only if you ask. The full list is in the README under [Consent and data handling](README.md#8-consent-and-data-handling).

## Limits

- Face only. The hands are never read, so Kindib cannot tell if a sign was right.
- It does not judge emotion or health, and it is not a medical device.
- The lines are ASL in an Ethiopian setting. No signer has reviewed them.
- Every Ethiopian Sign Language card says **Draft — awaiting signer review**.
- One 3 minute Camera test has passed, on December 25: 29.0 face readings a second, brow raise 32.7%, brow lowering 5.8% against a mark of 5%. Four tests before it did not pass. That is one person in one room. Three Cups does not use the brow lowering. Kindib has not been tried with a screen reader. Photos and clips of real people were run through the SDK's face model outside SmartSpectra. [That is not a camera result](FACE_MODEL_CHECK.md).
- Some clear frowns may read as too small. In photos and clips, five of nine did ([numbers](FACE_MODEL_CHECK.md)). So Three Cups asks for a nod in its second cup. Only Practice, Live mirror, Self test, and the Camera test read a frown.
- The automated Windows check runs on GitHub, with a fake webcam. The [screen reader checklist](SCREEN_READER_CHECK.md) is ready for a person.
