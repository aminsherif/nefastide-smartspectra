import { FACE_NAME, type Cup, type FaceSaid } from "@/cups/story.mjs";
import { meterMarks } from "@/mirror/sentence.mjs";
import { FaceIcon } from "./cup-scene";

const MARKS = meterMarks();

/** Without a mark this side is not read. */
type Side = { face: FaceSaid; value: number; mark: number | null };

const part = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0);

/** One half of the rail. It grows out from the middle, hollow until it passes the mark. */
function Half({ side, at, seen }: { side: Side; at: "left" | "right"; seen: boolean }) {
  const level = seen ? part(side.value) : 0;
  const mark = side.mark == null ? null : part(side.mark);
  const over = seen && mark != null && level >= mark;
  return (
    <div
      role="meter"
      className={`table-half table-half-${at}`}
      aria-label={FACE_NAME[side.face]}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(level * 100)}
      aria-valuetext={mark == null ? "not read" : !seen ? "no face seen" : over ? "above your mark" : "below your mark"}
    >
      <span className={over ? "table-fill table-fill-over" : "table-fill"} style={{ width: `${level * 100}%` }} />
      {mark == null ? null : <span className="table-mark" style={{ [at === "left" ? "right" : "left"]: `${mark * 100}%` }} />}
    </div>
  );
}

/**
 * The front edge of the coffee table, as a rail that follows the brows or the
 * head, whichever this cup reads. With the camera it draws the face engine's own
 * readings and rests empty with no face. Without it, `simulated` says so.
 */
export function TableMeter({
  cup,
  meters,
  seen,
  simulated = false,
  noFrown = false,
}: {
  cup: Cup;
  meters: Record<Exclude<FaceSaid, "neutral">, number>;
  seen: boolean;
  simulated?: boolean;
  /** The calibration could not read a frown, so that side has no mark. */
  noFrown?: boolean;
}) {
  const [a, b] = cup.reads === "brows" ? (["lowered", "up"] as const) : (["shake", "nod"] as const);
  const left: Side = { face: a, value: meters[a], mark: noFrown && a === "lowered" ? null : MARKS[a] };
  const right: Side = { face: b, value: meters[b], mark: MARKS[b] };
  return (
    <section className={`cup-colors table-edge${seen ? "" : " table-edge-rest"}${simulated ? " table-edge-short" : ""}`} aria-label={simulated ? "What your guest sees, simulated" : "What your guest sees"}>
      <span className="table-name" aria-hidden="true">
        <FaceIcon face={left.face} />
        <span>{left.mark == null ? "frown not read" : FACE_NAME[left.face]}</span>
      </span>
      <div className="table-rail">
        <Half side={left} at="left" seen={seen} />
        <Half side={right} at="right" seen={seen} />
        {seen ? null : <span className="table-rest">no face seen</span>}
      </div>
      <span className="table-name table-name-right" aria-hidden="true">
        <span>{FACE_NAME[right.face]}</span>
        <FaceIcon face={right.face} />
      </span>
    </section>
  );
}
