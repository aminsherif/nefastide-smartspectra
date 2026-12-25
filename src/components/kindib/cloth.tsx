import { memo, useMemo, useRef, useState } from "react";
import { clothSaveLine } from "@/cups/cloth-save.mjs";
import { FACE_NAME, storyRecord, type FaceSaid, type Story } from "@/cups/story.mjs";
import {
  CLOTH_ROWS,
  PANEL_COLUMNS,
  TONE_COLORS,
  clothCells,
  describeCloth,
  markPath,
  type Panel,
  type Tone,
} from "@/cups/weave.mjs";
import { saveCloth } from "./cloth-image";
import { buttonClass } from "./screen";

/** Three dashes of different width on one line make a row of stepped diamonds, as on a *tibeb* border. */
const STEPS = [
  [1, 0.16],
  [0.62, 0.44],
  [0.26, 0.74],
];

/** The woven trim of the whole scene: table, cloth, shawl, cups, and pot. One color at a time. */
export function Tibeb({ d, size, period = 15, color }: { d: string; size: number; period?: number; color: string }) {
  return (
    <g aria-hidden="true" fill="none" stroke={color} strokeLinecap="butt">
      {STEPS.map(([width, long]) => (
        <path
          key={width}
          d={d}
          strokeWidth={size * width}
          strokeDasharray={`${period * long} ${period * (1 - long)}`}
          strokeDashoffset={(period * long) / 2 - period / 2}
        />
      ))}
    </g>
  );
}

/** The same trim around a circle, with a whole number of diamonds. */
export function TibebRing({ r, count, size, color }: { r: number; count: number; size: number; color: string }) {
  return (
    <g fill="none" stroke={color}>
      {STEPS.map(([width, long]) => (
        <circle key={width} r={r} pathLength={count} strokeWidth={size * width} strokeDasharray={`${long} ${1 - long}`} strokeDashoffset={long / 2} />
      ))}
    </g>
  );
}

/** One panel as one path per color, so a frame of weaving stays cheap to draw. */
export const ClothPanel = memo(function ClothPanel({ panel, at }: { panel: Panel; at: number }) {
  const paths = useMemo(() => {
    const byTone = new Map<Tone, string>();
    for (const cell of clothCells(panel, at * PANEL_COLUMNS)) {
      byTone.set(cell.tone, `${byTone.get(cell.tone) ?? ""}${markPath(cell.tone, cell.x, cell.y)}`);
    }
    return [...byTone];
  }, [panel, at]);
  return (
    <>
      {paths.map(([tone, d]) => (
        <path key={tone} d={d} fill={`var(${TONE_COLORS[tone]})`} />
      ))}
    </>
  );
});

/** One stitch on a scrap of cloth, so it shows on a dark theme too. */
function Stitch({ face }: { face: FaceSaid }) {
  return (
    <svg className="cloth-stitch" viewBox="-0.4 -0.4 1.72 1.72" aria-hidden="true">
      <path d={markPath(face, 0, 0)} fill={`var(${TONE_COLORS[face]})`} />
    </svg>
  );
}

/** A small cup, full or empty, in the ink of the page. */
function CupMark({ served }: { served: boolean }) {
  return (
    <svg className="cup-mark" viewBox="0 0 28 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 5 Q5 17 10 20 H18 Q23 17 24 5 Z" />
      {served ? <path d="M6 10 Q7.5 16 11 18 H17 Q20.5 16 22 10 Z" fill="currentColor" /> : null}
      <path d="M3 23 H25" />
    </svg>
  );
}

/**
 * The end of the ceremony: the cloth, and under each third of it the cup that
 * wove it, with the faces the guest saw and the answer they gave.
 */
export function CeremonyRecord({ story, panels, picked }: { story: Story; panels: Panel[]; picked: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const record = storyRecord(story);
  const noFrown = record.some((cup) => cup.leftOut);
  const woven = panels.some((panel) => panel.length > 0);
  const [saveLine, setSaveLine] = useState("");
  /** Only the latest save speaks, so one that never ends cannot block the button. */
  const saveRef = useRef(0);

  async function save() {
    if (!ref.current) return;
    const at = (saveRef.current += 1);
    // Emptied first, so the same result is heard again after a second save.
    setSaveLine("");
    const result = await saveCloth(panels, ref.current, picked, noFrown);
    if (at === saveRef.current) setSaveLine(clothSaveLine(result));
  }

  return (
    <section className="cup-colors mt-3" ref={ref}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div>
          <h2 className="cup-quote">{!woven ? "No cloth was woven this time." : picked ? "Your three faces wove this cloth." : "Your face wove this cloth."}</h2>
          <p className="mt-1 text-sm text-muted">
            {picked
              ? "The movement here is made up. In the desktop app it is your own."
              : "Every stitch is a moment of your brows or head. It is not a picture of you."}
          </p>
        </div>
        {woven ? (
          <button type="button" className={buttonClass("secondary")} onClick={() => void save()}>
            Save the cloth
          </button>
        ) : null}
      </div>
      {/* It is here before it fills, and keeps its line, so the cloth does not move. */}
      {woven ? (
        <p role="status" className="mt-1 min-h-5 text-sm text-ink">
          {saveLine}
        </p>
      ) : null}
      <p className="sr-only">{describeCloth(panels, noFrown)}</p>
      <ol className="ceremony">
        {record.map((cup, at) => (
          <li key={cup.id}>
            <svg className="ceremony-cloth" viewBox={`${at * PANEL_COLUMNS} -1 ${PANEL_COLUMNS} ${CLOTH_ROWS + 2}`} aria-hidden="true">
              <ClothPanel panel={panels[at]} at={at} />
            </svg>
            <div className="ceremony-cup">
              <h3>
                <CupMark served={cup.served} />
                {cup.name}
                <span>{cup.served ? "coffee poured" : cup.leftOut ? "frown not read" : "cup stayed empty"}</span>
              </h3>
              {cup.answer ? <p className="ceremony-answer">“{cup.answer}”</p> : null}
              <p className="sr-only">{cup.saw}</p>
              <p className="ceremony-faces" aria-hidden="true">
                {cup.leftOut ? "Left out" : cup.faces.length === 0 ? "Skipped" : null}
                {(cup.leftOut ? [] : cup.faces).map((face, step) => (
                  <span key={step}>
                    {step > 0 ? "then" : null}
                    {face ? <Stitch face={face} /> : null}
                    {face === cup.wants ? <strong>{FACE_NAME[face]}</strong> : face ? FACE_NAME[face] : "face not seen"}
                  </span>
                ))}
              </p>
              <p className="ceremony-line">
                {cup.line}
                {cup.tries > 0 ? ` · ${cup.tries} ${cup.tries === 1 ? "try" : "tries"}` : null}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
