# Screen reader check, still to do

The wiring was checked in Chromium with generated landmarks and an automated checker (axe-core). That shows what the page offers a screen reader. It does not show what one says, or if it is pleasant to use. Nobody has done this check with NVDA or Narrator yet:

- [ ] **Three Cups.** After each line the guest's answer is read once, and says if coffee was poured. The next button is easy to find.
- [ ] **Calibration.** Neutral and brows up are each heard in time to do them, 2.5 seconds each. Practice and Live mirror add brows lowered.
- [ ] **Lost face.** Close the shutter. "Kindib can't see your face." is read once, and so is the return.
- [ ] **Restart Camera and Clear.** Both are confirmed, and the reader does not go back to the top of the page without saying where it is.
- [ ] **Live mirror.** While you change faces, the new sentences are useful and not a stream of talk.
- [ ] **Replay.** During Play and while dragging the timeline, the reader keeps up.
- [ ] **Amharic.** The EthSL sentences are marked as Amharic. Check that an Amharic voice reads them, and what happens without one.
- [ ] **Keys.** The one-key shortcuts (such as C, L, P, T, J, 3) do not clash with the reader's own keys.
- [ ] **Keys and motion.** Both switches say their name, their state, and the line under them. With **Single-key shortcuts** off, every screen still works with Tab, Enter, Space, and Esc.
- [ ] **Save the cloth.** The result is read once.
- [ ] **Contrast themes.** With a real Windows contrast theme on, every label can be read, and Tab always shows where you are.

Decided, not a gap: the sound captions stay hidden from screen readers. They are written for people who see the page and do not hear the sound. A screen reader already reads the guest's answer, and it holds the same news: "Coffee poured" for [coffee pours] and [cup clinks], and "No coffee poured" for [two low notes]. Reading the captions too would add up to two more lines after every face, on top of that answer. This does not depend on the sound being on. The sound button is a switch, so a screen reader says on or off when it is reached and when it is pressed. If a tester misses the captions, this is the decision to change.
