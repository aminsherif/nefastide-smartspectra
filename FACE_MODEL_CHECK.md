# Photos and clips run through the face model

Done on December 25, 2026. **This is not a camera result.** Photos and clips of other people went through the face model outside SmartSpectra, and the points went into Kindib's own code. No webcam, no Presage key, and no SmartSpectra session was used. It shows if Kindib's rules fit real faces. It does not show that the app works.

The model is `face_landmark_with_attention.tflite` from the SDK package (3.5.0), run with MediaPipe 0.10.21 on pictures made 640 by 480. The SDK may find, crop, or smooth a face in another way.

## What was found

| Question | Result |
| --- | --- |
| Do the point numbers fit real faces? | Yes. The model found a face in 289 of 348 photos. Of the 147 that look at the camera, 146 fit. The other one is the back of a head, where the model was wrong |
| Glasses, beard, turban, scarf, fringe, dark and light skin | The points sat on the brows and eyes in the pictures looked at |
| Head leaning 15 degrees more | **Fault, fixed.** Before, 13 of 290 facing photos were called wrong. Now 2 of 286 (two of them were taken out of the set later) |
| Dim picture (22% of the light, with noise) | No false alarm on a facing photo. The model lost 1 face in 7 |
| Face made less than half as large | No false alarm on a facing photo. The model lost 4 faces in 10, so sit close |
| Wrong point numbers on real faces (reversed, mirrored, shifted, shuffled) | Always caught, as before |
| Eyes shut or looking down | **Fault, fixed.** A sinking eyelid read as raised brows, by 13 to 25%. It could start "brows up" in Three Cups and could pass the Camera test |
| Head turned far to one side | **Fault, fixed.** It read as raised brows |
| A frown that also narrows the eyes | **Fault, fixed.** It could cancel itself out in the calibration |
| Head tipped far back | **Fault, fixed.** It read as raised brows. Now the brows do not count while the chin is up by about 20 to 25 degrees, and Three Cups asks for a straight look |
| Head shake and nod | A man who shakes his head for 5 seconds was read as a shake for those 5 seconds. A clip of a person signing NO gave a shake, and one of a person signing YES gave a nod |

## The pass marks

No mark was changed. This table is from the clips. Only two people in them move their brows clearly, and nobody asked them to frown. The next part has more people.

| Face | Reading | Mark |
| --- | --- | --- |
| Man, clear raise | 21.9% | over 15% |
| Woman, small raise, under a second | 14.8% | just under 15% |
| Man, no raise | 4.4% | under 15%, right |
| Woman, brows pulled together, eyes shut | 2.6% lower | under 5%, **missed** |
| Man, sad mouth, brows down | 0.9% lower | under 5%, **missed** |

So 15% looks right.

## The frown, with more people

**Nine people in all, and that is too few to change a mark.** Seven are new, from photos of the same person with and without a clear frown. Two are the clip people above. Four of the seven are children, whose faces have other proportions.

**How they were chosen.** 21,371 facing photos in the Open Images training set went through a small emotion model that looks at the picture, not at Kindib's numbers. Titles such as "Frown" and "Angry" were searched too. A second model grouped photos of the same person by the same photographer. About 165 groups were then looked at by eye. A person was kept only if the frown was clear and another photo showed the same face without a smile, with the head turned and tipped no more than the Camera test allows. A person was not dropped for a bad number. A screaming or pouting face, or a small squint, does not count as a frown.

| Person | Inner brows closer | Brows lower | Compared with |
| --- | --- | --- | --- |
| Man, angry face, teeth shown | 6.0% | 24.5% | 1 photo |
| Woman, snarl, head turned | −2.4% | 4.8% | 1 photo |
| Woman, puzzled frown | 2.0% | 5.7% | 1 photo |
| Girl, very strong scowl | −2.9% | 28.5% | 2 photos |
| Girl, frown in the sun | 7.9% | 43.9% | 2 photos |
| Small child, frown | 6.5% | 11.0% | 2 photos |
| Small child, frown, head leaning a little past the limit | 10.5% | 7.6% | 2 photos |
| Clip woman | 2.6% | | the same clip |
| Clip man | 0.9% | | the same clip |

A minus means that the points moved apart. The girl with the strongest scowl of all reads as no frown in the inner distance: the model did not see her brows come together.

