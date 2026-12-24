import { memo, useMemo, useRef } from "react";
import { FACE_NAME, type FaceSaid } from "@/cups/story.mjs";
import {
  CLOTH_ROWS,
  PANEL_COLUMNS,
  TONE_COLORS,
  clothCells,
  clothSummary,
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

/** The dark border at each end. A phone stacks the three panels and leaves it out. */
function ClothEnd() {
  return (
    <svg className="cloth-end" viewBox={`0 -2.5 8 ${CLOTH_ROWS + 5}`} aria-hidden="true">
      <Tibeb d={`M4 -2.5 V${CLOTH_ROWS + 2.5}`} size={3} period={2.75} color="var(--s-hair)" />
    </svg>
  );
}

/** The finished cloth, shown at the end with a way to keep it. */
export function FinishedCloth({ panels, picked = false }: { panels: Panel[]; picked?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  if (panels.every((panel) => panel.length === 0)) return null;
  return (
    <section className="cup-colors mt-3" ref={ref}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2 className="cup-quote">{picked ? "Your three faces wove this cloth." : "Your face wove this cloth."}</h2>
          <p className="mt-1 text-sm text-muted">
            {picked
              ? "The movement here is made up. In the desktop app it is your own."
              : "Every stitch is a moment of your brows or head. It is not a picture of you."}
          </p>
        </div>
        <button type="button" className={buttonClass("secondary")} onClick={() => ref.current && void saveCloth(panels, ref.current, picked)}>
          Save the cloth
        </button>
      </div>
      <div className="finished-cloth" role="img" aria-label={describeCloth(panels)}>
        <ClothEnd />
        {panels.map((panel, at) => (
          <svg key={at} viewBox={`${at * PANEL_COLUMNS} 0 ${PANEL_COLUMNS} ${CLOTH_ROWS}`} aria-hidden="true">
            <ClothPanel panel={panel} at={at} />
          </svg>
        ))}
        <ClothEnd />
      </div>
      {/* The picture's label already says this, with more detail. */}
      <p className="cloth-caption" aria-hidden="true">
        {clothSummary(panels).map((cup) => (
          <span key={cup.name}>
            <strong>{cup.name}</strong>
            {cup.woven
              ? cup.faces.map((face) => (
                  <span key={face}>
                    <Stitch face={face} />
                    {FACE_NAME[face]}
                  </span>
                ))
              : "not woven"}
          </span>
        ))}
      </p>
    </section>
  );
}
