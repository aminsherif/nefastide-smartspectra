import { memo, useMemo, useRef } from "react";
import { CLOTH_ROWS, PANEL_COLUMNS, clothCells, type Panel, type Tone } from "@/cups/weave.mjs";
import { CLOTH_TONES, saveCloth } from "./cloth-image";
import { buttonClass } from "./screen";

/** One panel as one path per color, so a frame of weaving stays cheap to draw. */
export const ClothPanel = memo(function ClothPanel({ panel, at }: { panel: Panel; at: number }) {
  const paths = useMemo(() => {
    const byTone = new Map<Tone, string>();
    for (const cell of clothCells(panel, at * PANEL_COLUMNS)) {
      byTone.set(cell.tone, `${byTone.get(cell.tone) ?? ""}M${cell.x} ${cell.y}h.92v.92h-.92z`);
    }
    return [...byTone];
  }, [panel, at]);
  return (
    <>
      {paths.map(([tone, d]) => (
        <path key={tone} d={d} fill={`var(${CLOTH_TONES[tone]})`} />
      ))}
    </>
  );
});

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
        <button type="button" className={buttonClass("secondary")} onClick={() => ref.current && saveCloth(panels, ref.current)}>
          Save the cloth
        </button>
      </div>
      <svg
        className="finished-cloth"
        viewBox={`-3 -3 ${PANEL_COLUMNS * 3 + 6} ${CLOTH_ROWS + 6}`}
        role="img"
        aria-label="A woven border in three parts, one for each cup."
      >
        {panels.map((panel, at) => (
          <ClothPanel key={at} panel={panel} at={at} />
        ))}
      </svg>
    </section>
  );
}
