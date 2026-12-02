"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Change, Panel, Skeleton, State } from "@/components/ui/common";
import { Modal } from "@/components/ui/modal";
import { useApi } from "@/lib/api/client";
import { CHART } from "@/lib/chart-theme";
import { date, number, percent } from "@/lib/format";
import {
  EXCHANGES,
  breadth,
  direction,
  movers,
  sessionStocks,
  type Exchange,
  type HeatStock,
} from "@/lib/market";

type Heatmap = {
  state: string;
  as_of?: string;
  period: string;
  note?: string;
  sectors: { name: string; performance: number | null; weighted_performance: number | null; count: number; children: HeatStock[] }[];
};

export function useHeatmap(period: "1d" | "1m" = "1d") {
  return useApi<Heatmap>(`/api/v1/market/heatmap?period=${period}`);
}

const flatten = (h?: Heatmap | null) => (h?.sectors ?? []).flatMap((s) => s.children ?? []);
const COLORS = { up: CHART.up, flat: "#c99a06", down: CHART.down } as const;
const LABEL = { up: "Tăng giá", flat: "Đứng giá", down: "Giảm giá" } as const;

function Donut({ up, flat, down, total }: { up: number; flat: number; down: number; total: number }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const parts = (["up", "flat", "down"] as const).map((k) => {
    const v = { up, flat, down }[k];
    const len = total ? (v / total) * c : 0;
    const seg = { k, len, offset };
    offset += len;
    return seg;
  });
  return (
    <svg viewBox="0 0 110 110" className="donut" role="img" aria-label={`${up} mã tăng, ${flat} đứng giá, ${down} giảm`}>
      <circle cx="55" cy="55" r={r} fill="none" stroke="#eef1f5" strokeWidth="14" />
      {parts.map((p) => (
        <circle
          key={p.k}
          cx="55"
          cy="55"
          r={r}
          fill="none"
          stroke={COLORS[p.k]}
          strokeWidth="14"
          strokeDasharray={`${p.len} ${c - p.len}`}
          strokeDashoffset={-p.offset}
          transform="rotate(-90 55 55)"
        />
      ))}
      <text x="55" y="54" textAnchor="middle" className="donut-total">
        {number(total)}
      </text>
      <text x="55" y="69" textAnchor="middle" className="donut-sub">
        cổ phiếu
      </text>
    </svg>
  );
}

function StackBar({ up, flat, down, total }: { up: number; flat: number; down: number; total: number }) {
  if (!total) return <div className="stack-bar empty" />;
  return (
    <div className="stack-bar" aria-hidden="true">
      <span style={{ width: `${(up / total) * 100}%`, background: COLORS.up }} />
      <span style={{ width: `${(flat / total) * 100}%`, background: COLORS.flat }} />
      <span style={{ width: `${(down / total) * 100}%`, background: COLORS.down }} />
    </div>
  );
}

