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
import { ChartTooltip } from "@/components/ui/chart-parts";
import { CHART, axisProps } from "@/lib/chart-theme";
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
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="year" {...axisProps} dy={8} />
          <YAxis
            {...axisProps}
            width={62}
            tickFormatter={(v) => `${number(Number(v))} tỷ`}
          />
          <Tooltip
            cursor={{ fill: "#f3f6fa" }}
            content={<ChartTooltip digits={1} unit=" tỷ" labelFormat={(l) => `Năm ${l}`} />}
          />
          <Bar
            dataKey="Doanh thu"
            fill={CHART.stock}
            radius={[4, 4, 0, 0]}
            maxBarSize={30}
          />
          <Bar
            dataKey="Lợi nhuận"
            fill={CHART.secondary}
            radius={[4, 4, 0, 0]}
            maxBarSize={30}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
