# Recording notes

For Ace, before and during the demo video. Judges want [JUDGE.md](JUDGE.md).

## Demo video script, 78 seconds

Calibrate before you record. Start on the Three Cups screen with the first line up, the camera on, and **LIVE · SMARTSPECTRA** in the header. From the press to the guest's answer takes about 6.5 seconds: a 2 second countdown, 4 seconds of signing, and a short wait. These times were played through on December 25, after the restyle, on the real screens with a drawn stand-in face, not with a person.

| Time | On screen | Say, and put in the captions |
| --- | --- | --- |
| 0:00–0:09 | Raise your brows, then lower them. The lines on your brows and the rail on the table edge follow. | "In sign language, your eyebrows ask the question. Presage SmartSpectra reads mine, live, from this webcam." |
| 0:09–0:20 | **Abol.** Press **Sign the line** at 0:10. Sign YOU WANT COFFEE with a neutral face. "Oh, do I?" The cup stays empty. | "Ethiopian coffee comes in three rounds. Round one: I forget my eyebrows." After the answer: "So I told my guest. I didn't ask." |
| 0:20–0:32 | Press **Ask again** at 0:21, with raised brows. The lines and the cloth turn green. The pot pours. | "Same signs, eyebrows up. Now it's a question." |
| 0:32–0:43 | **Tona.** Press **Next cup**, then **Sign the line** at 0:33. SUGAR WHERE, with lowered brows. | "'Where' needs lowered brows." |
| 0:43–0:55 | **Baraka.** Press **Next cup**, wait 2 seconds so people can read the question, then **Sign the line** at 0:45. Shake your head. The guest stays. | "My guest asks if the coffee is finished. I shake my head: no. So they stay for the last cup." |
| 0:55–1:05 | **Finish.** The three cups under the cloth. Press **Save the cloth**. | "My face wove this cloth. It holds the movement, never a picture of me." |
| 1:05–1:18 | Cut to the agreement screen with its two boxes. | "It asks before it uses my camera, and it saves no video. It reads the face, not the hands. No signer has reviewed it yet. That comes next." |

- **Full screen.** Press F11 before you record. If there are wide empty edges, press Ctrl and + until the table fills the width. On a small video, the size of the words matters most.
- **Captions in the video.** Put them at the very bottom, over the small print. Do not cover the wall, your picture, or the rail. Most judges may watch with the sound off, and this is an app about sign language.
- **Voice.** Sign first, and record your voice after. It is hard to talk and hold your brows at the same time.
- **Wait 3 seconds after each answer** before the next press. A first-time viewer needs that long to read it.
- Everything here is live, so nothing needs a "simulated" label. The no-camera page is a link in the post, not a scene here.
- Keep your chin level and face the camera. Brows do not count while the chin is far up.
- For **Tona,** frown as if you are angry: brows together and down, eyes open, head still.
- Move your brows as large as is natural. Your picture is only a quarter of the screen.
- **If the calibration refuses your frown:** press **Try again**. After the third time there is also **Go on without the frown**. Then there is no Tona, so leave out 0:32 to 0:43 and go from Abol to Baraka. The video is 67 seconds, and the end says "Two cups were served." Say: "Kindib couldn't read my frown. It doesn't lock me out. It leaves that cup out and says so." Do not film the Tona cup from the no-camera version instead.
- **Your hands are in the picture.** A judge who signs will look at them first. Check YOU, WANT, COFFEE, SUGAR, WHERE, and NO with a Deaf teacher's video or a signer before you record.
- If a line goes wrong, record the whole cup again. Cut between cups, never inside a line, and never put button footage in a live shot.
- Film the agreement screen last: close the app and open it again.
- Do not say an accuracy number, a frame rate you did not measure, or a quote from a signer.

## Friday pre-flight, on the laptop

The commands are at the top of [HANDOFF.md](HANDOFF.md). The first two checks matter most. The rest can wait until you have a good camera test.

- [ ] **Real webcam.** Run Camera test for the full 3 minutes and press **Save results**. If it fails, do what the message says and press **Run again**. **Face points** should say they fit a face. Look at the dots yourself too: they should sit on your brows, eyes, nose, and the edge of your face. If not, tick **Add a map of my face points** before you save.
- [ ] **SmartSpectraSDK folder.** After that real run, look in the `SmartSpectraSDK` folder in the app's cache folder (search `%APPDATA%` and `%LOCALAPPDATA%` for the name). `DEV_POST_DRAFT.md` has a bracket for what is in it. Share no file from it.
- [ ] **Leave while it starts.** On each camera screen, press Start and then Esc at once. The webcam light should be off within a few seconds and stay off.
- [ ] **Lines on your brows.** In Three Cups, two lines on your picture should sit on the inner half of your brows and move with them. If they sit anywhere else, or a red box says the points are in the wrong places, do not record. Run Camera test and save the results with the map.
- [ ] **Table-edge rail.** Open Three Cups and calibrate. Raise and lower your brows: the rail should pass the diamond on the correct side. Cover the camera with your hand for a moment: it should go dashed and say "no face seen".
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
- [ ] **Light and noise.** Put a light in front of you, close other apps, plug in the charger, set Power mode to Best performance, and turn off notifications.
