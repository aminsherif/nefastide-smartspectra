import { useEffect, useRef, useState } from "react";
import type { shapeSignalChart } from "@/practice/signal-chart.mjs";

type Chart = ReturnType<typeof shapeSignalChart>;

function markX(signMs: number, left: number, plotW: number, value: number | null) {
  if (value == null || !(signMs > 0)) return null;
  return left + Math.max(0, Math.min(1, value / signMs)) * plotW;
}

function labelAnchor(x: number, left: number, right: number) {
  if (x < left + 56) return "start" as const;
  if (x > right - 56) return "end" as const;
  return "middle" as const;
}

/** `quiet` keeps the sentence for screen readers, where the page already says it in words. */
export function SignalChart({ chart, compact = false, quiet = false }: { chart: Chart; compact?: boolean; quiet?: boolean }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [box, setBox] = useState({ w: 640, h: 176 });
  useEffect(() => {
    const node = svgRef.current;
    if (!node) return undefined;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const next = {
        w: Math.max(300, Math.round(rect.width)),
        h: Math.max(80, Math.round(rect.height)),
      };
      setBox((prev) => (prev.w === next.w && prev.h === next.h ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const width = box.w;
  const height = box.h;
  const left = 36;
  const rightPad = 16;
  const top = 36;
  const bottom = 28;
  const plotW = Math.max(40, width - left - rightPad);
  const plotH = Math.max(24, height - top - bottom);
  const xOf = (tMs: number) => left + (chart.signMs > 0 ? (tMs / chart.signMs) * plotW : 0);
  const yOf = (value: number) => top + (1 - value) * plotH;
  const line = chart.points
    .map((point, index) => `${index === 0 ? "M" : "L"}${xOf(point.tMs).toFixed(1)} ${yOf(point.value).toFixed(1)}`)
    .join(" ");
  const thresholdY = yOf(chart.threshold);
  const startAt = chart.alreadyOn && chart.marks.startMs == null ? 0 : chart.marks.startMs;
  const start = markX(chart.signMs, left, plotW, startAt);
  const drop = markX(chart.signMs, left, plotW, chart.marks.dropMs);
  const end = markX(chart.signMs, left, plotW, chart.marks.endMs);
  const seconds = Math.max(1, Math.round(chart.signMs / 1000));
  const threshLabelY = thresholdY < top + 16 ? thresholdY + 14 : thresholdY - 6;
  const startAnchor = start == null ? "middle" : labelAnchor(start, left, left + plotW);
  const startX = start == null ? 0 : startAnchor === "start" ? start + 8 : startAnchor === "end" ? start - 8 : start;
  return (
    <div className="w-full">
      <p className={quiet ? "sr-only" : compact ? "text-xs leading-tight text-ink" : "text-sm text-ink"}>{chart.text}</p>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className={compact ? "mt-1 h-24 w-full" : "mt-2 h-40 w-full sm:h-44"}
        role="img"
        aria-hidden="true"
      >
        <rect width={width} height={height} rx="8" fill="var(--canvas-bg)" />
        <line
          x1={left}
          y1={top + plotH}
          x2={left + plotW}
          y2={top + plotH}
          stroke="var(--line)"
          strokeWidth="1"
        />
        {Array.from({ length: seconds + 1 }, (_, second) => {
          const x = xOf(second * 1000);
          return (
            <g key={second}>
              <line x1={x} y1={top + plotH} x2={x} y2={top + plotH + 5} stroke="var(--line)" />
              <text x={x} y={height - 8} textAnchor="middle" fill="var(--canvas-muted)" fontSize="13">
                {second === seconds ? `${second} s` : second}
              </text>
            </g>
          );
        })}
        <line
          x1={left}
          y1={thresholdY}
          x2={left + plotW}
          y2={thresholdY}
          stroke="var(--canvas-accent)"
          strokeWidth="2"
          strokeDasharray="8 5"
        />
        <text x={left + plotW - 4} y={threshLabelY} textAnchor="end" fill="var(--canvas-accent)" fontSize="13">
          your mark
        </text>
        {line ? <path d={line} fill="none" stroke="var(--canvas-ink)" strokeWidth="2.5" /> : null}
        {start == null ? null : (
          <g>
            <line
              x1={start}
              y1={top}
              x2={start}
              y2={top + plotH}
              stroke="var(--canvas-ink)"
              strokeWidth="1.5"
              strokeDasharray="1 4"
            />
            <circle cx={start} cy={top + 8} r="4" fill="var(--canvas-ink)" />
            <text
              x={startX}
              y={16}
              textAnchor={startAnchor}
              fill="var(--canvas-ink)"
              fontSize="13"
              stroke="var(--canvas-bg)"
              strokeWidth="4"
              paintOrder="stroke"
            >
              start
            </text>
          </g>
        )}
        {drop == null ? null : (
          <g>
            <line
              x1={drop}
              y1={top}
              x2={drop}
              y2={top + plotH}
              stroke="var(--canvas-accent)"
              strokeWidth="1.5"
              strokeDasharray="7 4"
            />
            <polygon
              points={`${drop},${top + 3} ${drop + 5},${top + 8} ${drop},${top + 13} ${drop - 5},${top + 8}`}
              fill="var(--canvas-accent)"
            />
            <text x={drop - left > 56 ? drop - 12 : drop + 10} y={top + plotH - 6} textAnchor={drop - left > 56 ? "end" : "start"} fill="var(--canvas-accent)" fontSize="13">
              drop
            </text>
          </g>
        )}
        {end == null ? null : (
          <g>
            <line x1={end} y1={top} x2={end} y2={top + plotH} stroke="var(--canvas-muted)" strokeWidth="2" />
            <rect x={end - 4} y={top + 4} width="8" height="8" fill="var(--canvas-muted)" />
            <text x={end} y={top - 4} textAnchor="middle" fill="var(--canvas-muted)" fontSize="13">
              end
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
