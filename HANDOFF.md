# Handoff

## First: the camera test on Windows

**It passed. December 25, 4:40 PM, on `7908ec8`, with the phone as the camera.** These are the numbers you read from the screen. Claude Code has not seen the saved file.

| | Result | Mark |
| --- | --- | --- |
| Camera, average and lowest | 29.6 and 28 a second | average of 25 |
| Face readings | 29.0 a second, no Error 14 | |
| Frames with a face, steady readings | 100%, 100% | |
| Brow raise | 32.7% | over 15% |
| **Brow lowering** | **5.8%, narrow** | over 5% |
| Eyelid drop in the frown | 2.0% | |

Light, face size, and face points were all good. Kindib said "Move down a little so your face is in the centre" four times and "There is too much movement" twice. So sit lower, and keep your head still.

**The four tests before it did not pass.** 1: SmartSpectra kept up with 13 of 29 pictures and stopped with Error 14. 2: lowering 3.2%, small face, eyes half shut. 3: lowering 0.5%, but the frown was not a real try, so it says nothing. 4: on `78adc9f` in dim light, raise 33.1%, lowering 4.2%. What made the fifth pass is not known, because the light, the distance, and the version all changed.

**Three Cups does not use the brow lowering any more.** Its second cup reads a nod.

## Before you film: try the nod again (two minutes)

1. Update Kindib with the commands below. Lamp in front, sit close. Phone just above the top right corner of the screen, at eye level, **on a stand**: in a hand it can look like a head shake.
2. Press **3**, start, and calibrate. It is 5 seconds now: a still face, then brows up. No frown.
3. Play the first cup with brows up, then **Next cup**. You are at SUGAR.
4. Three tries, with **Answer again** between them:
   - **Still face.** The guest should say "Sugar? Is that a yes?"
   - **One nod.** The same answer, and under the table "Kindib saw one nod."
   - **Two nods**, as you nod naturally. Beside your picture it says "Once more" and then "Good". The guest should say "Good. I like it sweet."
5. Do the two nods four more times with **Try another face**. **Four or five of five read right: film it.** Then play the third cup with a head shake.
6. At the end press **Save run report**. If the nod was missed, send that file to Claude Code: it holds the nods counted and the size of each try.

**1. Update the folder you have.** Close Kindib, then in PowerShell:

```powershell
cd $HOME\kindib-test
git restore package-lock.json
git pull
npm.cmd install
npm.cmd start
```

If the folder is somewhere else, change the first line. No folder yet: `git clone -b claude/three-cups-live-guest https://github.com/aminsherif/nefastide-smartspectra.git $HOME\kindib-test` comes first.

**2. Make the laptop fast.** Before you start Kindib: charger in, then **Settings, System, Power & battery, Power mode, Best performance**. Close the browser, Teams, Zoom, and any screen recorder. Let a hot laptop cool down.

**3. The camera test, only if you want it again.** Tick both boxes, press **Continue**, save the key in **Settings** if it asks for one, press **C**, then **Start camera test**. **Face size and place** should say "Good for a frown" first. If it says "Come closer", do that. The test starts by itself either way. It takes about 4 minutes. Answer the question about the dots. Tick the map only if the dots are in the wrong place.

**4. Press Save results, also when it failed,** and send the file to Claude Code. It has no picture, no video, and no key. To read it yourself, in the same folder:

```powershell
node scripts/read-results.mjs
```

It finds the newest files in Documents, Downloads, or on the Desktop.

**5. Press 3 for Three Cups** and play all three cups, even if the test failed. At the end press **Save run report** and send that file too.

**If it stops, what it means**

| You see | Do this |
| --- | --- |
| This computer is too slow for SmartSpectra right now | Step 2 again, then **Restart Camera**. More light does not help. If it stays, run it once with the laptop's own camera and once with the phone, and send both files: a phone picture has to be received and unpacked by the laptop too |
| The camera is running too slowly, with the laptop's own camera | A lamp in front of your face, charger in |
| The camera is running too slowly, with a phone | Phone and laptop near the router, phone screen on. Or use the laptop's own camera |
| "This computer is slow now", in Three Cups | You can go on. With made-up points and no pauses, every face was still read at 12 a second. If SmartSpectra stops, do step 2 |
| "Turn your phone sideways" | The picture has black bars. Lay the phone on its side, at eye level |
| "No face was found", and the light is good | Whole face in the picture, phone at eye level |
| The face points are in the wrong places | Save the results with the map ticked. Do not record yet |
| Lowering under 5% | Come closer until **Face size and place** is good. Keep your eyes open and your head still, and squeeze only your brows together and down. The result says if your eyes were half shut or your face was small |
| Brow raise under 15% | Sit closer, keep your head still, and raise as if you are surprised |
| "Sugar? Is that a yes?" after you nodded | Nod lower, twice, and start when **Sign** appears. "Kindib saw one nod" means that the second was missing |
| The calibration of Practice or Live mirror refuses your frown | Squeeze your brows together and down, eyes open. Three Cups does not need it |
| The key was refused | **Open Settings** and paste it again |

**A phone as the camera on Windows 11**

1. In Windows **Settings, Bluetooth & devices, Mobile devices, Manage devices**, add the phone and turn on **Use as a connected camera**. Keep the phone unlocked, on a charger, and both on the same Wi-Fi near the router.
2. In Kindib, the **Camera** list is on Camera test and Three Cups, before Start. The phone shows up there by itself. While the camera is on, the screen names it, and **Change camera** brings the list back.
3. **Turn the phone sideways, at eye level,** just above the top right corner of the laptop screen, on a stand and never in your hand. Upright, the picture has black bars at both sides and your face is smaller. Kindib says so when it sees the bars.
4. Kindib remembers the choice. If the phone is not connected, it uses the laptop's camera and says so.

**Where to sit.** Face the window or the lamp, never with it behind you. Closer than arm's length, until **Face size and place** is good, with your whole face in the picture and your eyes in its upper half. Lens wiped.

**A larger picture is a choice, and it is untested.** **Change camera** (or Settings) has **Larger picture, 1280 by 720**. It starts off. Run the test without it first. If a real frown still fails with a large face and open eyes, tick it and run once more.

**Still too slow?** In this order: Best performance and other apps closed, the laptop's own camera in place of the phone, a restart of the laptop with nothing else opened. Then record what works: Three Cups can be played at 13 a second as long as SmartSpectra keeps going, but a Camera test that failed stays failed.

---

`main` is Kindib. Branch `squintlens` is a separate backup and must not be merged.

## 0. Where it stands (December 25, 2026)

**What only Ace can do, in order.** The minutes are guesses, about four and a half hours in all without waiting.

