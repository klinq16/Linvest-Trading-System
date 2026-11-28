"use client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SummaryPoint } from "@/lib/api/types";
import { billion, number } from "@/lib/format";

export default function FinancialChart({ rows }: { rows: SummaryPoint[] }) {
  const data = rows.map((r) => ({
    year: `${r.year}`,
    "Doanh thu": r.revenue == null ? null : r.revenue / 1e9,
    "Lợi nhuận": r.profit == null ? null : r.profit / 1e9,
  }));
  return (
    <div
      className="chart-frame"
      role="img"
      aria-label="Biểu đồ doanh thu và lợi nhuận theo năm. Số liệu tương đương ở bảng bên dưới."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 12, right: 0, left: 0, bottom: 0 }}
          barGap={5}
        >
          <CartesianGrid vertical={false} stroke="#e9eef5" />
          <XAxis
            dataKey="year"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#738195", fontSize: 12 }}
            dy={8}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#738195", fontSize: 11 }}
            width={62}
            tickFormatter={(v) => number(Number(v))}
          />
          <Tooltip
            formatter={(value) => number(Number(value), 1) + " tỷ"}
            contentStyle={{
              border: "1px solid #e5ebf3",
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          <Bar
            dataKey="Doanh thu"
            fill="#315be8"
            radius={[4, 4, 0, 0]}
            maxBarSize={30}
          />
          <Bar
            dataKey="Lợi nhuận"
            fill="#b6c6fa"
            radius={[4, 4, 0, 0]}
            maxBarSize={30}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
