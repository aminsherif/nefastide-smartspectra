# Judge notes

This page is a tour of Kindib (ቅንድብ, the Amharic word for eyebrow). It does not report a camera result, an accuracy number, or a signer review. None of those have been done.

## 60-second tour of the public sample

1. Open [the public page](https://aminsherif.github.io/nefastide-smartspectra/replay.html). It opens on **Three Cups**. This version has no camera, and it is labeled **SIMULATED**.
2. The line is YOU WANT COFFEE. Pick **Neutral face**. The guest says "Oh, do I?" and the cup stays empty.
3. Pick **Raised brows**. The signs are the same, but now it is a question, so the coffee is poured. Both meanings are shown side by side.
4. Watch the cloth on the table. Each face weaves its own pattern, and the finished cloth can be saved at the end as a picture marked **Simulated**. On this page the movement is made up. In the desktop app it is your own.
5. Play the other two cups. On the third, try **Nod** first and the guest gets up to leave. Keys 1 to 5 pick a face and Enter goes on. Turn the sound off: the captions, such as [coffee pours], stay the same. The end shows the three cups side by side under the cloth.
6. Press **See the face signals** for the replay, or open `replay.html#replay`. The label is **SIMULATED SAMPLE**. Press Play and the sentence changes as the generated face moves. Press 1 to 9 to jump, and `?` for the shortcuts. **Load sample** opens a `kindib-sample-v1` file, and a recorded one is labeled **RECORDED SAMPLE**.

The page does not open a camera and does not ask for an API key. Paper, Slate, Forest, and High contrast are built in. The choice is stored only as `theme` in `kindib.prefs`.

## What to look for in the desktop app

Home says when a calibration is held in memory, and, on the desktop app only, whether a key is ready. The key can be a saved key, a key typed for this session, or `SMARTSPECTRA_API_KEY` in `.env`. The web page omits the key line.

Camera test is a 15 second check of the setup, then a 3 minute check of frame rate and brow movement. Live mirror shows one example sentence, the last five sentence changes, and an ASL / EthSL toggle. Three Cups is a coffee ceremony where a drawn guest answers your face, so a neutral face leaves the cup empty and raised brows get it poured. Practice shows the same signs under two faces, then has six cards in each language plus a grammar contrast drill. Self test is 24 face prompts and is not a signing score.

No real webcam or real face has been recorded for this checkout. The Windows run is a GitHub machine with a fake webcam.

## The two tracks, in plain words

**Best Overall Human-Sensing App.** Kindib asks the SmartSpectra SDK for face landmarks and a talking flag only. A 10 second calibration sets brow thresholds for that face. Live mirror, Three Cups, Practice, and Self test use those signals. Judge mode can replay the same path from a sample, with no camera.

**Best Accessibility or Wellbeing Use.** The face changes the grammar of a short example: a statement, a yes/no question, a wh-question, a negation, or an affirmation. Only the statement and the yes/no question use the same signs. The other examples also add a sign. The app is a practice mirror for people learning American Sign Language, with draft Ethiopian Sign Language cards. It does not read hands. It does not claim to judge emotion or health, and it is not a medical device. A blocked face is "Not scored." It is not counted right or wrong.

## Limits

- The app reads the face only.
- Every Ethiopian Sign Language card says "Draft — awaiting signer review". No signer has reviewed the ASL cards either.
- Nothing here has been tested on a real camera, a real face, a signer, or a screen reader. On Windows it has only been opened by GitHub with a fake webcam.
- The built-in judge sample is generated landmarks. A recorded sample, if someone loads one, is landmark points only. It is not a video.

## 2-minute demo outline

| Time | What to show |
| --- | --- |
| 0:00 | Desktop app, Three Cups, camera on. Sign YOU WANT COFFEE with a flat face. The guest says "Oh, do I?" and the cup stays empty. |
| 0:15 | Same signs, brows up. The pot lifts and the cloth turns green while your brows rise, then the coffee pours. Keep the sound on. Point at the two meanings shown side by side. |
| 0:30 | Second cup: SUGAR WHERE with lowered brows. Third cup: nod by mistake so the guest gets up, then shake your head so they stay. |
| 0:55 | The finished cloth. Say that every stitch is a moment of your own face, and press **Save the cloth**. |
| 1:10 | Camera test: show the saved report from this laptop, if there is one. |
| 1:25 | The replay at `replay.html#replay`. Point at **SIMULATED SAMPLE** and show "How the face changes the sentence." |
| 1:45 | Say the limits out loud: face only, ASL lines in an Ethiopian setting, EthSL drafts, no signer review yet. |

Do not add an accuracy percent, a frame-rate result, or a quote from a signer. Those do not exist yet.
