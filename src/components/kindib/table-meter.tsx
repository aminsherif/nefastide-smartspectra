import { FACE_NAME, type Cup, type FaceSaid } from "@/cups/story.mjs";
import { NOD_DOWN, NOD_SPAN } from "@/face-engine/nod.mjs";
import { meterMarks } from "@/mirror/sentence.mjs";
import { FaceIcon } from "./cup-scene";

/** A nod for yes has its own mark here. */
const MARKS = { ...meterMarks(), nod: NOD_DOWN / NOD_SPAN };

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
 * head, whichever this cup reads. With the camera it draws the face engine's own
 * readings and rests empty with no face. Without it, `simulated` says so.
 */
export function TableMeter({
  cup,
  meters,
  seen,
  simulated = false,
}: {
  cup: Cup;
  meters: Record<Exclude<FaceSaid, "neutral">, number>;
  seen: boolean;
  simulated?: boolean;
}) {
  // A raise grows along the whole rail. The head has a no on the left and a yes on the right.
  const brows = cup.reads === "brows";
  const right: Side = brows ? { face: "up", value: meters.up, mark: MARKS.up } : { face: "nod", value: meters.nod, mark: MARKS.nod };
  return (
    <section className={`cup-colors table-edge${seen ? "" : " table-edge-rest"}${simulated ? " table-edge-short" : ""}`} aria-label={simulated ? "What your guest sees, simulated" : "What your guest sees"}>
      <span className="table-name" aria-hidden="true">
        <FaceIcon face={brows ? "neutral" : "shake"} />
        <span>{FACE_NAME[brows ? "neutral" : "shake"]}</span>
      </span>
      <div className={brows ? "table-rail table-rail-one" : "table-rail"}>
        {brows ? null : <Half side={{ face: "shake", value: meters.shake, mark: MARKS.shake }} at="left" seen={seen} />}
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
