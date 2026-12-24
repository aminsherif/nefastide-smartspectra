import { FACE_NAME, type FaceSaid } from "@/cups/story.mjs";
import { FaceIcon } from "./cup-scene";

type Side = { face: FaceSaid; value: number; mark: number };

const part = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0);

/** One half of the rail. It grows out from the middle, hollow until it passes the mark. */
function Half({ side, at, seen }: { side: Side; at: "left" | "right"; seen: boolean }) {
  const level = seen ? part(side.value) : 0;
  const mark = part(side.mark);
  const over = seen && level >= mark;
  return (
    <div
      role="meter"
      className={`table-half table-half-${at}`}
      aria-label={FACE_NAME[side.face]}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(level * 100)}
      aria-valuetext={!seen ? "no face seen" : over ? "above your mark" : "below your mark"}
    >
      <span className={over ? "table-fill table-fill-over" : "table-fill"} style={{ width: `${level * 100}%` }} />
      <span className="table-mark" style={{ [at === "left" ? "right" : "left"]: `${mark * 100}%` }} />
    </div>
  );
}

/**
 * The front edge of the coffee table, as a rail that follows the brows or the
 * head. It draws the face engine's own readings and rests empty with no face.
 */
export function TableMeter({ left, right, seen }: { left: Side; right: Side; seen: boolean }) {
  return (
    <section className={seen ? "cup-colors table-edge" : "cup-colors table-edge table-edge-rest"} aria-label="What your guest sees">
      <span className="table-name" aria-hidden="true">
        <FaceIcon face={left.face} />
        {FACE_NAME[left.face]}
      </span>
      <div className="table-rail">
        <Half side={left} at="left" seen={seen} />
        <Half side={right} at="right" seen={seen} />
        {seen ? null : <span className="table-rest">no face seen</span>}
      </div>
      <span className="table-name table-name-right" aria-hidden="true">
        {FACE_NAME[right.face]}
        <FaceIcon face={right.face} />
      </span>
    </section>
  );
}
