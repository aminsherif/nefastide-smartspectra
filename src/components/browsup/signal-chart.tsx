import type { shapeSignalChart } from "@/practice/signal-chart.mjs";

type Chart = ReturnType<typeof shapeSignalChart>;

function markX(signMs: number, width: number, left: number, plotW: number, value: number | null) {
  if (value == null || !(signMs > 0)) return null;
  return left + Math.max(0, Math.min(1, value / signMs)) * plotW;
}

export function SignalChart({ chart, compact = false }: { chart: Chart; compact?: boolean }) {
  const width = 640;
  const height = 220;
  const left = 28;
  const right = 16;
  const top = 22;
  const bottom = 28;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const xOf = (tMs: number) => left + (chart.signMs > 0 ? (tMs / chart.signMs) * plotW : 0);
  const yOf = (value: number) => top + (1 - value) * plotH;
  const line = chart.points
    .map((point, index) => `${index === 0 ? "M" : "L"}${xOf(point.tMs).toFixed(1)} ${yOf(point.value).toFixed(1)}`)
    .join(" ");
  const thresholdY = yOf(chart.threshold);
  const startAt = chart.alreadyOn && chart.marks.startMs == null ? 0 : chart.marks.startMs;
  const start = markX(chart.signMs, width, left, plotW, startAt);
  const drop = markX(chart.signMs, width, left, plotW, chart.marks.dropMs);
  const end = markX(chart.signMs, width, left, plotW, chart.marks.endMs);
  const seconds = Math.max(1, Math.round(chart.signMs / 1000));
  const threshLabelY = thresholdY < top + 16 ? thresholdY + 14 : thresholdY - 6;
  return (
    <div className="w-full">
      <p className={compact ? "text-xs leading-tight text-ink" : "text-sm text-ink"}>{chart.text}</p>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={compact ? "mt-1 h-32 w-full sm:h-36" : "mt-2 h-40 w-full sm:h-44"}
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
          your threshold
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
            <text x={start} y={top - 4} textAnchor="middle" fill="var(--canvas-ink)" fontSize="13">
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
            <text x={drop} y={top + plotH - 6} textAnchor="middle" fill="var(--canvas-accent)" fontSize="13">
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
