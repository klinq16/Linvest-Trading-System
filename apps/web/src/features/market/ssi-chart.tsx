"use client";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApi } from "@/lib/api/client";
import {
  Badge,
  Panel,
  SectionTitle,
  State,
  Empty,
} from "@/components/ui/common";
import { number, date } from "@/lib/format";

export type SSIIndex = {
  symbol: string;
  price: number;
  change: number | null;
  change_percent: number | null;
  as_of: string;
  value: number | null;
  advances: number | null;
  declines: number | null;
  unchanged: number | null;
  source: string;
  fetched_at: string;
  stale: boolean;
};
type PriceHistory = {
  symbol: string;
  bars: {
    time: string;
    close: number;
    volume: number | null;
    change_percent: number | null;
  }[];
  basis: string;
  source: string;
  as_of: string | null;
  stale: boolean;
  note?: string;
};
export function useSSIIndex() {
  return useApi<SSIIndex>("/api/v1/market/ssi", 30000);
}

export default function SSIChart({ symbol = "VNINDEX" }: { symbol?: string }) {
  const path =
    symbol === "VNINDEX"
      ? "/api/v1/indices/VNINDEX/prices"
      : "/api/v1/stocks/" + encodeURIComponent(symbol) + "/prices";
  const history = useApi<PriceHistory>(path + "?days=120", 60000);
  const index = useApi<SSIIndex>(
    symbol === "VNINDEX" ? "/api/v1/market/ssi" : null,
    30000,
  );
  const latest = history.data?.bars.at(-1);
  return (
    <Panel>
      <SectionTitle
        title={
          symbol === "VNINDEX"
            ? "VN-Index · tổng quan thị trường"
            : `${symbol} · diễn biến giá SSI`
        }
        sub="Lịch sử ngày · SSI FastConnect REST"
        action={
          <Badge tone={history.data?.stale ? "amber" : "blue"}>
            {history.data?.stale ? "Dữ liệu cache cũ" : "REST định kỳ"}
          </Badge>
        }
      />
      <State loading={history.loading} error={history.error} />
      {history.data && (
        <>
          <div className="ssi-price">
            <strong>{number(index.data?.price ?? latest?.close, 2)}</strong>
            <span
              className={
                (index.data?.change_percent ?? latest?.change_percent ?? 0) >= 0
                  ? "positive"
                  : "negative"
              }
            >
              {number(index.data?.change_percent ?? latest?.change_percent, 2)}%
            </span>
            <span className="muted">Phiên {date(history.data.as_of)}</span>
          </div>
          {history.data.bars.length ? (
            <>
              <div
                className="chart-frame"
                role="img"
                aria-label={`Biểu đồ giá ngày ${symbol}. Xem bảng số liệu tương đương bên dưới.`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={history.data.bars}
                    margin={{ top: 15, left: 0, right: 10, bottom: 0 }}
                  >
                    <CartesianGrid vertical={false} stroke="#e7edf4" />
                    <XAxis
                      dataKey="time"
                      axisLine={false}
                      tickLine={false}
                      minTickGap={35}
                      tickFormatter={(v) => date(String(v)).slice(0, 5)}
                      tick={{ fontSize: 12, fill: "#65768c" }}
                    />
                    <YAxis
                      domain={["auto", "auto"]}
                      axisLine={false}
                      tickLine={false}
                      width={65}
                      tickFormatter={(v) => number(Number(v))}
                      tick={{ fontSize: 12, fill: "#65768c" }}
                    />
                    <Tooltip
                      labelFormatter={(v) => date(String(v))}
                      formatter={(v) => number(Number(v), 2)}
                    />
                    <Area
                      type="monotone"
                      dataKey="close"
                      name={symbol === "VNINDEX" ? "Điểm" : "VND"}
                      stroke="#315be8"
                      fill="#edf2ff"
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <details className="chart-data">
                <summary>Xem số liệu giá ngày</summary>
                <div className="table-scroll financial-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Phiên</th>
                        <th className="numeric">Đóng cửa</th>
                        <th className="numeric">Khối lượng khớp</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.data.bars
                        .slice()
                        .reverse()
                        .map((b) => (
                          <tr key={b.time}>
                            <td>{date(b.time)}</td>
                            <td className="numeric">{number(b.close, 2)}</td>
                            <td className="numeric">{number(b.volume)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          ) : (
            <Empty title="Chưa có nến ngày">
              SSI chưa trả lịch sử phù hợp cho mã này.
            </Empty>
          )}
          {index.data && (
            <div className="ssi-breadth">
              <span>
                Tăng <b className="positive">{number(index.data.advances)}</b>
              </span>
              <span>
                Giảm <b className="negative">{number(index.data.declines)}</b>
              </span>
              <span>
                Đứng giá <b>{number(index.data.unchanged)}</b>
              </span>
              <span>
                GTGD <b>{number((index.data.value || 0) / 1e9)} tỷ</b>
              </span>
            </div>
          )}
          <p className="footnote">
            {history.data.source}. {history.data.basis} Không phải WebSocket
            từng tick.{history.data.note && ` ${history.data.note}`}
          </p>
        </>
      )}
    </Panel>
  );
}
