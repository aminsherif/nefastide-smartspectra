# Recording notes

For Ace, before and during the demo video. Judges want [JUDGE.md](JUDGE.md).

## Demo video script, 81 seconds

Calibrate before you record. Start on the Three Cups screen with the first line up, the camera on, and **LIVE** in the header. Each line takes 6 seconds from the press: a 2 second countdown, then 4 seconds of signing. The times below come from those numbers and have not been rehearsed.

| Time | On screen | Say |
| --- | --- | --- |
| 0:00–0:10 | Raise your brows, then lower them. The lines on your brows and the rail on the table edge follow. | "In sign language, your eyebrows ask the question. Presage SmartSpectra is reading mine, live, from this webcam." |
| 0:10–0:21 | **Abol.** Sign YOU WANT COFFEE with a neutral face. "Oh, do I?" The cup stays empty. | "In Ethiopia, coffee comes in three rounds, and a good guest stays for the third. Round one: I forgot my eyebrows, so I told my guest." |
| 0:21–0:33 | **Ask again**, with raised brows. The thread on your brows and in the cloth turns green. The pot pours. | "Same signs, brows up. Now it's a question." |
| 0:33–0:44 | **Tona.** SUGAR WHERE, with lowered brows. | "'Where' needs lowered brows." |
| 0:44–0:56 | **Baraka.** Shake your head. The guest stays. | "Is it finished? I shake my head: no. So my guest stays for the last cup." |
| 0:56–1:07 | **Finish.** The three cups under the cloth. Press **Save the cloth**. | "My face wove this. It holds the movement, never a picture of me." |
| 1:07–1:21 | Cut to the agreement screen with its two boxes. | "It asks before it uses my camera, and saves no video. It reads the face, not the hands, and no signer has reviewed it yet. That's the next step. Kindib means eyebrow." |

- Everything in the video is live, so nothing in it needs a "simulated" label. The no-camera page is a link in the post, not a scene here.
- Move your brows as large as is natural. The camera picture is only a quarter of the screen.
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

- [ ] **Real webcam.** Run Camera test for the full 3 minutes and press **Save results**. If it fails, do what the message says and press **Run again**. Turn on **Show numbers** and check that the points sit on your brows, eyelids, nose, chin, and cheeks.
- [ ] **SmartSpectraSDK folder.** After that real run, look in the `SmartSpectraSDK` folder in the app's cache folder (search `%APPDATA%` and `%LOCALAPPDATA%` for the name). `DEV_POST_DRAFT.md` has a bracket for what is in it. Share no file from it.
- [ ] **Leave while it starts.** On each camera screen, press Start and then Esc at once. The webcam light should be off within a few seconds and stay off.
- [ ] **Lines on your brows.** In Three Cups, two lines on your picture should sit on the inner half of your brows and move with them. If they sit anywhere else, the point numbers are wrong: do not record, and write down what you saw.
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
