"use client";
import { date, number } from "@/lib/format";

type Item = { name?: string; value?: number | string; color?: string; dataKey?: string | number };

// Shared tooltip: date on top, one row per series (vi-VN numbers), and an
// optional gap row against a reference series (e.g. VN-Index, or buy-and-hold),
// in percentage points for series rebased to 100.
export function ChartTooltip({
  active,
  payload,
  label,
  digits = 2,
  unit = "",
  against,
  againstLabel,
  labelFormat = (l) => date(String(l)),
}: {
  active?: boolean;
  payload?: Item[];
  label?: string | number;
  digits?: number;
  unit?: string;
  against?: string;
  againstLabel?: string;
  labelFormat?: (label: string | number | undefined) => string;
}) {
  if (!active || !payload?.length) return null;
  const ref = against ? payload.find((p) => p.dataKey === against) : undefined;
  const others = ref ? payload.filter((p) => p.dataKey !== against) : [];
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-date">{labelFormat(label)}</div>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="chart-tooltip-row">
          <span className="chart-tooltip-key" style={{ background: p.color }} aria-hidden="true" />
          <span>{p.name}</span>
          <b>
            {number(Number(p.value), digits)}
            {unit}
          </b>
        </div>
      ))}
      {ref &&
        others.map((p) => {
          const gap = Number(p.value) - Number(ref.value);
          if (!Number.isFinite(gap)) return null;
          return (
            <div key={`gap-${String(p.dataKey)}`} className="chart-tooltip-gap">
              {p.name} so với {againstLabel ?? ref.name}:{" "}
              <b className={gap >= 0 ? "positive" : "negative"}>
                {gap >= 0 ? "▲ +" : "▼ "}
                {number(gap, 1)} điểm %
              </b>
            </div>
          );
        })}
    </div>
  );
}

// Recharts <Line label={endLabel(...)}>: name and last value at the line end,
// so readers do not need to match colours against a legend.
export function endLabel(name: string, color: string, length: number, digits = 1, dy = 0) {
  function EndLabel(props: { x?: number | string; y?: number | string; index?: number; value?: unknown }) {
    const { index } = props;
    const x = Number(props.x);
    const y = Number(props.y);
    const value = Number(props.value);
    if (index !== length - 1 || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(value))
      return null;
    return (
      <text x={x + 6} y={y} dy={4 + dy} fill={color} fontSize={11.5} fontWeight={700}>
        {name} {number(value, digits)}
      </text>
    );
  }
  return EndLabel;
}
