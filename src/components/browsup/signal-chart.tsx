import type { shapeSignalChart } from "@/practice/signal-chart.mjs";

type Chart = ReturnType<typeof shapeSignalChart>;

export function SignalChart({ chart }: { chart: Chart }) {
  const width = 280;
  const height = 72;
  const line = chart.points
    .map((point, index) => {
      const x = chart.signMs > 0 ? (point.tMs / chart.signMs) * width : 0;
      const y = height - point.value * height;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  const thresholdY = height - chart.threshold * height;
  const markX = (value: number | null) =>
    value == null || chart.signMs <= 0 ? null : Math.max(0, Math.min(width, (value / chart.signMs) * width));
  const start = markX(chart.marks.startMs);
  const drop = markX(chart.marks.dropMs);
  const end = markX(chart.marks.endMs);
  return (
    <div className="mt-3">
      <p className="text-sm text-[#f4efe6]">{chart.text}</p>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-2 h-20 w-full max-w-md" role="img" aria-hidden="true">
        <rect width={width} height={height} fill="#1c1814" />
        <line x1="0" y1={thresholdY} x2={width} y2={thresholdY} stroke="#e7c27a" strokeWidth="1" />
        {line ? <path d={line} fill="none" stroke="#f4efe6" strokeWidth="2" /> : null}
        {start == null ? null : <line x1={start} y1="0" x2={start} y2={height} stroke="#d9d3c7" strokeWidth="1" />}
        {drop == null ? null : <line x1={drop} y1="0" x2={drop} y2={height} stroke="#e7c27a" strokeWidth="1.5" />}
        {end == null ? null : <line x1={end} y1="0" x2={end} y2={height} stroke="#f4efe6" strokeWidth="1.5" />}
      </svg>
      <p className="mt-1 text-sm text-[#c9c3b6]">
        The pale line is your threshold. The white line is the {chart.label.toLowerCase()} meter. Marks are start,
        drop, and end.
      </p>
    </div>
  );
}
