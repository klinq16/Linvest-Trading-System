import { date, number } from "@/lib/format";
import type { Report } from "./types";
import { normalizeIndices } from "@/features/market/comparison-data";
export default function ComparisonChart({
  rows,
  ticker,
  days = 0,
}: {
  rows: Report["comparison"];
  ticker: string;
  days?: number;
}) {
  const points = normalizeIndices(
    {
      stock: rows.map((r) => ({ time: r.time, close: r.stock })),
      benchmark: rows.map((r) => ({ time: r.time, close: r.benchmark })),
    },
    days || 99999,
  );
  rows = points.map((p) => ({
    time: p.time,
    stock: Number(p.stock),
    benchmark: Number(p.benchmark),
  }));
  if (rows.length < 2)
    return <p>Chưa đủ ngày giá chung để so sánh VN-Index.</p>;
  const values = rows.flatMap((r) => [r.stock, r.benchmark]);
  const min = Math.min(...values) * 0.97,
    max = Math.max(...values) * 1.03;
  const x = (i: number) => 45 + (i / (rows.length - 1)) * 610;
  const y = (v: number) => 180 - ((v - min) / (max - min || 1)) * 150;
  const path = (key: "stock" | "benchmark") =>
    rows
      .map(
        (r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(r[key]).toFixed(1)}`,
      )
      .join(" ");
  return (
    <figure className="report-chart">
      <svg
        viewBox="0 0 700 225"
        role="img"
        aria-label={`${ticker} và VN-Index quy đổi gốc 100; ${date(rows[0].time)} đến ${date(rows.at(-1)!.time)}`}
      >
        {[min, (max + min) / 2, max].map((v) => (
          <g key={v}>
            <line x1="45" y1={y(v)} x2="655" y2={y(v)} stroke="#e4e8e2" />
            <text x="38" y={y(v) + 4} textAnchor="end">
              {number(v, 0)}
            </text>
          </g>
        ))}
        <path
          d={path("stock")}
          fill="none"
          stroke="#19604a"
          strokeWidth="2.5"
        />
        <path
          d={path("benchmark")}
          fill="none"
          stroke="#b07b27"
          strokeWidth="2"
          strokeDasharray="5 3"
        />
        <text x="45" y="205">
          {date(rows[0].time)}
        </text>
        <text x="655" y="205" textAnchor="end">
          {date(rows.at(-1)!.time)}
        </text>
      </svg>
      <figcaption>
        <span className="chart-key stock" />
        {ticker}: {number(rows.at(-1)!.stock, 1)} (
        {number(rows.at(-1)!.stock - 100, 1)}%){" "}
        <span className="chart-key benchmark" />
        VN-Index: {number(rows.at(-1)!.benchmark, 1)} (
        {number(rows.at(-1)!.benchmark - 100, 1)}%) · Gốc 100 tại ngày chung đầu
        tiên
      </figcaption>
    </figure>
  );
}
