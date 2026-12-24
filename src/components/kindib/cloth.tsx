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
              ? "Here the movement is made up. In the desktop app, your own brows and head do the weaving."
              : "Every stitch is a moment of your brows or head while you signed. It is movement only, not a picture of you."}
          </p>
        </div>
        <button type="button" className={buttonClass("secondary")} onClick={() => ref.current && saveCloth(panels, ref.current, picked)}>
          Save the cloth
        </button>
      </div>
      <svg
        className="finished-cloth"
        viewBox={`-3 -3 ${PANEL_COLUMNS * 3 + 6} ${CLOTH_ROWS + 6}`}
        role="img"
        aria-label={describeCloth(panels)}
      >
        {panels.map((panel, at) => (
          <ClothPanel key={at} panel={panel} at={at} />
        ))}
      </svg>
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