| | What | Minutes |
| --- | --- | --- |
| 1 | Try the nod in Three Cups, tonight, and save the run report. Steps at the top of this file | 5 |
| 2 | Look in the `SmartSpectraSDK` folder, for gap 2 of the post | 5 |
| 3 | Show one signer the three coffee lines. Ask only if the signs, the faces, and the words fit. No signer in time? Post without it, the text already says so | 20 |
| 4 | Record on Saturday with the one page plan in [RECORDING.md](RECORDING.md). Take the screenshot for gap 6 and the cover at the same time | 45 |
| 5 | Cut the video, add the AI voice and the captions, and upload it | 60 |
| 6 | Write your own sentences in `DEV_POST_DRAFT.md` (gaps 4 and 8) and fill the others. Gap 1 is done. Read it aloud once and change what does not sound like you | 40 |
| 7 | Open the link to the eyebrow study, and check that it says what the post says | 5 |
| 8 | Merge this branch into `main`. Wait for the green check at Pages in [Actions](https://github.com/aminsherif/nefastide-smartspectra/actions) | 15 |
| 9 | In a private browser window, open the public page and every link in the post. On GitHub, press the gear beside **About** and add one sentence and the link of the public page | 15 |
| 10 | Check that you can say yes to the five questions under "Only you can confirm" in section 7 | 5 |
| 11 | Paste the post into DEV with the comment at the top deleted and `published: true`. Press preview, watch the video there, then publish. **Before Monday 10:59 AM, better on Sunday.** Do not publish a test post, because only the first counts | 30 |

**The nod in place of the frown, December 25 at night**

- **Your decision.** The frown was the weakest reading (5.8% in the test that passed), and Three Cups needed about 7%. The second cup is now SUGAR with a nod for yes. The guest asks if there is sugar. A still face gets "Sugar? Is that a yes?", one nod the same, a head shake "No sugar? I'll have it plain, then."
- **The calibration of Three Cups is 5 seconds**, not 7.5. The frown step, "Go on without the frown", and the two cup version are gone. Raised brows and the head shake keep their measures and marks.
- **Practice, Live mirror, Self test, and Camera test** still read the frown, with `MIN_BROW_LOWER_PCT` and `MIN_FROWN_GAP` unchanged. Three Cups shares no calibration with them.
- The guest, the cloth, the rail, the run report, the words for a screen reader, the keyboard version, and the public page all follow the nod.
- **Tried once on a real camera, December 26: the nod for SUGAR was missed.** The counter was rebuilt after that, and the new one has not been tried on a camera yet. See "The nod mark" below.
- **To take it out:** `git revert --no-edit ":/^Nod counter"` takes out only the new counter. After that, `git revert --no-edit ":/^Three Cups: a nod"` takes out the nod. The words beside your picture stay.

**The words beside your picture, December 25 at night**

- **Why.** In Ace's 17 second clip the instruction was at the far left and the picture at the far right, so the eyes crossed the screen.
- **What changed.** Your picture is about a fifth larger at 1280 by 720, and about a tenth larger at 1024 by 540. On its corner: **Hold** in the calibration, **Ready** in the countdown, **Sign** while you sign, with the seconds left, and one stitch for each second along the bottom edge. Right under it: the line to sign, the face to make, and what the guest sees. `src/cups/glance.mjs` holds these words. The wall on the left keeps the cup, the task, the advice in full, and the answer.
- **What moved for it.** The pot pours the third cup from lower, the guest who leaves goes less far, and the captions of the sounds are at the lower left, so nothing is behind your picture or on your words.
- **Not touched:** the camera, the measure, the marks, the timing, and the scoring. Each calibration face now counts down 3, 2, 1.
- **If you do not like it:** the whole layout is one commit. `git revert --no-edit 5ce1e38` takes it out, but take the nod out first, because it was built on top.
- Checked with a drawn face in the real app at both sizes, in Forest and High contrast, with reduced motion, forced colors, and axe-core. **Not with a person and not with a real screen reader.**

**Colors, December 25 in the evening**

- **Forest is the default** on the desktop app and the public page. A theme that someone picked stays. A stored Paper that nobody picked becomes Forest. When the system asks for more contrast, High contrast still comes first.
- **No theme buttons in the top bar any more.** All four themes and **Follow system** are in Settings. The public page has no Settings, so one closed control, **Colors, keys, and motion**, is at the bottom of Three Cups and of the replay. The replay inside the desktop app has it too, because someone who does not agree to the camera cannot reach Settings.
- **One fault was found and fixed:** on the replay, Space on that control played the sample instead of opening it.
- **Forest was checked on every screen** with axe-core, by keyboard, and by eye, also at 1280 by 720 shrunk to 680 pixels wide. The walls of the first two cups are a little darker now, so the small words on them have at least 5.5 to 1. Before, the second cup had 4.5 to 1. The two lines on the brows have a white edge and do not depend on the theme. This was with a drawn face, not a real camera.
- `media/same-signs-two-faces.png` and `public/og.jpg` were drawn again in Forest. The first still says that it is simulated.
- Camera, frown measure, and marks were not touched.
- **The Windows check failed once, on `cc75612`.** Every step had passed. Then the script of the two cup check ended the app by force with the camera on, and that crashed. The app itself closes the camera first when you close the window. The scripts now close the window too, so a crash there would fail the check.

**The frown, after the second test on December 25** (the fifth test passed later, see the top)

- **What was measured.** The headline numbers are at the top of this file. The files stay on the laptop.
- **What is likely, and not proven.** SmartSpectra sends whole pixels, and the face was small in the second test, so one pixel was about as large as the 5% mark. Half shut eyes may have hidden the frown too. The third test cannot confirm or rule out either, because the frown was not a real try.
- **Camera test** says in its result that Three Cups does not need the frown. The test still fails.
- What follows was built after the second test. The version with it passed at 4:40 PM, with a narrow frown. Whether it helped is not known.
- **Face size and place** is a new row in the Camera test, and Three Cups asks the same before the calibration. The mark is 100 pixels between the outer eye corners. It comes from the numbers: the inner brow distance is about 0.29 of that, a still face strays up to 3.6% (`FACE_MODEL_CHECK.md`), and at 100 one pixel is no larger than that. It only advises: after about 20 seconds both go on anyway. If the points come finer than whole pixels, nothing is asked.
- **"Keep your eyes open while you frown."** comes up live in the Camera test and Three Cups after half a second under 65% of the person's own resting eyes. The result, the calibration, and `scripts/read-results.mjs` say it too. The saved file counts those frowns and holds the eye distance.
- **The measure is steadier** (`src/face-engine/steady.mjs`). A hold was the middle one of whole-pixel readings, which jumps by a pixel. Now it is the average of the readings near that middle, so a blink still does not count. Under 100 pixels, the live reading in Three Cups averages the last 170 ms. With made-up points on a small face the Camera test's lowering was off by under 1 percentage point, and by up to about 3 before. Frowns under 5% still fail.
- **No mark was lowered**, and the second test does not meet the conditions in "The frown mark".
- **1280 by 720** gives a small face more real pixels, but it is 3 times the picture for the laptop to handle. SmartSpectra cannot run in this session, so neither the finer points nor the speed was tested. If the camera is slow or refuses it, Kindib goes back to 640 by 480. It cannot see beforehand that SmartSpectra itself will be slow, so untick it if the screen says that the computer is slow.
- **The processor limit.** Windows held the processor at 14 to 24% of its speed in the second test, plugged in with Best performance on, and SmartSpectra kept up all the same. It may be a clue to the slow first test. It is not a proven cause.
- **An upright phone** (`78adc9f`, 12:45 PM). The picture had black bars at both sides, and Kindib said "Dim now" and "Not seen now". The bars very likely made the light look dim: with them the average brightness was under the mark, and without them well over it. Bars at the sides or at the top and bottom are now left out of the brightness, `DIM_MEAN` is unchanged, and a covered lens between bars still reads as covered. With bars at the sides Camera test and Three Cups say "Turn your phone sideways, so the picture fills the box." When no face is found in good light, the words are about the seat and eye level, not a lamp. `npx electron scripts/upright-smoke.mjs` plays it with a drawn picture. No real phone was tried by a session.
- `npx electron scripts/frown-smoke.mjs` plays a small face that comes closer and frowns with half shut eyes, with drawn points in whole pixels. The Windows check runs it too.

**The slow computer, in the first test on December 25**

- **What was measured on the laptop:** camera 29.5 a second, SmartSpectra 13.0, Error 14 twice in the 15 second check. ThinkPad L13 Yoga Gen 2, plugged in, Balanced power mode, phone as the camera. A failed test. In the four tests after it the speed was not the reason for a fail, with a newer version of Kindib and Best performance on. Which of the two helped is not known.
- **What is known.** SmartSpectra 3.5.0 takes one picture at a time and drops those that come while it is busy. Only a version for the processor is in the package, not one for the graphics chip. Its `docs/device-readiness.md` says Error 14 means the rate stayed too low, and asks to reduce other activity or the metrics asked for. The exact limit is not written down. The 25 a second is Presage's: "don't let the camera fall below roughly 25 fps" ([measurement quality](https://presagetech.com/docs/smartspectra-sdk/measurement-quality.md)). It stays.
- **What is not known.** Why it was 13 there. On the Linux test machine Kindib hands over all 30 pictures with the page four fifths idle, so Kindib's own load did not explain it here. A lead, not a cause: asked only for face points, SmartSpectra still loads a second model called `expressions-inference`, which it does not load for pulse. Kindib asks for no expressions and found no setting that turns it off. That is a question for Presage's Discord.
- **Asked for less.** Talking is asked for only in Live mirror, the one screen that shows it. The camera picture is drawn 20 times a second instead of 30 (SmartSpectra still gets every one), the numbers over the points no longer look up their colors 478 times, and steam, blinking and breathing rest while the camera runs. Three Cups went from about 14% to 9% of the test machine's processor, and Live mirror from about 18% to 12%.
- **Saved now, in both files:** the camera's own rate, the pictures handed to SmartSpectra, those it took, all every 5 seconds, with the processor use of each part, battery, how far Windows holds the processor back, how late the page was, and the second of each error with the speeds at that moment.
- **Error 14 does not start again by itself any more.** The next start would be as slow, and Presage asks for it to be the person's choice.
- **Slow does not block a line any more** while face points still arrive. The screen warns instead. Made-up points at 30, 24, 20, 15 and 12 a second with uneven gaps were all read right (`src/cups/slow.test.mjs`). With pauses of up to 0.4 seconds as well, 4 to 6% of the lines were lost at worst, mostly to a refused calibration, and none was read as a wrong face. At 6 a second almost nothing works. This is not a test with a real face, and the camera test's marks are unchanged.
- **A late or lost camera.** The first picture may now take 8 seconds, as a phone can, and no longer counts as 0 frames a second. A virtual camera stays in its first mode, because another size does not make Wi-Fi faster. "SmartSpectra has not answered yet." came after 8 seconds with a Restart button, while SmartSpectra allows itself about 30. Now the screen says why it waits, and asks for a restart only when SmartSpectra has given up. A camera that sends no picture, a picture that stalls, and a chosen camera that is gone each have their own words.
- **A missing face names its cause** when the picture shows one: a bright window behind you, the dark, a smeared lens, or the shutter. The marks for these were set with drawn pictures (`src/camera/picture.mjs`), so a real room can still get the general words.
- **The end of the full 3 minute Camera test** was looked at for a pass, a slow camera, and wrong points, with drawn faces: keyboard, live messages, 200% zoom, and forced colors. Four things were fixed. A screen reader heard only "Test ended", and now hears pass or fail, what failed, and what to do. The rows of the 15 second check stood under the verdict with no label, so "Frame rate, Fast enough" could stand under a failed frame rate. A note about an extra round stayed after the end. And with a virtual camera the file could blame the computer when the camera had slowed down; now it blames nobody unless it knows. **Run again** and **Save results** come before the camera list now.
- **The video script** was played once more, live screens with a drawn face: every answer came inside its time, and all words that matter can be read at 680 pixels wide.
- `npx electron scripts/camera-smoke.mjs` plays a phone that comes late, stalls, and leaves, with drawn cameras. The Windows check runs it too. No real phone was tried by a session.
- `npx electron scripts/slow-smoke.mjs` plays a fast camera on a slow computer, and `--camera=14` a slow camera.

**After the restyle (`2332161`), on December 25**

- **A frown that could not be read no longer stopped Three Cups.** (Out of date: Three Cups has no frown now.) After three calibrations refused only for the frown, **Go on without the frown** stands beside **Try again**. Abol and Baraka are played, Tona is left out and never counts as served. The screen, the live messages, the cloth, the saved cloth picture, the run report, and `scripts/read-results.mjs` say so. A raise that cannot be read still stops it. Live mirror, Practice, and Self test still ask for the frown.
- **Brow height was not added** beside the inner brows. The numbers do not support it (`FACE_MODEL_CHECK.md`). The 5%, 0.02, and 15% marks are unchanged.
- **Accessibility was checked again on every screen** of the restyled app, also while running, and on the public page: keyboard only, focus, names, live messages, contrast, the high contrast, dark, and forest looks, forced colors, reduced motion, sound off, and 200% zoom (640 by 360). Four things failed and are fixed. At 200% zoom a new screen could open with its title out of view. At 200% zoom without a camera, the guest's answer was out of view after you picked a face, and the word beside **SIMULATED** was cut off. In forced colors a button that cannot be pressed looked like one that can. Chromium, axe-core, and a drawn stand-in face. No real screen reader, no real Windows contrast theme, and the result of a full 3 minute camera test was not looked at again.
- **The video script was played again** on the real screens with the stand-in SDK: 78 seconds, every step matches. At 680 pixels wide the small words under the guest's answer were hard to read, and are larger now.
- **CHANCES.md** has the ten strongest reasons to lose. README, JUDGE, and the post say why a plain webcam is not enough.
- **The post draft** is shorter, has only the template's headings, and has two camera paragraphs, one for a pass and one for a fail.

**What changed earlier on December 25**

- **Face point check** (`src/camera/point-check.mjs`). While the camera runs, Camera test and Three Cups check that the brows are above the eyes, left and right are on their sides, the nose is between them, and the edge is around them. If not, both screens say so in plain words. Wrong points can never pass the camera test. No pass mark was lowered.
- **The saved camera test** now holds enough to fix a point number or a threshold: the point check, every brow hold, your answer about the dots, and, only if the box is ticked, a map of all points for three faces. The agreement screen says so. To fix a number, compare the map with MediaPipe's face mesh and change `src/face-engine/geometry.mjs` and `src/cups/seen.mjs`.
- **The run report** also holds the point check, the calibration, and the strongest reading of each try.
- **Point numbers.** Presage's [model card](https://presagetech.com/docs/smartspectra-sdk/model-cards-and-limitations) links MediaPipe's chart as its numbering reference, and Kindib uses those numbers. That is good evidence, not proof on a real face.
- **Install.** npm 12 skips the step that downloads Electron. `package.json` now allows it, and `npm start` downloads it if it is still missing. The Windows check makes a fresh clone in a folder with a space in its name and starts the app from it.
- **Third cup.** The wall now says what the guest asks: "Your guest asks if the coffee is finished. Tell them no."

**Later still on December 25: the frown, the chin, and the saved files**

- **The frown.** Seven more people with and without a frown were measured, nine in all. No mark and no measure was changed. See "The frown mark" below.
- **The words on the screen** now say how to frown: "pull your eyebrows down and together", and when it is too weak, "Squeeze your brows together and down as if you are angry, with your eyes open". If only the readings jumped, it says to keep still instead.
- **A head tipped far back** no longer reads as raised brows (`MAX_CHIN_UP` in `src/face-engine/engine.mjs`). The brows count as resting, and Three Cups says "Look straight at the camera." A real raise with the chin a little up still counts, as before.
- **Your files, rehearsed.** Three made-up Camera test files and three made-up run reports, each going wrong in another way, went through `scripts/read-results.mjs`. These answers were wrong or led nowhere, and are fixed: a raise lost to a moving head was blamed on a missing face, a small frown was blamed on shaky readings, a tipped chin and a weak frown were both answered with "Recalibrate", also when that calibration would be refused, a dim room was left out, and an error said "do what the sentence says" with no sentence. The files are not in the repository.
- **The public page** was opened as a judge would, at 1280 by 720 and 390 by 844. Everything worked, with no errors in the console. Two faults at laptop size are fixed on this branch: a sound caption lay over the rule list, and the leaving guest stood behind it.
- **The new words were seen on the screen** in Three Cups at 1280 by 720 and at 200% zoom, with a stand-in SDK and a drawn face: a small frown refused, a second try accepted, the chin up, and the first two cups served. This is not a camera result.
- **Links.** Every link in README, JUDGE, and the post draft opens, except the Gabarito repository on GitHub. This session may not open other repositories there, so click that one yourself.

**Later on December 25, without a camera**

- **Photos and clips of real people** were run through the SDK's face model file, outside SmartSpectra. **This is not a camera result.** The point numbers fit. Four faults were found and fixed, each with a test from made-up points: a sinking eyelid and a turned head read as raised brows, a frown that narrows the eyes could cancel itself out, and a leaning head was called wrong points. Method, numbers, and sources: `FACE_MODEL_CHECK.md`.
- **`scripts/read-results.mjs`** reads the saved files and says what went wrong. It was tried on made-up files for wrong points, a slow camera, a weak raise, a weak lowering, a moved head, and a good run.
- **Three Cups checked for accessibility** in Chromium with a stand-in SDK: keyboard only, live messages, focus, axe-core, high contrast, forced colors, reduced motion, sound off, and a lost face. Two things failed and are fixed. At 200% zoom (640 by 360) the button was far below the window, and now the guest, the words, your picture, and the button fit together. At 400% (320 by 256) the table edge ran past its side and the words could be out of view when a line started. **No NVDA or Narrator pass was done.**
- **Public page.** It now says "Practice for sign language learners" on the first screen. The replay shows the guest of the coffee scene, moved by the sample's points (`guest-canvas.ts`, shapes shared through `guest-shape.ts`).

### The nod mark

Three Cups counts a nod when the head goes down and comes back, twice (`src/face-engine/nod.mjs`).

**The first try with a real camera, December 26, on `30a4b1c`.** From your run report: raised brows and the head shake were read on the first try. SUGAR was not. The nod meter was full (1.00) and the count was 0. On the third cup a nod was read, with 3 counted, and one head shake counted 1 nod. Camera and SmartSpectra were healthy.

**Why it was missed.** The report has no record of the movement, so the exact cause is not proven. The old counter was played with made-up heads that move as you did in the video, 100 of each:

| | Old counter | New counter |
| --- | --- | --- |
| Two quick nods, 0.18 to 0.24 seconds each | 0% | 99% |
| Two deep nods, only 35 to 50% of the way up between | 0% | 99% |
| Two nods that begin just before **Sign** | 59% | 97% |
| Two nods with the chin higher than in the calibration | 65% | 100% |
| Two nods of 9 to 11 degrees | 90% | 98% |

**All rates here come from made-up heads. They do not show that the new counter reads your nod.**

**The rules now**

- **Down by 0.026 from its own highest point** (0.04 before), and a third of the way back up, at least 0.012. It no longer has to pass under the neutral position of the calibration, so sitting a little differently does no harm.
- **The nose also goes down from the eyes,** by at least 0.022 and 40% of the whole. An opening mouth moves only the chin. This replaces the limit of 0.25 seconds that threw away quick nods.
- **Twice, at most 1.2 seconds apart, each at most 1.3 seconds.** A glance down is one, a lean is none.
- **A second reading must be down too,** so one jumping reading is no nod.
- **No nod is counted while the head turns more than it dips.** The dips of a head shake no longer count.

**How often it is right.** 150 made-up people for each row, at 30 and at 24 pictures a second. The phone is above and beside the screen, the points are whole pixels, and each trembles by about one.

| What the person does | Read as a nod |
| --- | --- |
| Two or three nods of 12 to 25 degrees | 100% |
| Two small nods of 8 to 12 degrees | 94 to 95% |
| Two quick nods | 99% at 30 a second, 90% at 24 |
| Still, one nod, one glance down, a slow lean, a head shake (also one that dips), raised brows | 0% |
| Talking, with a head that bobs up to 7 degrees | about 1% |
| A phone that moves in the hand | 1 to 2%, **and 31 to 42% were read as a head shake** |

All head shakes were read as a shake. The shake mark was not touched, so the hand held phone is an old weakness: use a stand.

`node src/cups/nod-sim.mjs 150 30` prints the table. It takes about two minutes.

**Is a nod right in ASL?** Yes, as far as the sources go. Lifeprint (ASL University) says that affirmative sentences are signed with a nodding of the head and negative ones with a shaking of the head ([sentence types](https://www.lifeprint.com/asl101/topics/sentencetypes.htm)), and that a head nod can mean yes by itself ([nonmanual markers](https://www.lifeprint.com/asl101/topics/nonmanual-signs-versus-nonmanual-markers.htm)). An open textbook writes affirmation as repeated head nods ([chapter 4.8](https://pressbooks.openedmb.ca/wordandsentencestructures/chapter/glossing-signed-language-data/)). **This session could not open these pages and read them only in search results. Open them once.** No signer has reviewed SUGAR with a nod. The EthSL cards stay drafts.

### The frown mark

**Three Cups does not use it any more.** What follows is still true for the calibration of Practice, Live mirror, and Self test, which kept the same rule. Where it says Three Cups or SUGAR WHERE, it is about the version before the nod.

**No mark was changed**, and there are too few people to decide: nine in all, four of them children (`FACE_MODEL_CHECK.md`).

**What the evidence supports**

- **Camera test: keep 5%.** A face that is not frowning strays up to 3.6% over a second or so, so 5% is just above that. A lower mark would not help: nobody of the nine is between 3% and 5%.
- **Three Cups: 0.014 instead of 0.02.** That is 5% instead of 7%, the same as the Camera test. Four of the nine reach it, against two today, and the still faces of the two signers almost never did (under 1 in 1,000).
- For the other five no mark on this number works. One of them has a very strong scowl. So your own file decides.

**What your own file must show first.** (December 25 does not show it: one test had 5.8%, and the four before it were under 5% or never got that far.) Run `node scripts/read-results.mjs`. Change the line only if all of this is true:

1. The point check says that the points fit, and the dots sat on your brows.
2. Your head was still: few frames left out.
3. In three runs the lowering is over 5%, and nearly every hold of it is over 5% too.
4. Three Cups still refused your frown, and the file says that the inner brows came 0.014 to 0.020 closer.

If the lowering is under 5% with a frown that you can clearly see, do not lower a mark. Send the file to Claude Code: `browToLid` in each hold shows if your brow height moves instead, and then the measure has to change, not the mark.

**Will a frown of 4% to 6% do for Three Cups?** Almost never. It was simulated on December 25 in the evening, with the real wobble of two signers and an added frown. It is not a camera result. The numbers and the method are in `FACE_MODEL_CHECK.md`.

- **The calibration refuses it.** 4% and 5% were never taken, and 5.8% at most 1 time in 100. The first thing to fail is the inner brow distance, which has to shrink by 0.02 of the eye distance, about 7% for a face like yours. Often the brows also come down too little (they need about 2.3%).
- **From 7% on it depends on how still you are.** 8% was taken 35 to 77 times in 100 when the brows came down too, and 15 to 19 times when they hardly did.
- **After that, SUGAR WHERE** was read right about 8 or 9 times in 10 with the same frown, held for 4 seconds. If the frown on the line is 5.8% after a calibration at 8%, only 3 to 5 times in 10. Then the guest often thinks that you nodded or shook your head.
- **No bug was found, and no mark was changed.** Only words changed. Camera test now says beside a lowering under 8% that Three Cups needs a stronger frown. The calibration says when the brows came together but not down. The Tona screen says "Frown as hard as in the calibration."

**More people would help.** Wikimedia Commons, Zenodo, Hugging Face, and the Internet Archive are blocked for this cloud session, and opening them needs your approval, so they were not searched. Your own file is worth more than any of them.

**The one line to change**, in `src/face-engine/engine.mjs`:

```js
export const MIN_FROWN_GAP = 0.02;   // now
export const MIN_FROWN_GAP = 0.014;  // after
```

It moves only the frown in the calibration. The raise keeps `MIN_SEPARATION`. The Camera test mark is `MIN_BROW_LOWER_PCT` in `src/camera/brow-test.mjs`, and it should stay. All tests passed with 0.014 when this was written. In the simulation it took a steady 5.8% 56 times in 100 if the brows came down by 4%, but only 3 times if they came down by 2%. Then run `npm.cmd run check` and calibrate again.

**How to frown so that it reads:** squeeze your brows together and down as if you are angry, with your eyes open and your head still. The app now says this too. The 15% raise mark looks right: a clear raise was 21.9%, no raise 4.4%.

**How it was checked.** 435 tests, typecheck, and lint, the three builds, and the desktop smoke script on Linux with a fake webcam. That computer cannot reach SmartSpectra, so only the Windows check sees a refused key. The Windows check is started by hand on the last commit of this branch that changes the app: see [Actions](https://github.com/aminsherif/nefastide-smartspectra/actions/workflows/windows.yml). Earlier the same day, a stand-in SDK with a drawn face ran three full 3 minute tests in Chromium: good movement passed, weak brows failed on the raise, and points in reverse order failed as wrong points. The whole video script was also played against the clock. **None of this is a real camera, a real key, or a real face in front of one.**

**What changed on December 24**

- **Keys.** `.env` is read again at every camera start, also as `.env.txt` or UTF-16 from Notepad. A pasted key loses spaces, quotes, and `SMARTSPECTRA_API_KEY=` (`cleanKey` in `src/saved-key.mjs`). A refused key says which one was used, and Camera test has an **Open Settings** button.
- **Opening the camera.** It gives up after 20 seconds, Esc no longer waits for Windows, and "no camera", "blocked by Windows", "busy", and "no answer" are four different messages (`src/tracking/failures.mjs`).
- **Camera test.** The check waits up to 60 seconds more for a face or an open shutter, and then starts by itself. During the 3 minutes it gives advice about a slow camera, a moved head, or a weak brow movement (`testAdvice` in `src/camera/precheck.mjs`). The head position is set again at each neutral hold, so sinking in the chair does not throw away the frames.
- **Three Cups.** The brow points SmartSpectra sends are drawn on the camera picture in the color of the thread (`src/cups/seen.mjs`), with a head line on the third cup. The picture is larger. The small print is shorter.
- **Docs.** README, JUDGE, and the video script were cut. The screen reader checklist moved to `SCREEN_READER_CHECK.md`. `CHANCES.md` is new.

## 1. What works (verified by automated checks and generated-landmark runs, not a real camera)

- Electron desktop app: `npm start` runs `scripts/start-desktop.mjs`. Consent requires 18+ and a webcam agreement. The Presage key comes from `.env` as `SMARTSPECTRA_API_KEY`, or from Settings, where a remembered key is encrypted with Electron `safeStorage`. **Save key** with Remember unticked keeps the typed key for this session and does not delete a key already saved on the device. Only **Remove saved key** deletes it. A file that is already absent counts as removed, and any other delete error is shown (`removeKeyFile` in `electron/save-choice.mjs`). A save that fails in any way, also when the desktop side throws or gives no answer, says "The key could not be saved." (`requestSaveKey` in `src/saved-key.mjs`). The new key is written to `kindib-key.bin.new` and then takes the place of the old file, so a failed write keeps the old key (`writeKeyFile`). **Save key** with an empty box changes nothing. Before, with Remember ticked, it deleted the saved key, and a second press after a good save did that. At startup `electron/main.mjs` turns the spelling checker off and empties its language list, because Electron otherwise asks a Google server for a dictionary. The empty list is what stops the request, checked in a network log on Linux, and the smoke script fails if a download starts. The save dialog title is **Save sample**, **Save self test**, or **Save camera test**, chosen from the file format. The SDK is constructed with `enableTelemetry: false` and only `FACE_LANDMARKS` (11) and `TALKING` (13).
- Camera test (`C` from Home) runs a 15 second check, then 3 minutes. `src/camera/camera-mode.mjs` picks the camera mode, `precheck.mjs` judges the check, and `brow-reading.mjs` keeps the brow holds, leaves out frames with the head moved, and allows one extra round for a noisy reading. It shows average and lowest camera frame rate, brow raise and brow lowering against neutral, and landmark dots with a Show numbers toggle. Pass needs a finished run, average frame rate at least 25, no Error 14, points that fit a face, brow raise above 15%, and brow lowering above 5%. `preflightRows` in `precheck.mjs` words the six setup rows as not tested, live, or a result, and the numbers show only once the 3 minutes start. `PASS_MARKS` in `brow-test.mjs` is written from the same constants that decide the pass. A stopped run says there is no pass and no fail. Save results writes a JSON file: no video, no picture, no key. It holds face points only if the map box is ticked.
- Plain JS face engine in `src/face-engine/`: personal calibration (neutral, brows up, brows lowered, 2.5 seconds each, without the first 0.85 seconds of each; Three Cups leaves out the last), 250 ms brow hold, blink filtering, and a 1.6 second shake/nod window. Unit tests cover these rules.
- Live mirror (`L`): five example sentences, two faces side by side with "Your face now" under the one it reads (`face-pair.tsx`, words from `src/practice/pairs.mjs`), and meters that say above or below your mark. An ASL / EthSL toggle stays in memory only. EthSL uses four draft cards plus "Neutral face: statement." and always shows "Draft — awaiting signer review" (`DRAFT_BADGE` in `src/practice/cards.mjs`), also on EthSL lines in the recent list. The last five sentence changes stay in memory, newest first, until **Clear** or leaving the screen. A small framing cue can say "Move closer." or "Ready." Validation code 14 is distance, not Error 14. After a new calibration, one line says "Calibrated to your face." and where the brow marks sit in that face's range. A reused calibration still says it is from earlier in this session. An optional voice-off hint appears when talking is detected. **Record sample** / **Stop & save sample** keeps up to 120 seconds of the 15 landmark points only (`kindib-sample-v1`), plus the calibration profile when one exists. It stores no video and no key. The desktop app uses the save dialog. A browser downloads `kindib-recorded-sample.json`. **Show numbers** / **Hide numbers** draws those 15 indexes beside the dots. The button shows only while the dots are on. Numbers stay off until you turn them on.
- The last good calibration stays in memory for Live mirror, Three Cups, Practice, and Self test. Switching those screens skips the calibration. **Recalibrate** is on each of them. Changing the chosen camera clears it. It is not written to disk.
- Three Cups (`3`): three lines, one per coffee round, and a drawn guest who answers the face. `src/cups/story.mjs` holds the story and picks the face: for a question the brows count first, for an answer the head counts first, and the signal held longest wins. Under 20 readings, or a block during the 4 seconds, means the guest could not see the face and nothing is decided. During the line, `liveMood` and the wanted meter move the guest and the pot, but only the end of the line decides. `sameSigns` compares two faces on one line. `src/cups/weave.mjs` turns the brow and head readings of a line into one panel of cloth, and `cloth.tsx` draws and saves it. `TONE_MARKS` gives each tone its stitch shape, and `describeCloth` puts the cloth into words. The saved picture (`cloth-image.ts`) has one band for each cup and says **Simulated** or **Live** from `clothSource`, in the picture and in the file name. The camera screen shows the same **Live** in its header, and the run report carries it as `label`. `src/cups/run-report.mjs` picks the fields of the saved run report; the desktop side builds the file, and the no-camera version has no report. `src/cups/sound.mjs` makes the three sounds (pour, clink, two low notes) and holds `SOUND_CAPTIONS`, timed with the same numbers. `use-table-sound.ts` shows those captions on the wall whether the sound is on or off, and keeps the on or off choice in `kindib.prefs` (on the desktop only until the app closes, see section 2). The sound starts off. A sound device that throws at any step is let go, and the next sound opens a new one. Before, one note that could not start left the switch stuck on, and leaving the screen blanked the page. `table-meter.tsx` is the rail on the front edge of the table: it draws the engine's brow or head readings between and during the lines, hollow below the mark and solid past it, and rests dashed with "no face seen" after 500 ms without a face. The no-camera version has the same rail with made-up readings (`pickedMeters`), and says so under the faces. `twoMeanings` shows the other meaning even when the first face was right, and marks it as not tried. The ending (`CeremonyRecord` in `cloth.tsx`) puts each cup under its own third of the cloth, with the guest's answer, the faces seen, and the number of tries. After **Finish** the focus rests on the title, so a second Enter cannot clear the run. `LINE_COUNTDOWN_MS` in `src/cups/flow.mjs` is the 2 second countdown before each line; Practice keeps 3 seconds. In a short window the table picture gets lower, so the faces and the next button stay in view: at 1280, 390, and 360 pixels wide this was checked down to 660 pixels tall. In the no-camera version, keys 1 to 5 pick a face. `face-guide.tsx` shows the five faces on Live mirror, Practice, and Self test before the camera starts. The no-camera version is `three-cups-preview.tsx`, also at `docs/replay.html#three-cups`. It has been run only with generated landmarks, never with a real face, and no signer has checked it.
- When something goes wrong in Three Cups, the wall shows one message and one main button, **Restart Camera** or **Open Settings**. **Try it without a camera** stays beside it. `src/tracking/failures.mjs` words the SDK errors, and `src/cups/flow.mjs` holds the rest: `awayNotice` tells no answer from SmartSpectra (8 s after the start), a stopped picture (5 s), and an unseen face (5 s, with the privacy shutter named) apart. Those three clear by themselves when readings come back, and a countdown that was waiting goes back to **Sign the line**. `resumeAt` puts a restarted camera back where the ceremony was, so a served cup is never asked for again. A camera that stops after **Finish** changes nothing on the screen. `createStepGate` makes a double-click one step (500 ms), and holding Enter is one press. Leaving in the middle keeps the story, the cloth, and the report in memory (`CupsRun` in `three-cups.tsx`) until **Start over** or until the app closes. Nothing is written to disk without **Save run report**. Practice, Live mirror, Self test, and Camera test show the same timed messages through `createAwayWatch` (`flow.mjs`), `use-away.ts`, and `away-notice.tsx`. While cards or a Begin button wait for a click, a missing face says nothing, so the buttons do not move. A face that was away during a calibration starts the calibration again. In Self test, **Restart Camera** goes on at the same prompt with the answers kept; a prompt that had already lost the face stays not scored. The saved average frame rate then covers only the time since the last start. In Camera test the messages belong to the 3 minutes, and the button is **Stop and start again**, which ends the run as stopped.
- Starting the camera waits for the key and for the last camera to stop. Every camera screen asks after both waits if it is still open (`readStartKey` in `src/camera/start-key.mjs`, `use-screen-open.ts`). Before that, Esc during the key read left the camera on with no screen in Live mirror, Practice, Self test, and Camera test. Reproduced and checked in Electron on Linux with a fake webcam and a slowed key read. A camera whose track has already ended when it opens, or that ends before SmartSpectra takes it, gives "The camera is unplugged or busy." and is let go (`trackEnded` in `src/camera/face-session.mjs`). Before, all five camera screens said only "The camera session stopped." Checked in Electron on Linux with a fake webcam whose track was ended by hand, not with a real unplugged cable. A busy camera is not asked for again after the person has left, Camera test and Self test open one save window at a time, a saved key that cannot be decrypted is named instead of "Add an API key", and a page server that cannot start gets a window with an explanation instead of no window.
- Closing the window or quitting with an unsaved Three Cups run asks once (`electron/close-guard.mjs`). The page tells the main process through `unsavedRun`. A second close, a dialog that fails, a page that crashed, and a Windows sign-out all let the app close. The question comes before the clean-up, so **Go back** leaves the camera and the page working. `scripts/desktop-smoke.mjs` answers the question itself, for close and for quit. There is no `beforeunload` question, because Electron would refuse to close without saying why, and a browser has no run report to lose.
- A pour that has started runs to its end, also when **Next cup** is pressed during it (`pour` in `cup-scene.tsx`). The guest looks at the cup while it fills. On the camera screen the pour is smaller and lower (`.cup-stage-live`), because the handle used to touch the camera frame at the third cup. With generated landmarks at 880, 1280, and 1600 px wide, the closest it came was 44 px to the frame and 199 px to the words under it. With reduced motion the cup is full at once and nothing moves.
- Practice (`P`): 6 ASL cards and 6 EthSL draft cards. EthSL cards show Amharic and English, and each carries "Draft — awaiting signer review". `coffeePair` and `facePair` build the side by side faces: ASL cards compare with a neutral face and say when a sign is added, EthSL cards show one face and no comparison. The deck opens on ASL. Each card shows a grammar rule, such as "Yes/no question: brows up". **Grammar contrast** walks one idea from a neutral face through brows up, brows lowered, head shake, and nod. The neutral round is scored: it counts as seen only when no brow or head signal starts. Lost tracking stays "Not scored." A session line counts cards tried, seen, and not scored. It stays in memory. **Retry missed** repeats cards that were not seen or not scored. The result chart uses one drop time, the drop from the scoring code.
- Tracking loss and silence use a 500 ms wait (`src/tracking/guard.mjs`, `src/tracking/watchdog.mjs`). A lost face, bad light, or a second face freezes the timer and ends as "Not scored." Error 14 stops the session and does not reconnect. Restart Camera starts it again. Practice then goes back to the same card (`src/practice/place.mjs`), and Live mirror keeps its recent sentences and their clock (`createRecentSentences` in `src/mirror/history.mjs`). A new calibration keeps both. The **Clear** link or leaving the screen empties the list.
- Judge mode (`J`, and GitHub Pages at `docs/replay.html`): **Load sample** opens a `kindib-sample-v1` file. A recorded file is labeled `RECORDED SAMPLE`. A file that does not state `simulated` or `recorded` is refused, and the line above the timeline says if the sample is built in or loaded (`sampleOrigin`). **Built-in sample** returns to the generated file, labeled `SIMULATED SAMPLE`. A recorded mirror clip that includes a calibration profile is replayed with that profile. A one-line summary shows the duration, the frame count, and whether a calibration profile is included. An incomplete profile is ignored. The built-in sample says it calibrates during playback. **Show numbers** / **Hide numbers** draws the 15 landmark indexes on the drawn face. While the face is lost, the same-size box says "No face." Playback follows each frame's time, so a 30 fps recording and the 20 fps built-in sample both run at 1×. Speeds are 0.5×, 1×, and 2×. The timeline can be scrubbed, and section colors are also named in the section buttons. Recorded clips, including older Camera test files, are shifted so the first frame is at 0. Files over 25 MB or 25,000 frames are refused. A polite live region announces a section or sentence change, not every frame. A panel titled "How the face changes the sentence" lists the five ASL face contrasts and, on EthSL, the six draft cards, each with "Draft — awaiting signer review". The shortcut line says Esc goes home only inside the app, where Esc actually goes home. `?` opens a Keyboard shortcuts dialog. Tab stays inside it, the page behind it is inert, Esc closes it before it goes home, and focus returns to the **Shortcuts** button. The section buttons sit in a "Sample sections" group labeled Sections. Paused at the start of the built-in sample, the title says "Press Play to watch the sentence change." Play, Restart, and Step sit under the face, so a phone shows them without scrolling. The generated brows are now the same on both sides; the readings the engine takes from them did not change. The sample page's `og:url` is `replay.html`. No real screen reader has been used on the new panel.
- Self test (`T`): 24 prompts, one repeat of the prompts that were not scored, and a numbers-only JSON export. The file says `camera` only when the run says so. It is not a signing score.
- Home fits at 1280×720. It opens on the coffee scene with one main button, Play Three Cups. The button is gold with dark words (leaf green on the sand wall of Paper, yellow in High contrast), with a row of stitches and a small key 3, clear of the pot and the table (`.play-tag` in `src/styles.css`). It is in the first window at 1024×540, and there at 125% and 150% too. The public page opens straight in the game and has no such button. Live mirror, Practice, and Self test sit under it, and Camera test and Judge mode are links. The header shows "Calibration ready" once there is one and, on the desktop app, "Key ready" or "No key yet".
- The coffee scene in `cup-scene.tsx` is shared by consent, Home, Three Cups, and the public page. Its colors are `--s-*` in `src/styles.css`. The guest and the things on the table keep their colors. The room changes with the theme and with each cup. Headings use the bundled Gabarito font.
- The public page opens on Three Cups. `#replay` opens the face signal replay. Its first screen says "In sign language, your eyebrows ask the question.", is labeled SIMULATED, and shows an example cloth until the first face is picked. `public/og.jpg` is the share card. `scripts/share-picture.mjs` draws it from the built Home screen: build the desktop page, run `npx electron scripts/share-picture.mjs`, then `npm run pages`.
- Themes: Forest (default), Paper, Slate, and High contrast, in `src/design/themes.mjs` and `src/styles.css`. Screens use the theme tokens, with no hex colors in `src/components/` or `src/lib/`. Text is at least 4.5:1, and control borders are at least 3:1, in all four. Unavailable buttons get a dashed border and muted text instead of fading.
- Live mirror shows a "Camera on" status label with a dot while the camera session runs. On every screen with meters, the mark is a diamond. Live mirror and Self test use the same preview column on desktop. On a phone width the preview sits below the controls.
- On this Linux checkout, `npm run check` is 435 tests and passes. `scripts/run-tests.mjs` stops if a test file is not listed. `src/judge/provenance.test.mjs` holds the source labels. `npm run build`, `npm run pages`, and `npx vite build --config vite.desktop.config.ts` pass. A Chromium layout check at 1280×720, 390×844, and 360×740 covered every screen in all four themes, including running and camera-error states. That check was before the coffee scene redesign. After it, consent, Home, Three Cups, and the public page were checked again. It used generated landmarks and a stand-in camera session, not the SDK. The later art pass (one ink outline, a room for each theme, an hour for each cup) was checked the same way in all four themes, in grayscale, and with reduced motion. The later pass on Practice, Live mirror, Camera test, and Self test was checked the same way, plus the focus ring with Tab in each theme. `CONTRAST_PAIRS` in `src/design/contrast.mjs` lists the color pairs the tests hold: 4.5 for words, 3 for edges and marks. The **Live** label, the sample source line, and the saved cloth were looked at on Judge mode and Three Cups at 1280×720 and 360×740, with the same stand-in session. The Windows workflow (`.github/workflows/windows.yml`) runs the tests, loads the SDK, opens the app with a fake webcam and a made-up key, closes it with the camera and a sound on, and checks that `npm start` shows a window. It runs on pull requests to `main`, on `main`, and by hand. Its latest pass on this branch is run 17 (`51663339547`) on `feded57`: `success`, 2026-12-24, 11:40 to 11:43 PM EAT (20:40 to 20:43Z). It covers Rounds 21 to 24. Run 16 (`51646762640`) had passed on `2f0cea6`. Run 15 (`51644455727`) had passed on `8a62aff`. Run 14 (`51642006823`) had passed on `a32496f` and run 13 (`51637052093`) on `2e3cbc2`. No Windows run covers Round 25 (sound failures, a camera unplugged as it opens, and a key that cannot be saved). Run 12 (`51622727047`) had passed on `44c1083`. Run 10, on `1f6b96a`, had failed on the second of five openings, and run 11, on `39ad4e5`, was the first one with the fix. The app was right in run 10: the made-up key was refused, and Three Cups said so. The script looked for the camera picture every 250 ms, the SDK holds the main process while it checks the key, and that refusal came 231 ms after the click, so the picture was gone before the next look. In the runs that passed, it came after 255 ms or more. The page now counts the pictures itself. The script also checks the refused-key message, its three buttons, and where they lead. The refusal was replayed on Linux with a stand-in error, because the cloud checkout cannot reach SmartSpectra. `pages.yml` also moved to the Node 24 versions of its actions, but it runs only for `main`, so that change has not been run yet. No real webcam, real face, screen reader, or signer review has been done.
- Screen reader and focus wiring: announcements go into regions that are on the page before they fill (`StatusLine` in `screen.tsx`, `CameraProblem`). `useCalm` keeps fast changes to one message at a time. `useFocusHeading` moves focus to the page title when the control that had it goes away, and `NextButton` takes focus only when nothing else has it (`src/design/a11y.mjs`). `spokenSentence` says the face with the sentence, because a statement and a question can differ only by punctuation. Checked in Chromium with generated landmarks and axe-core, not with a screen reader. The checklist for a person is in `SCREEN_READER_CHECK.md`.
- Three Cups on the public page was measured at 320×568, 320×660, 360×660, 390×660, and 1280×720 in all four themes, the narrow sizes with and without a desktop scrollbar. The Simulated label stays at least 8 px from the sound button, **Next cup** is at least 5 px above the fold at every one of them, and the face buttons do not move after an answer. No words on a page are smaller than 14 px, and a test checks the stylesheet and the screens. The exception is the landmark numbers on the live camera pictures, which are drawn at 12 px in the picture. The two `max-width: 340px` blocks in `src/styles.css` do this at 320 px.
- Every button made with `buttonClass`, the theme pickers, the link buttons, and the replay controls are at least 44×44 px at every width, and tests hold the shared classes to it. The replay timeline has a 44 px box that starts at the top of the colored bar, so a press on the bar seeks too. Its nine section buttons stand in rows of five below 500 px. Smaller on purpose: text links inside a sentence, such as **Source repository** (24 px). The agreement screen has **Reduce motion** in its header (`QuickMotionSwitch`), and it still fits 1280×720. The landmark numbers on the camera pictures stay 12 px.
- When the system asks for more contrast (`prefers-contrast: more` or `forced-colors: active`), High contrast is the default until someone picks a theme (`themeToShow` in `src/design/themes.mjs`, `themeChosen` in the stored choices). A picked theme stays, Paper too. **Follow system** in Settings and on the public page clears the pick, and the page follows the system again, also while it is open. A Paper stored before this field cannot be told from no choice, so it counts as none, and Forest shows until someone picks Paper once more. With forced colors the system's own colors replace every page color, whatever theme is picked, and the guest and the cups keep theirs. This was checked in Chromium with emulated settings, not with a real Windows contrast theme.
- Keyboard walk, in Chromium at 1280×720 and 320×568, in all four themes, `prefers-contrast: more`, and emulated forced colors: Tab through Three Cups with buttons from the first cup to **Start over**, the replay and its Shortcuts window, Home, and Settings. Nothing is skipped, and only the Shortcuts window holds the focus, until Esc or **Close**. The ring was compared in screenshots with and without it, at 3:1 or more on every side. Four defects were found and fixed: a control that Tab scrolled into view stood against the window's edge, which cut one side of the ring (`scroll-margin` on `:focus-visible`), and with forced colors the text under **Judge mode** on Home covered the ring's lower side at 320 px. At 320 px the table on the cloth summary covered the lower side of the sound button's ring, so there is a small gap now. The arrow keys did nothing on the replay timeline: the browser moved it 1 ms, which snapped back to the same frame. They now move one second, or to the next frame if that is further away (`stepTimeline` in `src/judge/play.mjs`). The walk was also done at 390×844. The camera screens were not part of it.
- The comfort switches live in `src/design/comfort.mjs` and `prefs.ts`. A new page-wide key must ask `mayShortcut`, and a test checks that. The result of **Save the cloth** comes from Electron's `will-download` in `electron/main.mjs`. It was tried in Electron on Linux with a finished and a cancelled download, without the real save window, and not on Windows.
- Backup idea SquintLens is commit `586530a` on branch `squintlens`. That branch contains 140 `test()` cases, is not an ancestor of `main`, and was not merged. Those tests were not re-run for this handoff.

## 2. What does not work or is not finished

- `main` has the new app and the new page since 8:41 AM Addis Ababa time on December 25, and a later restyle (`2332161`). This branch has both and more. **What waits for the next merge into `main`:**
  - the two layout fixes on the public page
  - the head tipped back
  - the words for the frown, and `MIN_FROWN_GAP` (its value is unchanged)
  - Three Cups with a nod in place of the frown
  - the zoom and forced colors fixes, and the larger words under the guest's answer, also on the public page (`docs/`)
  - telling a slow computer from a slow camera, the lighter camera screens, and both speeds in the saved files
  - the words for a late, stalled, or missing camera, for a bright window, and for a slow answer
  - the camera list on Camera test and Three Cups, and the choices kept between launches
  - the spoken verdict at the end of Camera test
  - the black bars of an upright phone
  - the face size check, the words for half shut eyes, the steadier frown reading, and the choice of a larger picture
  - the better advice in `scripts/read-results.mjs`
  - the new README, JUDGE, CHANCES, post draft, RECORDING, FACE_MODEL_CHECK, and this file. The post links to them on `main`
  - anything changed after your own camera test
- One Camera test has passed, the fifth, on `7908ec8`, with a lowering of 5.8% (see the top). Three Cups ran once on a real camera on December 26: brows up and the head shake were read, the nod for SUGAR was not. The new nod counter has not been tried there yet. The Windows check runs on GitHub with a fake webcam.
- Judge mode's built-in file is still generated data from `src/judge/generate.mjs` (`src/judge/sample-data.json`). **Load sample** can play a recorded file, but no real face clip has been saved.
- EthSL cards are drafts. No ASL or EthSL signer has reviewed the app.
- The desktop app keeps the camera choice, theme, sound, and switches between launches now. The page is served on port 43117 (`PAGE_PORT` in `electron/static-server.mjs`), and on a free one when that is taken, and then the choices start over for that launch. The agreement is kept apart in session storage, so it is still asked at every launch. Checked with two launches on Linux with one profile. If the port is taken, nothing else changes.
- No real screen reader (NVDA or Narrator) pass has been done, including the Judge live region, the shortcuts dialog, and the "Camera on" status.

## 3. What was never tested on a real camera

- The laptop's own webcam for the full test. All the tests so far used the phone.
- The larger picture, 1280 by 720, through SmartSpectra.
- Whether SDK 3.5.0 landmark indexes `1, 10, 33, 55, 105, 133, 152, 159, 234, 263, 285, 334, 362, 386, 454` sit on the real face through the SDK. They fit on 146 of 147 photos that look at the camera, using the face model file that ships in the SDK package, run outside the SDK (`FACE_MODEL_CHECK.md`). Camera test and Live mirror both have Show numbers for that check.
- Brow lowering above 5% (the real raise passed twice, at 26.1%), blink rejection, shake versus nod, and `TALKING` accuracy.
- Real Error 14 recovery, unplug or busy recovery, and the Windows PowerShell `npm.cmd` steps with a real Presage key. `scripts/with-app-env.mjs` now starts Vite with `node` and `node_modules/vite/bin/vite.js` instead of bare `vite`, so Windows does not need `vite.cmd`. That path was not run on Windows here.

## 4. Main files

- `electron/main.mjs`, `electron/key-vault.mjs`, `electron/load-env.mjs`, `electron/preload.cjs`
- `src/camera/face-session.mjs`, `src/camera/brow-test.mjs`
- `src/face-engine/geometry.mjs`, `src/face-engine/engine.mjs`
- `src/mirror/sentence.mjs`
- `src/cups/story.mjs`, `src/components/kindib/three-cups.tsx`, `src/components/kindib/cup-scene.tsx`
- `src/practice/cards.mjs`, `src/practice/round.mjs`, `src/practice/signal-chart.mjs`
- `src/self-test/score.mjs`
- `src/tracking/guard.mjs`, `src/tracking/watchdog.mjs`, `src/tracking/failures.mjs`
- `src/judge/generate.mjs`, `src/judge/play.mjs`, `src/judge/sample.mjs`, `src/judge/sample-data.json`
- `src/components/kindib/`
- `scripts/start-desktop.mjs`, `scripts/read-results.mjs`
- `README.md`
- `docs/replay.html`

## 5. Next tasks

What only Ace can do is the table in section 0. For Claude Code, when a file from the camera test or Three Cups arrives:

1. Read it with `node scripts/read-results.mjs`. Compare it with the numbers at the top of this file, in the post, in README section 7, and in JUDGE.md, which were read from the screen.
2. If the points are wrong, fix them from the saved map in `src/face-engine/geometry.mjs` and `src/cups/seen.mjs`. Never lower a mark to pass.
3. If a signer rejects a line, change only the wording they reject, and only write that they reviewed it if they did.

## 6. Notes for the DEV post (not published)

The draft is in `DEV_POST_DRAFT.md`. It follows the official template from the [challenge page](https://dev.to/challenges/presage-2026-12-09), with both prize categories and the required Consent and Data Handling section. It is not published, and every gap is marked `[ACE TO FILL: ...]`.

Fill in a camera result only from a saved report.

The post was shortened on December 25. The exact signal rules are now in README section 4, the photos and clips in `FACE_MODEL_CHECK.md`, and the camera story in section 0 here. Every sentence was checked against the code or these files. What was corrected or taken out:

- **The study.** The draft and the README said six native Deaf signers, up 21% and down 30%. A new search did not show those numbers. It shows the summary: 270 signed sentences were measured, and ASL courses do not teach the face well enough. Only that is said now. This session cannot open the page itself.
- **"Warns when the room is too dark"** and other small details were cut for length. They are still true and in the README.
- **The frown.** The post says that a small face and half shut eyes may be the reason. It does not say that they are.

## 7. The contest, requirement by requirement

Read on December 25, 2026. All three pages opened: the [challenge page](https://dev.to/challenges/presage-2026-12-09), the [contest rules](https://dev.to/page/presage-2026-12-09-contest-rules), and the [general rules](https://dev.to/page/official-hackathon-rules), which win if they disagree. The DEV Terms of Use and Presage's portal were not read.

| Requirement | Met? | Where |
| --- | --- | --- |
| Posted on DEV by December 27, 11:59 PM Pacific (Monday 10:59 AM in Addis Ababa) | **Not yet** | Ace publishes |
| Uses the submission template and the tag `presagechallenge` | Yes, in the draft | `DEV_POST_DRAFT.md`. The seven headings and both tags match the template |
| In English, to be able to win a prize | Yes | The draft |
| A working app with the SmartSpectra SDK | Yes, with a limit | `src/camera/face-session.mjs`. SmartSpectra read a real face for 3 minutes in several tests, and one Camera test has passed, with a narrow frown |
| At least one live signal, "such as pulse, breathing rate, HRV, or expressions" | Yes, as we read it | `FACE_LANDMARKS` in Three Cups. Kindib works out the expression itself from the points. Nobody at Presage or DEV has confirmed that this counts |
| Public code repository with setup instructions | Yes. **The newest version waits for the merge** | README, section 2 |
| Demo video that clearly shows the SDK and the live signal | **Not yet** | Plan in `RECORDING.md`. Gap 5 |
| Consent section: camera consent, storage, sharing, retention, deletion, telemetry, AI services | Yes. One gap | The draft. Gap 2, about the SDK's own folder |
| Test login or testing help, if a login is needed | Not needed | There is no login. Judges need their own Presage key, and the post says so. The page with buttons needs none |
| Names the prize category, and answers what the template asks for each | Yes, both | The draft |
| No diagnosis or treatment claims, no medical decisions | Yes | None in the app, the post, or the README |
| No covert monitoring, or monitoring without consent | Yes | The two boxes in `src/components/kindib/consent-gate.tsx`, at every start |
| New project, started inside the entry period (from December 9) | Yes, as Ace confirmed | The repository is from December 11 and its first commit from December 12. The post names the first idea, NefasTide |
| Not a November entry | Ace must confirm | See below |
| Original work, and prior work or open source credited | Yes | BrowUp in the post and the README. Packages, the font, and the AI tool under "Credits and license" in the README |
| Does not infringe anyone's rights | Nothing found | The drawings are made in code, and the font license is in `public/licenses`. This is not legal advice |
| AI tools are allowed | Yes | The post and the README say that one was used |
| Agent session | Optional | Gap 8. It must be set to **Make Public** and hold no keys |
| Hosting the app | Optional | The public page has the version with buttons |
| One entry per person, no teams | Ace must confirm | See below |

**Only you can confirm.** 18 or older. Working alone. A DEV account in good standing, with an email you read (winners have 7 business days to answer). No entry in this round yet, and this is not a November entry. Not living in an excluded country (Ethiopia is not on the list), and not an employee of the sponsor or in the household of one.

**How it is judged.** Use of the technology, usability, and originality. Judges check the SDK in the repository and the video. A tie goes to the post with the most positive reactions. One entry can win one prize.

## 8. A judge's fresh clone, and the links

Done on December 25 in a new folder, from this branch on GitHub, with the lines in the README. On Linux, because this session has no Windows. `npm.cmd` was `npm`, and `Copy-Item` was `cp`.

| Step | Time here |
| --- | --- |
| `git clone` | 2 seconds |
| `npm install` | 19 seconds. A home connection takes longer, the folder ends at about 870 MB |
| `npm start`, until the page is built | 1 second. The window itself was opened by the smoke script, because this machine runs as root and Electron refuses that |
| `npm run check` | 18 seconds, all pass |
| `npm run build`, `npm run pages` | 1 second each. `docs/` did not change |
| `desktop-smoke.mjs` | 64 seconds, passes |

The same steps on Windows, with `npm.cmd start` opening the window, are the last step of the Windows check.

**Fixed in the README.** It said Node.js 20 or newer, but some tools need 22. It did not say where to get a key, that Git is needed, how much space it takes, that the install may end with warnings, or what to press first. One limit was out of date, and three smoke scripts were missing from the list.

**Not fixed, for after the contest.** `npm audit` names 14 known problems in packages, two of them critical (Vite's development server when it is open to the network, and `cross-spawn`). Kindib's development server listens only on this computer. Changing versions now would change the app you are testing. `scripts/start-desktop.mjs` still lets Node.js 20 through, for the same reason.

**Links.** Every link in the post, the README, and JUDGE.md was tried.

- **Could not be opened from here, so not checked:** the eyebrow study (mavmatrix.uta.edu), the Presage portal (physiology.presagetech.com, the address is from the challenge page), the Gabarito font on GitHub, and git-scm.com. Open these four yourself.
- **Broken:** none of the others. No link in the post needs the merge to open.
- **Open today, but show the old version until the merge:** the repository and its README with both section links, `JUDGE.md`, `face-session.mjs`, `FACE_MODEL_CHECK.md`, and the public page with Three Cups and the replay. The README's `git clone` also gets the old app until then. So merge before you publish.