**How much a face that is not frowning wobbles.** 104 clips of two signers who keep a still face on purpose while they sign, blink, and move ([ds006239](https://openneuro.org/datasets/ds006239)). The numbers are how far the reading strays from the person's own middle. 95 of 100 readings are inside them.

| | Inner brows | Brow height |
| --- | --- | --- |
| Any single reading | 2.7% and 3.0% | 16.3% and 6.3% |
| During a blink | 2.4% and 3.5% | |
| During a small turn | 3.8% and 3.4% | |
| Chin 10 to 20 degrees down, points turned in software | about 0% | 12 to 26% lower |
| Middle of about 1.2 seconds, close to one calibration pose (99 of 100) | 2.8% and 3.6% | 14.0% and 9.8% |

**Which way of measuring is best**

- **Inner distance** is steady, but with a 5% mark it misses five of the nine people.
- **Brow height** moves in all seven photo pairs, and between photos it tells a frown from a still face better: right in 86 of 100 comparisons, against 70 for the inner distance (117 pairs of still photos). But looking down reads just like a frown, and a signing face strays as far as a frown does.
- **Both added together** was right in 85 of 100, no better than height alone, and looking down sets it off too. **Both required**, as Three Cups does it now, was right in 79 of 100, and looking down does not set it off.

So no way is clearly better and also safe. The measure was not changed. Photos taken on other days with other cameras add their own error, so these numbers are rough.

**Could brow height count beside the inner distance, so that either one is enough?** Checked again on December 25 from the numbers above. It is not clear, so nothing was changed. Looking down 10 to 20 degrees already lowers the brow height by 12 to 26%, so the mark would have to be over 26%. Of the five people the inner distance misses, that adds one, the girl with the strongest scowl, at 28.5%. The two women are at 4.8% and 5.7%, inside what a still face does, and the two clip people have no height number. Height during a blink or a turn was never measured. Leaving out frames with the chin down would allow a mark of about 17%, and it still adds only the same girl.

So a frown can stay unread. That is one reason why Three Cups asks for a nod in its second cup since the evening of December 25. What this page says about Three Cups and SUGAR WHERE is about the version before that. Practice and Live mirror still use the same frown and the same marks.

**What the marks do.** 5% lets 4 of the 9 through and stays above the still faces. The calibration of Practice and Live mirror asks for more: `MIN_FROWN_GAP` (0.02 in `src/face-engine/engine.mjs`) is about 7% of the inner brow distance (6 to 8% on 147 facing photos), and only 2 of the 9 reach that. "The frown mark" in `HANDOFF.md` says what to do with this.

## Is a frown of 4% to 6% enough for the calibration?

**Almost never. This is a simulation, not a camera result.** It was asked because one real Camera test passed with a lowering of 5.8%.

**How.** The wobble is real: 3,810 frames of the two signers in ds006239, who keep a still face while they sign. Their brows were set to the resting distances measured on one real laptop test. A frown was added, and the points were rounded to whole pixels with 110 pixels between the eye corners. Then Kindib's own code did the rest: the 7.5 second calibration, and SUGAR WHERE for 4 seconds. In the calibration half of the wobble was used, because nobody signs there. 500 tries for each number. The first number is with calm clips, the second with many short clips joined, which is rougher than a real person.

| Frown | Calibration takes it, brows also come down | The same, brows hardly come down |
| --- | --- | --- |
| 4% | 0 and 0 in 100 | 0 and 0 |
| 5% | 0 and 0 | 0 and 0 |
| 5.8% | 0 and 1 | 0 and 1 |
| 6% | 0 and 2 | 0 and 2 |
| 7% | 53 and 18 | 6 and 10 |
| 8% | 77 and 35 | 19 and 15 |
| 9% | 87 and 41 | 34 and 18 |

"Also come down" means that the brow height drops by 4% in a frown of 5.8%, and more in a larger one. "Hardly" means 2%.

- **What fails first** is the inner brow distance. The calibration wants it to shrink by 0.02 of the eye distance, which is about 7% on that face. The Camera test wants 5%. Under 6% the brow height often fails too. From 7% on, the reason is mostly readings that jump, or the brow height.
- **A frown is not the same each time.** If it varies around 5.8% by 1.5 points, one of three tries is taken in 29 to 52 of 100 cases when the brows come down too, and in 10 to 12 when they hardly do.
- **On the line** SUGAR WHERE was read right in about 80 to 90 of 100 cases when the frown was as strong as in the calibration and the brows came down too. After a calibration at 8%, a frown of 5.8% on the line was read right in 34 to 55 of 100 cases, and one of 5% in 14 to 33. The mistakes were mostly "neutral", "shake", and "nod": when the frown is not caught, the head movement decides.
- **What this cannot say.** Two signers, small faces in the clips, and a made-up frown. A real frown moves more than these points, and a person tries harder when asked again.

No fault was found, and no mark was changed.

## Sources

Nothing from here is in this repository.

- **Photos:** [Open Images](https://storage.googleapis.com/openimages/web/index.html), validation and test sets. All 348 are listed there as [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). They were picked by label (one large face, not a drawing, no child label). Some are not usable faces, such as a mask and a painting.
- **Clips:** [intel-iot-devkit/sample-videos](https://github.com/intel-iot-devkit/sample-videos), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): `head-pose-face-detection-female.mp4`, `head-pose-face-detection-male.mp4`, and the webcam clips in `asl_gestures`. The people there make signs for a demo. They are not a signer review.
- **Still faces:** OpenNeuro [ds006239](https://openneuro.org/datasets/ds006239), folder `stimuli/LocalASL`, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Not a signer review either.
- **Frown pairs:** Open Images, training set, listed there as [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). The first photo is the frown.

| Person | Frown | Without | By |
| --- | --- | --- | --- |
| Man, angry face | [59ecb303927a6345](https://www.flickr.com/photos/greggoconnell/221521979) | [1](https://www.flickr.com/photos/greggoconnell/386845872) | Gregg O'Connell |
| Woman, snarl | [a281386ed143fe5c](https://www.flickr.com/photos/cmrnrb/18481058862) | [1](https://www.flickr.com/photos/cmrnrb/18297510318/) | cmrnrb |
| Woman, puzzled | [7fb377679e3c4643](https://www.flickr.com/photos/jimfischer/861771610) | [1](https://www.flickr.com/photos/jimfischer/406368195) | Jim Fischer |
| Girl, scowl | [f5c4602bc4e025f5](https://www.flickr.com/photos/stevendepolo/6342147823) | [1](https://www.flickr.com/photos/stevendepolo/5279571734), [2](https://www.flickr.com/photos/stevendepolo/8292908096) | Steven Depolo |
| Girl, in the sun | [38fa299db492ceeb](https://www.flickr.com/photos/cambodia4kidsorg/180193873) | [1](https://www.flickr.com/photos/cambodia4kidsorg/269249986), [2](https://www.flickr.com/photos/cambodia4kidsorg/1217360679) | Cambodia4kids.org Beth Kanter |
| Small child | [44555151df61992c](https://www.flickr.com/photos/donnieray/16358607331) | [1](https://www.flickr.com/photos/donnieray/16818276537), [2](https://www.flickr.com/photos/donnieray/12393717044) | Donnie Ray Jones |
| Small child, leaning | [10627582450eb987](https://www.flickr.com/photos/nojofoto/8463914811/) | [1](https://www.flickr.com/photos/nojofoto/8465010636), [2](https://www.flickr.com/photos/nojofoto/12590974865) | Jose A. Perez |

Photos looked at closely:

| Open Images id | What it shows | Photo | By |
| --- | --- | --- | --- |
| `bdb9f0d335efca16` | leaning head, glasses, white beard | [Yeah, fantastico Project 365(3) Day 351](https://www.flickr.com/photos/elwillo/6774567993) | Keith Williamson |
| `7154fc3cd6030ee6` | leaning head, glasses | [Just call me Art. Dee Dedede Dede Dede Dede Dede Dee. #halloweencostume #musicman #simonandgarfunkel #instagood #instaspooky](https://www.flickr.com/photos/goawayreadsomebooks/15059306823) | Christopher Jimenez |
| `fe3a637c3c44aabc` | hat | [Conrad Chavez-Southwest Region](https://www.flickr.com/photos/usfwshq/10706634455) | U.S. Fish and Wildlife Service Headquarters |
| `273b2dfbd9506c34` | headscarf, full beard, half turned | [DSC_0085المليفي](https://www.flickr.com/photos/budawood/17037044381) | budawood |
| `1a7c0670258df452` | turban, half turned | [The Grey Matter](https://www.flickr.com/photos/shashwat/1579126652) | Shashwat Nagpal |
| `af5ef81b2799f6cf` | turban, full beard | [20110416_DSC_0423_D300S](https://www.flickr.com/photos/graphia/5663890208) | Marco Ghitti |
| `341505f8fbf5ef46` | scarf over the head | [Festival of Chariots 2009 10](https://www.flickr.com/photos/garryknight/3684835796) | Garry Knight |
| `2cbcdd81ef0f4086` | hat and headband | [Carifiesta parade - Montreal](https://www.flickr.com/photos/zanastardust/185468009) | Rosana Prada |
| `352c02d5023fa392` | long hair near the brows, beard | [Tafari hanging at the Plaza](https://www.flickr.com/photos/humblog/14385466235) | Bob Doran |
| `ec4fa472adcc9bce` | fringe near the brows | [delete](https://www.flickr.com/photos/meganmajewski/6941469385) | megan majewski |
| `f9c302e27463aaeb` | fringe over the brows | [This guy does not exist. Average of two men.](https://www.flickr.com/photos/averageface/8245761717) | Jun&#x27;ichiro Seyama |
| `625a5033a15724f0` | glasses, cap | [Justin Graduates](https://www.flickr.com/photos/bobnrenee/17629599873) | Bob n Renee |
| `a975e18d32b0c6b7` | head tipped back, laughing | [DSC_0267](https://www.flickr.com/photos/rondon79/15269478876/) | rondon79 |

<details><summary>All 348 photo ids (v is validation, t is test)</summary>

t:eb1f31977655f5e9 t:c09462b5cf6fe0dc v:5a1600c71cb5d944 t:32b98835018c9d96 t:185c3ddefbbee703 t:51d3e2ecbc8b96e9 t:93c48976983d3add v:f19583431906a6a1 v:4baab4fb480b6218 t:c29880b56d902329 t:6f5898c9d39cbea4 t:91ba44a1d6d5ba91 t:273b2dfbd9506c34 v:aa4206ef127b7fd6 t:352c02d5023fa392 t:20faa52e7314007a t:bdb9f0d335efca16 t:80edaf9babd08480 t:01b6f2916da98895 t:d6a03010c5495261 v:9c256b63cdc6ad2f t:7e1d776f020017da t:7a93db65804b585f v:625a5033a15724f0 t:299cc67b813f68d6 t:8b79a42152b0a786 t:35dae1f9580b04c2 t:8b502818168a734a t:21db7e9cf0d77a10 t:dca4303ec0fa1dd9 t:0cbf5c97b9649c06 t:0e46028118d0a293 t:aed703c796594a37 t:dbd708dbc73ee345 t:1e6688403ba19194 v:60828c9cfc420e0d t:6b73a264ad726d58 t:d89bd69057eebfd7 v:38136306a3600d6f t:0270eeafbdf1f14b t:5fc55b8ccbbfe4ba t:d9f4fd5b8c109fcc v:e8ed4fb8d2ff2258 t:f655004797f7cd88 v:4afefb46b679bff9 t:e6c1f257ce59acf4 t:d48cbb4b4abec301 t:15a1988c5841b7d3 v:3afa8d9797eb9e05 t:1a7c0670258df452 t:52ec964f940e5186 v:af5ef81b2799f6cf t:e787fc306a7d23b7 v:e2bd21c7e6e33376 t:37ee93d6decf3bd6 t:10391dde8f47bdec t:431cf78e4f2c581f v:836748a0b6a41b96 t:3b8e476104237396 t:f9c302e27463aaeb t:ec4fa472adcc9bce v:19a1b853f290f2b7 t:7fa782668c95918d v:f19fd946cbf61f18 t:f87e6bc1d555ad4d t:7faef110353d439f v:11084bb641dd2e3a t:e83bb3f05e8e886e t:524dd71ed131eaaa t:e896ae22cfe6b13c t:3fc84db76f5cbd8b t:582f2e7147a8c5e1 v:a69f8176b85d5a7a v:9746c3a87d36afb4 t:919228a0d46b07f8 t:a021cf9d9c77a64d v:a6f115d58921b153 t:7154fc3cd6030ee6 t:73ae2abca4dda419 t:9c8981170fa24e39 t:48795b18aaa6c2f4 t:0e3f82eae457eb49 t:4cc83d377cf1021b t:6cc09a4de26a6cc4 t:c5fe959335fef72e t:74e967fea5c006b3 t:dc8754f8aa30da4e t:f3d38a02ddca92ce v:bbe0a42e7a110ace t:b4f96d152a562af6 t:510447110daccb6a t:580217380f0bdb0d t:5a4040a0a85945c5 t:3f200dad29f3a453 t:8aca0c0227a59657 t:d9218250b0fbb84e t:ada147dedf82a781 t:bd9cc44edf65c48f t:88cd44a5ca8d6438 v:bfdd21e1b5256a9e v:5b4690fb7078ad5c t:64224a597cc35c01 t:dcc2d2329d57e864 v:7a23330c4180f7ea t:fe68f56de86303c0 t:9463e37445dc0e0d v:9b0ca014dba73713 t:7d0e89518f88016b t:c81a90ac1aeeda9e t:a5e468667872cdf3 t:08f0e23313c11e1b t:40fa8dbce6647b88 t:88f62781b0265743 t:e2a8426aaf123184 v:a0d4cf77b7e50f64 v:6a42deca2e883911 t:bb89edceccbe3e25 t:4ce38357c3fb6c68 v:bb8df79a7351d1b1 t:1ac0eeb5797b1f9d t:597cf0cf75a7786e t:45d75be232141a87 t:c679496b6b3c978b t:327e1b865bc69c9d t:9af1c2ed1b8b0687 t:1876fac522be5e73 v:b23e6738ad1ae3a6 t:3d313508b4de09d3 t:7bce689cc339f5a1 t:645f5a8b0e4d17f0 t:203aee03038f87aa v:43d3e75d8266c4b6 v:b5951f9b9138f429 v:a6a7dcf14dd9f0f1 t:734fb0fc03b72d2a v:8c1a88fb02e198ce t:a6694e6af0d418af v:0fd31ac7fcc2f3bb t:2e4989ba262ad6fb t:7bf4ede28b2ac4b3 t:678636d857bd3e36 t:d246fb900c65888c t:f340a8622b1495b1 t:b0dc841aec50bcbd t:ac308cae7e2b6cd7 v:9ad6011a5a20bc0b v:b7052bbb719e9b17 t:d63b1e9123ae94ac t:a78e360b5810e9e3 t:e50195f6f3ae9300 t:9553b9608577b74b t:f9a46d10408ce763 t:bfbe717e98364f6b t:9503b60a4b95e9a6 t:5b7f731d7e14daf5 t:48523c3cfb543190 v:318bf6bc2ab15303 t:eb52e3eb959ede05 v:a2c3dedcab286534 v:a5d472f1030b942f t:5f1751e06c776f73 t:371c0f41bb073e7d t:873a7253a5acc9e8 t:097dbbc1971163f8 v:62c3a0c8ce3a6ac6 t:524c8d43b8ac8dfb t:a721c4a00bbfaf87 t:48b353b5f32803c0 t:fcc399bd2419c518 t:b0f419d6d3cabb9a v:2993034acbaccf54 t:a292635f67460ee5 v:09d64f43c7111879 v:a1c2674ccaa452d3 t:bb8546329effb4c4 t:eaba9c972008bf22 t:934e3bde953a6f65 t:6032d42bd1906536 t:5f0e980ee13e099f t:bb71ce29b9eb94be v:b1d4c65a05fb7095 t:b15333cf34916283 t:d3366abb9d508334 t:269aa6e87201904a t:e2af8ee0aa5add2f t:071f92fabb774f82 t:78b1a7f28a13da88 v:edff7663ed66bb73 t:e5f6f9164a221de6 t:028e1a8a114948b2 t:8a2ddcd65ef8f584 t:96da97f4db095fee v:69594f625eccd019 t:cedd15d33c274568 v:5f163c8c866535d2 t:d598774f0905b89b t:0321a5a3441e581d t:c9943e1c42c77df3 t:1963ebc58aaf9ea9 t:b8e5f4c7aa1bd791 t:e20b097865542ad4 t:2cbcdd81ef0f4086 t:8adb63ff9101b244 v:0737fd0c1d110dd7 v:68fddea7de2d2448 v:6ddaa60a6cc9016d t:2c3f4792f9b2cc8e t:67100ba98182d928 t:73bc60f2db2f1e0f v:fe3a637c3c44aabc t:bf10d92b6f6af8e3 v:b5f7e11e21af90c7 t:f43c994fad951ac8 t:c721e1dc40bb052c v:52db0342612d8e96 t:350cc69b68e4b8e5 v:782f28b271c35537 t:7d7a525a430133b7 v:c757cbcb7ea47f60 t:3324d71f7be14747 t:341505f8fbf5ef46 t:e81e7dcdee1cdb27 t:ae08d2783662ef70 v:d6f555694b216c17 t:939016404f27a27f v:d2eb54485c70b747 t:aea6bda54be4d433 t:a975e18d32b0c6b7 t:f46c234267ae624a t:b5d42ee9e53935cd t:08c71a523c80c216 t:679debd6fcde6410 t:1a21202f785a6df7 v:8041aa40f427e248 t:4f8eb3a4315daadb t:e39b8070009a1dda t:c22a3f66673a77cd v:ab753efd8ecb80ea t:d17debc1fee9dc0d t:b337bd5d04830eb7 t:c8f059eb1fb8e1a7 t:63d82673d0794060 v:da5aa2ff88b788f1 v:71c3ba0d76771bd1 t:35e9d7b413412f96 t:c4ddd60b145f47fc t:070c30c74b07560b t:f647a3e6d31ee90d t:72a62f0ebcadb6f9 t:e67e045304d54e3e t:effaa67daa029398 t:25748abdd837440a v:5d8d2efdbd18a0a6 t:640cc4209379d6d9 t:7f8d8d2d5702725f t:5526f66a41afdc4c v:7be174c88e2c4853 t:692f1b670c566bb9 v:93f12eda23022ec1 v:862c5b6b0a8b2437 v:68c05a975241feb7 t:fb81bce006d17076 t:75fb4e39c837113f v:39e3d914d2e6fea3 t:b1638dbd347d7993 v:bc37ccba2857d1e7 t:995cb446ee9f886b t:fe757bde84fcaa14 v:861b52e55a452685 t:d0ed76e0533a914d t:36f4b1543639eb64 t:b7a1435b16b4fc39 t:7a493b7b5d6823f0 t:4275d01c05821a73 t:74f555ea65fcd681 v:985ff5921c34ad03 v:66f190cca20533ed t:adca85f1e4ed8cc5 t:542526fcdf9d06ba t:e1b9deba9a2fea75 v:e6972f46818cba49 t:94980e6b372153b6 t:2636d64b4e7d3148 t:315e235218bca84b t:5dc682c0795d651f t:e924945d2f1e8eb1 t:4a6fcc166323c5c0 t:808bfc45836b5783 t:f3b56c8e67b8981f t:d76393249dfed2cc v:2678adb3c12a15af v:f875b252a59ee1e9 t:6ede9e210280f2c5 v:385f02fc9d56ebd8 t:fb607c1cdb06fa4c t:be265201d5152ba3 t:ec2b2e122d102761 t:6e8df2cbc8bdbe15 t:58ad8658dcea147d t:edf3c4ae04ad87cc t:f0441d885905c979 t:86ce994668304880 t:5140d8ea335918a1 t:d195a85bbc9ed68a t:6c3cec29b6573779 t:26510fa529bb12c5 t:8e963f7bc401a9d4 v:9c684ce50e16784e v:d9a2eaa90a597834 t:9814f9f828035064 t:23b391ebb4ccc8ab t:27ba2858e4182e7b t:8f4bdff26ad3c453 t:2314788c79a29c1e t:ecf75fac1113ff94 t:bf45e527c939e78f t:65e520c18584e3d8 t:ac451bea91d31df8 t:b66efd45ba6f1485 t:10e00d96146ee32c t:2112c5c0301d2e3b t:2b4a6088b668b677 t:b3d5fbafe745019f t:5e3d1ca2b836f7b5 t:e489ab78cd84214f v:84ad4ec3892221c7 v:8892e718f9108db9 t:16d45220c1145f8b t:8af6e0131db1fa08 t:16e14bf0e45d8fe6 t:d9d9648d039835f9 t:e70da64d9232a10c t:ccddcb044b4bb35d t:6578a81232b6990b t:f51ea902f2eac1cf v:535c2a3ed09247c8 v:4326d686f74f768e t:a5fd24fe4683492b v:9a59d0d01df0fac5 v:1b0366e125f4e3db t:fafcc462e01e6249 v:3d196d7b8401a2d1 t:cb4c56bd578b2e22 t:bafc3ea16160f9d2 t:8b37083d9a212226 t:bb3c4d60b28451aa t:9f80a39c085c1dfa t:cf07f62c8eeb30bd

</details>
