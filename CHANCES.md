# Chances

Written December 24, 2026, for Ace, and updated December 25. The percentages are my judgement, not a calculation. There is no data on how the judges choose.

## The short version

**Everything depends on a real video.** One Camera test with a real camera and a real face has passed, so SmartSpectra reads your face on your laptop. No Three Cups run has been filmed yet, and nobody has seen it take your frown. If the video shows it reading your brows live, Kindib is a serious entry for Best Accessibility. Without that video it has almost no chance.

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

1. **Three Cups may refuse your frown.** The Camera test passed on December 25 with a lowering of 5.8%, and its mark is 5%. The calibration of Three Cups needs about 7%, and the brows have to come down as well. In a simulation a steady 5.8% was almost never taken, and 8% often was (`FACE_MODEL_CHECK.md`). So the second cup needs a stronger frown than the one that passed. Of nine people with a frown in photos and clips, two pass the calibration. The backup works without the frown: Three Cups leaves Tona out and says so, and `RECORDING.md` has that script. It still shows the best moment, the same signs with two faces.
2. **The camera, the light, or the laptop is too weak.** The camera has to hold 25 frames per second, and the laptop has to keep up with it. The first real test failed because the laptop did not. The full tests after it held their speed. Why the first was slow is not known, so it can come back, and recording the screen at the same time was never measured.
3. **The same idea was entered in November and did not win.** BrowUp also taught ASL eyebrow grammar, and it is not in the winners' post. The coffee guest is what makes yours different, so lead with the guest, not with the grammar lesson.
4. **No signer or Deaf person has seen it.** For an accessibility prize this is the weakest point. A judge who signs could find a mistake in a line. The project says openly that nobody has reviewed it, which is right, but it is still a gap.
5. **The field is large.** I counted 128 posts with the tag on December 24, about 110 of them real entries, for 10 prizes. More will come in the last days. The strongest close rival also uses eyebrows, to set the tone of a typed voice. It had 28 reactions.
6. **"Expressions".** The rules ask for a live signal "such as pulse, breathing rate, HRV, or expressions". Kindib reads face points and works out the expression itself. Presage's docs list face points in the same group as its expression metrics, so I think it counts, but nobody has confirmed it.
7. **Judges open `main`.** It has the new app and the new page since 8:41 AM on December 25. The fixes made after that wait on the branch, and HANDOFF.md lists them. Merge once more before you post.

## The rules, checked line by line on December 25

I read the challenge page, the official rules, and the template. The headings in the draft are the template's, in its order. The table of every requirement is in HANDOFF.md, section 7.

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

## Why it would lose

Written on December 25 as a tired judge who has seen thirty others and reads only the post, the README, JUDGE.md, and the public page. Worst first.

**Best Accessibility**

| Reason | Where a judge sees it | Now |
| --- | --- | --- |
| 1. No proof that it reads a real face | README, section 7: one passed Camera test, one person, a narrow frown | **Partly done.** The test passed. The video is what a judge will believe, and only you can make it |
| 2. Nobody it is for has tried it: no Deaf person, no signer, no learner | JUDGE.md and the post say so | **Only you.** One signer and one learner, even for ten minutes. Saying it openly is right, but it does not replace it |
| 3. It could shut out the people it is for | Three Cups did not start if the frown was not read, and in photos and clips that is five of nine people | **Fixed for the frown.** After three tries you go on without it. **Left:** a person who cannot raise their brows can only play the version with buttons |
| 4. The need was only claimed | No source anywhere said that learners get this wrong | **Fixed.** The README and the post link a study that measured eyebrows in 270 signed sentences and says that courses do not teach this well enough. I read its summary in search results, not the whole study. Open the link once yourself |
| 5. It teaches very little: three lines, one face each, and never the hands | The Three Cups screen, and "What it can't do" in the post | **Left.** That is the size of it. Say "practice for one part of the grammar", never "learn ASL" |

**Best Overall**

| Reason | Where a judge sees it | Now |
| --- | --- | --- |
| 1. No live signal on video | The Demo section is empty | **Only you.** The rules ask for it |
| 2. "Any face tracker could do this" | It uses one kind of signal, the face points. No pulse and no breathing | **Partly fixed.** README, JUDGE.md, and the post now say what SmartSpectra does that a plain webcam cannot. It is still true that another face tracker could give points too. Do not claim that it couldn't |
| 3. The idea is not new | BrowUp did ASL eyebrow grammar in November, and the post credits it | **Left.** The guest, the coffee, and the cloth are the difference. Lead with them |
| 4. It is short, and it is hard to run | Two minutes of play. Live needs Windows and a key | **Left.** So the video has to be enough by itself |
| 5. It reads like careful software, not like a person | The post was long, with three headings that the template does not have | **Partly fixed.** The post is shorter and has only the template's headings. The two or three sentences about your own home are still missing, and only you can write them |

I would add no more features before Monday.

**Played again at video size on December 25,** with the stand-in face and the sound off. The first two cups are clear without sound. The third was not: the wall said "Tell your guest no" and never said what the guest had asked. Now it does. After the restyle the script was played again: 78 seconds, and every shot was looked at 680 pixels wide. The small words under the guest's answer were hard to read there, and are now larger. The answers stay on the wall long enough to read, if you wait 3 seconds before the next press.

## What to change in the plan

All times are Addis Ababa time. The deadline is Monday, December 28, 10:59 AM.

1. **Friday: the camera test. Done, it passed at 4:40 PM.** Tonight, rehearse Three Cups with the stronger frown. The steps are at the top of HANDOFF.md.
2. **Friday: ask one person who signs.** Even ten minutes with one signer helps more than any new feature. Ask only about the three coffee lines. Write down what they said, and name them only if they agree.
3. **Saturday: record.** Use the script in RECORDING.md, with captions. If a cup goes wrong, record that cup again.
4. **Saturday evening or Sunday morning: merge once more, check the public page, and post.** Do not wait for Monday. Ties go to the post with the most positive reactions, so an earlier post helps, and you keep a day for problems.
5. **Write two or three sentences yourself,** about the coffee ceremony at home or why eyebrows caught you. It is the part no other entry can copy.
6. **Enter Accessibility first.** Keep the Game category too. It costs nothing, and every entry is considered for Overall anyway.

If the camera still fails on Saturday, say so in the post and show exactly what failed. Do not show the buttons as if they were your face.
