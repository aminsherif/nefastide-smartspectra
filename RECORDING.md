# Recording notes

For Ace, before and during the demo video. Judges want [JUDGE.md](JUDGE.md).

## Demo video script, 81 seconds

Calibrate before you record. Start on the Three Cups screen with the first line up, the camera on, and **LIVE** in the header. Each line takes 6 seconds from the press: a 2 second countdown, then 4 seconds of signing. The times below come from those numbers and have not been rehearsed.

| Time | On screen | Say |
| --- | --- | --- |
| 0:00–0:08 | Raise your brows, then lower them. The rail on the table edge follows. | "In sign language, your eyebrows ask the question. This is my face, live." |
| 0:08–0:18 | **Abol.** Sign YOU WANT COFFEE with a neutral face. "Oh, do I?" The cup stays empty. | "I signed 'you want coffee' and forgot my eyebrows. So I told my guest." |
| 0:18–0:29 | **Ask again**, with raised brows. The pot lifts, the cloth turns green, [coffee pours]. | "Same signs, brows up. Now it's a question. And every sound is written on the wall." |
| 0:29–0:39 | **Tona.** SUGAR WHERE, with lowered brows. | "'Where' questions need lowered brows." |
| 0:39–0:50 | **Baraka.** Shake your head. The guest stays. | "Is it finished? I shake my head: no. So my guest stays for the last cup." |
| 0:50–1:03 | The three cups under the cloth. **Save the cloth**, point at **Live**, then **Save run report**. | "My face wove this. It holds movement, never a picture of me. The report has no photo and no key." |
| 1:03–1:12 | `replay.html#replay`, with **SIMULATED SAMPLE** in view. | "No camera? This replay is simulated, and it says so." |
| 1:12–1:21 | Back to the table, or the title. | "It reads the face only, not the hands. No signer has reviewed it yet, and that's the next step. Kindib means eyebrow." |

- The rules ask for consent and a live signal. If it helps, open on the two agreement boxes for 3 seconds and say "It asks before it uses my camera", then cut to the rail moving with your brows by second 10 and name Presage SmartSpectra. That makes about 84 seconds. Stay under 90.
- If a take needs a cut, cut between cups, never inside a line.
- If a line goes wrong, keep it or record the whole cup again. Do not put button footage in a live shot.
- Add captions to the video itself. This is an app about sign language.
- Do not say an accuracy number, a frame rate you did not measure, or a quote from a signer.

## Friday pre-flight, on the laptop

Use this branch, not `main`:

```powershell
git fetch origin claude/three-cups-live-guest
git checkout claude/three-cups-live-guest
git pull
npm.cmd install
npm.cmd run check
npm.cmd start
```

- [ ] **Real webcam.** Run Camera test for the full 3 minutes and press **Save results**. If it fails, fix what it names before you record. Turn on **Show numbers** and check that the points sit on your brows, eyelids, nose, chin, and cheeks.
- [ ] **SmartSpectraSDK folder.** After that real run, look in the `SmartSpectraSDK` folder in the app's cache folder (search `%APPDATA%` and `%LOCALAPPDATA%` for the name). `DEV_POST_DRAFT.md` has a bracket for what is in it. Share no file from it.
- [ ] **Leave while it starts.** On each camera screen, press Start and then Esc at once. The webcam light should be off within a few seconds and stay off.
- [ ] **Table-edge rail.** Open Three Cups and calibrate. Raise and lower your brows: the rail should pass the diamond on the correct side. Look away: it should go dashed and say "no face seen".
- [ ] **"Guest sees" line.** While you sign, the line under your picture should name the face you are making.
- [ ] **Tibeb pattern.** The woven trim on the table, shawl, and cups should be even stepped diamonds, not smeared or flickering. Check at the size you will record.
- [ ] **Third-cup pour.** On Baraka, the pot should lift as you shake your head, and the coffee should land in the third cup, not beside it.
- [ ] **Sound captions.** [coffee pours] and [cup clinks] should show with the sound on and with it off. The button should say **Sound off** each time the app is opened. The desktop app forgets the theme, the sound, the motion and shortcut switches, the camera choice, and your agreement when it closes, so set them again before you record.
- [ ] **Recovery.** Between two cups, close the privacy shutter. After about 5 seconds the wall should say "Your guest can't see your face." Open it, and **Sign the line** should come back by itself.
- [ ] **Recovery elsewhere.** In Practice, close the shutter during the calibration. After about 5 seconds it should say "Kindib can't see your face." Open it, and the calibration should start again by itself. Then open a card, close the shutter, and press Restart Camera. The same card should come back.
- [ ] **Unsaved run.** After one cup, close the window. The app should ask. **Go back** should leave everything as it was.
- [ ] **Save the cloth.** The page should say "Cloth picture saved." The picture should say **Live**, and the file should be `kindib-cloth-live.png`.
- [ ] **Save run report.** Open the JSON. It should say `"source": "camera"` and `"label": "Live"`, and match the faces you made.
- [ ] **Privacy.** Do not open Settings or `.env` while recording. "Saved:" shows the full folder path, so save somewhere without your name in it.
- [ ] **Light and noise.** Put a light in front of you, close other camera apps, plug in the charger, and turn off notifications.
