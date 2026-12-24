import { FACE_NAME, type FaceSaid } from "@/cups/story.mjs";
import { DRAFT_BADGE } from "@/practice/cards.mjs";
import type { FacePairData } from "@/practice/pairs.mjs";
import { FacePortrait } from "./cup-scene";

/** The one mark for a card no signer has reviewed. The open ring reads without color. */
export function DraftMark({ id, className = "" }: { id?: string; className?: string }) {
  return (
    <span id={id} className={`draft-mark ${className}`}>
      {DRAFT_BADGE}
    </span>
  );
}

function sentenceCase(text: string) {
  return text[0].toUpperCase() + text.slice(1);
}

/**
 * The same idea with two faces, side by side. `mark` puts one short label under
 * the face it is about. It names a face, never a grade.
 */
export function FacePair({
  pair,
  mark = null,
  markText = "",
}: {
  pair: FacePairData;
  mark?: FaceSaid | null;
  markText?: string;
}) {
  return (
    <div className={markText ? "face-pair face-pair-live" : "face-pair"}>
      <div className="face-pair-sides">
        {pair.sides.map((side) => {
          const marked = mark === side.face;
          return (
            <div key={side.face} className={marked ? "face-side face-side-marked" : "face-side"}>
              <FacePortrait face={side.face} />
              <p className="face-side-name">{sentenceCase(FACE_NAME[side.face])}</p>
              {side.line ? <p className="face-side-line">{side.line}</p> : null}
              <p className="face-side-meaning">{side.meaning}</p>
              {markText ? <p className="face-side-mark">{marked ? markText : ""}</p> : null}
            </div>
          );
        })}
      </div>
      {pair.change ? <p className="face-pair-change">{pair.change}</p> : null}
    </div>
  );
}