export function BreadthCard({ heatmap }: { heatmap: ReturnType<typeof useHeatmap> }) {
  const stocks = flatten(heatmap.data);
  const all = breadth(stocks);
  const [open, setOpen] = useState(false);
  return (
    <Panel className="pulse-card">
      <button type="button" className="pulse-head" onClick={() => setOpen(true)} disabled={!all.total}>
        <h2>Độ rộng thị trường</h2>
        <ArrowUpRight size={16} aria-hidden="true" />
      </button>
      {heatmap.loading && !heatmap.data ? (
        <Skeleton rows={4} label="Đang tải độ rộng thị trường" />
      ) : all.total ? (
        <>
          <div className="breadth-body">
            <Donut {...all} />
            <ul className="breadth-legend">
              {(["up", "flat", "down"] as const).map((k) => (
                <li key={k}>
                  <i style={{ background: COLORS[k] }} aria-hidden="true" />
                  {LABEL[k]}
                  <b>{number(all[k])}</b>
                  <small>{percent(all[k] / all.total)}</small>
                </li>
              ))}
            </ul>
          </div>
          <p className="footnote">
            Các mã có giao dịch phiên {date(heatmap.data?.as_of)} trên ba sàn. Bấm tiêu đề để xem theo sàn và danh sách mã.
          </p>
        </>
      ) : (
        <p className="empty-note">{heatmap.data?.note ?? "Chưa có dữ liệu phiên gần nhất."}</p>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Chi tiết độ rộng thị trường">
        <BreadthDetail stocks={stocks} asOf={heatmap.data?.as_of} />
      </Modal>
    </Panel>
  );
}

function BreadthDetail({ stocks, asOf }: { stocks: HeatStock[]; asOf?: string }) {
  const [ex, setEx] = useState<Exchange | "ALL">("ALL");
  const [group, setGroup] = useState<"up" | "flat" | "down">("up");
  const b = breadth(stocks, ex === "ALL" ? undefined : ex);
  const list = useMemo(
    () =>
      sessionStocks(stocks, ex === "ALL" ? undefined : ex)
        .filter((s) => direction(s.returns!["1d"]!) === group)
        .sort((a, c) =>
          group === "down"
            ? a.returns!["1d"]! - c.returns!["1d"]!
            : (c.market_cap ?? 0) - (a.market_cap ?? 0) || c.returns!["1d"]! - a.returns!["1d"]!,
        )
        .slice(0, 20),
    [stocks, ex, group],
  );
  return (
    <div className="breadth-detail">
      <div className="seg" role="tablist" aria-label="Chọn sàn">
        {[{ id: "ALL" as const, label: "Tất cả" }, ...EXCHANGES].map((e) => (
          <button key={e.id} type="button" role="tab" aria-selected={ex === e.id} onClick={() => setEx(e.id)}>
            {e.label}
          </button>
        ))}
      </div>
      <div className="breadth-boxes">
        {(["up", "flat", "down"] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={`breadth-box ${k}`}
            aria-pressed={group === k}
            onClick={() => setGroup(k)}
          >
            <span>{LABEL[k]}</span>
            <b>{number(b[k])}</b>
            <small>{b.total ? percent(b[k] / b.total) : "—"}</small>
          </button>
        ))}
      </div>
      <StackBar {...b} />
      <h3>Phân bổ theo sàn</h3>
      <ul className="breadth-exchanges">
        {EXCHANGES.map((e) => {
          const x = breadth(stocks, e.id);
          return (
            <li key={e.id}>
              <span>{e.label}</span>
              <StackBar {...x} />
              <small>{number(x.total)} mã</small>
            </li>
          );
        })}
      </ul>
      <h3>
        {LABEL[group]} · {ex === "ALL" ? "ba sàn" : EXCHANGES.find((e) => e.id === ex)?.label}
        <small> (tối đa 20 mã{group === "down" ? ", giảm mạnh nhất trước" : ", vốn hóa lớn trước"})</small>
      </h3>
      {list.length ? (
        <ul className="breadth-list">
          {list.map((s) => (
            <li key={s.ticker}>
              <Link href={`/stock/${s.ticker}`}>{s.ticker}</Link>
              <span className="muted">{s.name}</span>
              <span className="numeric">{number(s.price, 0)}</span>
              <Change value={s.returns!["1d"]} points />
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-note">Không có mã nào trong nhóm này.</p>
      )}
      <p className="footnote">
        Phiên {date(asOf)}. Biến động trong ±0,05% được tính là đứng giá. Nguồn: giá đóng cửa SSI FastConnect.
      </p>
    </div>
  );
}

export function SectorPerformance() {
  const [period, setPeriod] = useState<"1d" | "1m">("1d");
  const h = useHeatmap(period);
  const rows = (h.data?.sectors ?? [])
    .filter((s) => s.weighted_performance != null && s.name !== "Chưa phân loại")
    .sort((a, b) => b.weighted_performance! - a.weighted_performance!);
  const max = Math.max(0.1, ...rows.map((r) => Math.abs(r.weighted_performance!)));
  return (
    <Panel className="pulse-card">
      <div className="pulse-head static">
        <h2>Hiệu suất ngành</h2>
        <div className="seg small" role="group" aria-label="Kỳ">
          {(["1d", "1m"] as const).map((p) => (
            <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)}>
              {p === "1d" ? "1 phiên" : "1 tháng"}
            </button>
          ))}
        </div>
      </div>
      <State error={h.error} />
      {h.loading && !h.data ? (
        <Skeleton rows={6} label="Đang tải hiệu suất ngành" />
      ) : (
        <ul className="sector-bars">
          {rows.map((r) => {
            const v = r.weighted_performance!;
            return (
              <li key={r.name}>
                <span className="sector-name">{r.name}</span>
                <span className="sector-track" aria-hidden="true">
                  <span
                    className={v >= 0 ? "pos" : "neg"}
                    style={{ width: `${(Math.abs(v) / max) * 50}%` }}
                  />
                </span>
                <Change value={v} points />
              </li>
            );
          })}
        </ul>
      )}
      <p className="footnote">Bình quân theo vốn hóa của các mã trong ngành; thanh xanh tăng, đỏ giảm.</p>
    </Panel>
  );
}

export function TopMovers({ heatmap }: { heatmap: ReturnType<typeof useHeatmap> }) {
  const m = movers(flatten(heatmap.data));
  const cols = [
    { title: "Top tăng giá", tone: "up", rows: m.gainers, value: (s: HeatStock) => <Change value={s.returns?.["1d"]} points /> },
    { title: "Top giảm giá", tone: "down", rows: m.losers, value: (s: HeatStock) => <Change value={s.returns?.["1d"]} points /> },
    {
      title: "Thanh khoản cao",
      tone: "liquid",
      rows: m.liquid,
      value: (s: HeatStock) => <b className="liquid-value">{number((s.value_20d ?? 0) / 1e9)} tỷ</b>,
    },
  ];
  return (
    <Panel className="movers">
      <div className="pulse-head static">
        <h2>Cổ phiếu nổi bật</h2>
        <Link className="text-link" href="/thi-truong">
          Xem tất cả →
        </Link>
      </div>
      {heatmap.loading && !heatmap.data ? (
        <Skeleton rows={5} label="Đang tải cổ phiếu nổi bật" />
      ) : (
        <div className="movers-grid">
          {cols.map((c) => (
            <section key={c.title} className={`movers-col ${c.tone}`} aria-label={c.title}>
              <h3>{c.title}</h3>
              {c.rows.length ? (
                <ol>
                  {c.rows.map((s, i) => (
                    <li key={s.ticker}>
                      <span className="rank">{i + 1}</span>
                      <Link href={`/stock/${s.ticker}`} className="ticker-link">
                        {s.ticker}
                      </Link>
                      <span className="numeric muted">{number(s.price, 0)}</span>
                      {c.value(s)}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="empty-note">
                  {c.tone === "liquid"
                    ? "Chưa có số liệu giá trị giao dịch; sẽ có sau lần đồng bộ thị trường kế tiếp."
                    : "Không có mã phù hợp trong phiên này."}
                </p>
              )}
            </section>
          ))}
        </div>
      )}
      <p className="footnote">
        Phiên {date(heatmap.data?.as_of)}. Tăng/giảm: mã có vốn hóa từ 1.000 tỷ đồng và giao dịch bình quân từ 1 tỷ đồng/phiên, để loại mã ít giao dịch.
        Thanh khoản: giá trị giao dịch bình quân 20 phiên. Không phải gợi ý mua bán.
      </p>
    </Panel>
  );
}
