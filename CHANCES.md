# Chances

Written December 24, 2026, for Ace, and updated December 25. The percentages are my judgement, not a calculation. There is no data on how the judges choose.

## The short version

**Everything depends on a real video.** Nobody has run Kindib with a real key, a real webcam, and a real face yet. If the video shows it reading your brows live, Kindib is a serious entry for Best Accessibility. Without that video it has almost no chance.

| Prize | If the live video works | If there is no live camera in the video |
| --- | --- | --- |
| Best Accessibility or Wellbeing (3 prizes) | about 20 to 25% | about 2% |
| Best Overall (4 prizes) | about 5 to 8% | under 1% |
| Best Game or Interactive (3 prizes) | about 5 to 8% | under 1% |
| **Any one prize** | **about 25 to 30%** | **about 3%** |

One entry can win only one prize. So the most likely result, even with a good video, is no prize. An entry picked at random has about 5 to 9%.

## Why it can win

- **The signal decides something.** November's winners were praised for that. Forget your eyebrows and the coffee stays in the pot. A judge gets it in ten seconds.
- **It is a real accessibility need.** You cannot see your own eyebrows while you sign. I saw little sign language in this round.
- **Most entries use breathing or pulse.** This one looks different and has a place and a character of its own.
- **It is honest and careful with consent.** That was praised in November too.

## The biggest risks, worst first

1. **It has never read a real face.** This is a smaller risk than yesterday. Presage's own model card links MediaPipe's chart as its numbering reference, and Kindib uses those numbers. On December 25 the same model file read 348 photos and a few clips of real people, outside SmartSpectra, and the numbers fit. That also found faults, now fixed ([FACE_MODEL_CHECK.md](FACE_MODEL_CHECK.md)). It is still not proven through SmartSpectra with a camera, and a frown is the weakest reading: of nine people with a frown in photos and clips, four pass the 5% mark and two pass the calibration. The app now checks the points while the camera runs and tells you if they do not fit, and the saved file can hold what is needed to fix them.
2. **The camera or the light is too weak.** The laptop has to hold 25 frames per second. Dim light is the usual cause of failure.
3. **The same idea was entered in November and did not win.** BrowUp also taught ASL eyebrow grammar, and it is not in the winners' post. The coffee guest is what makes yours different, so lead with the guest, not with the grammar lesson.
4. **No signer or Deaf person has seen it.** For an accessibility prize this is the weakest point. A judge who signs could find a mistake in a line. The project says openly that nobody has reviewed it, which is right, but it is still a gap.
5. **The field is large.** I counted 128 posts with the tag on December 24, about 110 of them real entries, for 10 prizes. More will come in the last days. The strongest close rival also uses eyebrows, to set the tone of a typed voice. It had 28 reactions.
6. **"Expressions".** The rules ask for a live signal "such as pulse, breathing rate, HRV, or expressions". Kindib reads face points and works out the expression itself. Presage's docs list face points in the same group as its expression metrics, so I think it counts, but nobody has confirmed it.
7. **Judges open `main`.** It has the new app and the new page since 8:41 AM on December 25. The fixes made after that wait on the branch, and HANDOFF.md lists them. Merge once more before you post.

## The rules, checked line by line on December 25

I read the challenge page, the official rules, and the template. The headings in the draft are the template's, in its order.

**Fine**

- The deadline is December 27, 11:59 PM Pacific, which is Monday, December 28, 10:59 AM in Addis Ababa.
- Ethiopia is not on the list of excluded countries.
- The post must be in English, with the tag `presagechallenge`. The draft has it.
- The repository is public, has setup steps, and needs no login.
- Consent and Data Handling covers storage, sharing, retention, deletion, telemetry, and AI.
- AI tools are allowed. The Agent Session is optional.

**Unclear points. The first is answered**

1. **When the work started: answered.** The rules say development must start during the entry period. Ace confirmed on December 25 that no NefasTide or Kindib code existed before December 9, 2026. The repository was made on December 11 and the first commit is December 12. That commit is a different idea, "NefasTide breathing companion", and the repository still has that name, so the post says that it began as another idea inside the entry period.
2. **"Expressions".** Risk 6 above.
3. **How judges run it.** They need their own key and a Windows computer. The rules say they may judge from the video and the repository, so the video has to be enough by itself.
4. **One entry.** Only the first post you submit counts. Do not publish a test post with the template.
5. **You.** 18 or older, working alone, and with an active DEV account. Only you can confirm these.

**Gaps that only you can close:** the video, the public link, and one more merge into `main` for the last fixes. The GitHub page also has no description and no link. Add them under the gear beside **About**.

## What a strict judge would say

| Weak point | Now |
| --- | --- |
| You could not see what SmartSpectra reads while you play | **Fixed.** Your brows are drawn on a larger camera picture, in the color of the thread you are weaving |
| Small print under every scene, explaining words the player never asked about | **Fixed.** Cut to two short sentences |
| README and JUDGE.md were walls of text, with internal to-do lists. That reads as AI made | **Fixed.** Each is about half as long |
| The video spent nine seconds on a simulated replay and more on a report file | **Fixed** in the script. Every second is now live, except the agreement screen |
| The headline was almost the same as BrowUp's title | **Fixed** in the post draft: "Raise your eyebrows, or nobody gets coffee" |
| The Camera test ended with a formula | **Fixed.** Removed from the screen |
| Too many side screens: Live mirror, Practice, Self test, Judge mode | **Left.** They work, and removing them now could break something. Do not show them in the video |
| The replay's plain drawn face looked poorer than the coffee scene | **Fixed.** The replay now shows the same guest, moved by the sample's points |
| The DEV draft is long and careful, and has little of you in it | **For you.** Only you can write why you made this |

I would add no more features before Monday.

**Played again at video size on December 25,** with the stand-in face and the sound off. The first two cups are clear without sound. The third was not: the wall said "Tell your guest no" and never said what the guest had asked. Now it does. The answers stay on the wall long enough to read, if you wait 3 seconds before the next press.

## What to change in the plan

All times are Addis Ababa time. The deadline is Monday, December 28, 10:59 AM.

1. **Friday: the camera test.** Before anything else. Lamp in front of you, charger in, Teams, Zoom, and the browser closed. The commands are at the top of HANDOFF.md. Save the results, also if it fails, and send me the file. Friday is early enough to fix it, Sunday is not.
2. **Friday: ask one person who signs.** Even ten minutes with one signer helps more than any new feature. Ask only about the three coffee lines. Write down what they said, and name them only if they agree.
3. **Saturday: record.** Use the script in RECORDING.md, with captions. If a cup goes wrong, record that cup again.
4. **Saturday evening or Sunday morning: merge once more, check the public page, and post.** Do not wait for Monday. Ties go to the post with the most positive reactions, so an earlier post helps, and you keep a day for problems.
5. **Write two or three sentences yourself,** about the coffee ceremony at home or why eyebrows caught you. It is the part no other entry can copy.
6. **Enter Accessibility first.** Keep the Game category too. It costs nothing, and every entry is considered for Overall anyway.

If the camera still fails on Saturday, say so in the post and show exactly what failed. Do not show the buttons as if they were your face.
