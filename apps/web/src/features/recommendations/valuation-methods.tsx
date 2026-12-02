"use client";
import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Panel, SectionTitle } from "@/components/ui/common";
import { number, percent } from "@/lib/format";
import {
  KNOB_LABEL,
  defaultsOf,
  gapTone,
  impacts,
  matrix,
  simulate,
  type Knob,
  type Setting,
} from "@/lib/valuation-sim";
import type { Analysis } from "./fundamental";
import "./valuation-methods.css";

const money = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : `${number(v, 0)} đ`);
const signedPct = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? "—" : `${v >= 0 ? "+" : "−"}${percent(Math.abs(v))}`;
const signedMoney = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${number(Math.abs(v), 0)}`;

/** Bear / base / bull per method, with the weight each carries in the target. */
export function MethodsTable({ d }: { d: Analysis }) {
  const methods = d.valuation.methods;
  if (!methods.length) return null;
  return (
    <div className="research-table-wrap">
      <table className="research-table vm-table">
        <thead>
          <tr>
            <th>Phương pháp</th>
            <th className="numeric">Bi quan</th>
            <th className="numeric vm-base-col">Cơ sở</th>
            <th className="numeric">Lạc quan</th>
            <th className="numeric">Trọng số</th>
          </tr>
        </thead>
        <tbody>
          {methods.map((m) => (
            <tr key={m.key} className={m.weight > 0 ? "" : "vm-muted"}>
              <th>
                {m.label}
                {m.note && <small>{m.note}</small>}
                <details>
                  <summary>Đầu vào</summary>
                  <dl>
                    {Object.entries(m.inputs).map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{typeof v === "number" ? number(v, 4) : v}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              </th>
              <td className="numeric" data-label="Bi quan">{money(m.values.bear)}</td>
              <td className="numeric vm-base-col" data-label="Cơ sở">{money(m.values.base)}</td>
              <td className="numeric" data-label="Lạc quan">{money(m.values.bull)}</td>
              <td className="numeric" data-label="Trọng số">
                <span className="vm-weight">
                  {percent(m.weight)}
                  <i aria-hidden="true" style={{ width: `${Math.round(m.weight * 100)}%` }} />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Football field: each method's bear–bull range on one shared price axis,
 *  with the reference price and the weighted fair value as vertical lines. */
export function RangeCompare({ d }: { d: Analysis }) {
  const rows = d.valuation.methods.filter(
    (m) => m.weight > 0 && m.values.bear != null && m.values.bull != null && m.values.base != null,
  );
  const price = d.price;
  const fair = d.valuation.target.base;
  if (rows.length < 2 || price == null) return null;
  const all = rows.flatMap((m) => [m.values.bear!, m.values.bull!]).concat(price, fair ?? price);
  const lo = Math.min(...all) * 0.92;
  const hi = Math.max(...all) * 1.04;
  const at = (v: number) => `${(((v - lo) / (hi - lo)) * 100).toFixed(2)}%`;
  const ticks = [0, 1, 2, 3, 4].map((i) => lo + ((hi - lo) * i) / 4);
  const priceFirst = fair == null || price <= fair;
  return (
    <Panel>
      <SectionTitle
        title="So sánh khoảng định giá"
        sub="Thanh chạy từ kịch bản bi quan đến lạc quan; vạch đậm trên thanh là kịch bản cơ sở"
      />
      <div className="vm-field">
        <div className="vm-rows">
          {rows.map((m) => (
            <div className="vm-row" key={m.key}>
              <span className="vm-name">
                {m.label}
                <small>
                  {number(m.values.bear! / 1000, 1)} – {number(m.values.bull! / 1000, 1)}
                </small>
              </span>
              <div className="vm-track" role="img" aria-label={`${m.label}: từ ${money(m.values.bear)} đến ${money(m.values.bull)}, cơ sở ${money(m.values.base)}`}>
                <span className="vm-bar" style={{ left: at(m.values.bear!), width: `${(((m.values.bull! - m.values.bear!) / (hi - lo)) * 100).toFixed(2)}%` }} />
                <span className="vm-tick" style={{ left: at(m.values.base!) }} />
              </div>
            </div>
          ))}
          <div className="vm-lines" aria-hidden="true">
            <span className={`vm-line price ${priceFirst ? "end" : "start"}`} style={{ left: at(price) }}>
              <em>Giá tham chiếu {number(price / 1000, 1)}</em>
            </span>
            {fair != null && (
              <span className={`vm-line fair ${priceFirst ? "start" : "end"}`} style={{ left: at(fair) }}>
                <em>Giá trị hợp lý {number(fair / 1000, 1)}</em>
              </span>
            )}
          </div>
        </div>
        <div className="vm-axis" aria-hidden="true">
          <span />
          <div>
            {ticks.map((t) => (
              <i key={t} style={{ left: at(t) }}>
                {number(t / 1000, 0)}
              </i>
            ))}
          </div>
        </div>
      </div>
      <p className="footnote">
        Trục: nghìn đồng/cổ phiếu. Các thanh lệch nhau nhiều nghĩa là các phương pháp không đồng thuận; khi đó hãy xem độ tin cậy ở phần đánh giá.
      </p>
    </Panel>
  );
}

type Slider = { knob: Knob; min: number; max: number; step: number; pct: boolean };

function sliders(d0: Setting, terminal: number): Slider[] {
  const out: Slider[] = [];
  for (const [knob, step] of [["pe", 0.1], ["pb", 0.02], ["ev", 0.1]] as const)
    if (d0[knob] != null) out.push({ knob, min: Math.max(0.3, d0[knob]! * 0.5), max: d0[knob]! * 1.5, step, pct: false });
  if (d0.wacc != null) out.push({ knob: "wacc", min: Math.max(terminal + 0.015, d0.wacc - 0.03), max: d0.wacc + 0.03, step: 0.0025, pct: true });
  if (d0.g != null) out.push({ knob: "g", min: Math.max(0, d0.g - 0.06), max: d0.g + 0.06, step: 0.0025, pct: true });
  if (d0.ke != null) out.push({ knob: "ke", min: 0.08, max: 0.2, step: 0.0025, pct: true });
  if (d0.bg != null) out.push({ knob: "bg", min: 0, max: 0.06, step: 0.0025, pct: true });
  return out;
}

const TONE_LEGEND: { tone: ReturnType<typeof gapTone>; label: string }[] = [
  { tone: "deep", label: "Cao hơn giá trên 30%" },
  { tone: "below", label: "Cao hơn giá 10–30%" },
  { tone: "fair", label: "Trong ±10% so với giá" },
  { tone: "above", label: "Thấp hơn giá 10–30%" },
  { tone: "high", label: "Thấp hơn giá trên 30%" },
];

/** What-if panel: sliders for the stored assumptions, the re-priced fair
 *  value, a two-way grid and a ranking of which assumption matters most. */
export function Simulator({ d }: { d: Analysis }) {
  const methods = d.valuation.methods;
  const anchor = d.valuation.target.base;
  const price = d.price;
  const d0 = useMemo(() => defaultsOf(methods), [methods]);
  const terminal = Number(methods.find((m) => m.key === "dcf_fcff")?.inputs["Tăng trưởng dài hạn"] ?? 0.03);
  const controls = useMemo(() => sliders(d0, terminal), [d0, terminal]);
  const [a, setA] = useState<Setting>({});
  const grid = useMemo(() => (anchor == null ? null : matrix(methods, anchor)), [methods, anchor]);
  const ranking = useMemo(() => impacts(methods), [methods]);
  if (anchor == null || !controls.length) return null;
  const sim = simulate(methods, a, anchor);
  const changed = Object.keys(a).some((k) => a[k as Knob] !== d0[k as Knob]);
  const shown = sim.invalid ? null : changed ? Math.round(sim.fair / 100) * 100 : anchor;
  const gap = shown != null && price ? shown / price - 1 : null;
  const bars = [
    { label: "Giá tham chiếu", value: price, cls: "ref" },
    { label: "Giá trị hợp lý gốc", value: anchor, cls: "base" },
    { label: "Giá trị sau mô phỏng", value: shown, cls: "sim" },
  ];
  const top = Math.max(...bars.map((b) => b.value ?? 0), 1);
  const reach = Math.max(1, ...ranking.map((r) => Math.max(-r.down, r.up)));
  const fixed = methods.filter((m) => m.weight > 0 && !(
    (m.key === "pe_relative" && d0.pe != null) ||
    (m.key === "pb_relative" && d0.pb != null) ||
    (m.key === "ev_ebitda" && d0.ev != null) ||
    (m.key === "dcf_fcff" && d0.wacc != null) ||
    (m.key === "justified_pb" && d0.ke != null)
  ));
  return (
    <>
      <Panel className="vm-simpanel">
        <SectionTitle
          title="Mô phỏng và phân tích độ nhạy"
          sub="Thay đổi giả định và xem giá trị hợp lý đổi theo; không thay bản đánh giá đã lưu hay ghi lịch sử"
          action={
            <button type="button" className="button" disabled={!changed} onClick={() => setA({})}>
              <RotateCcw size={14} aria-hidden="true" /> Về giả định gốc
            </button>
          }
        />
        <div className="vm-sim">
          <div className="vm-controls">
            {controls.map((c) => {
              const v = a[c.knob] ?? d0[c.knob]!;
              const fmt = (x: number) => (c.pct ? percent(x) : `${number(x, 2)}x`);
              const same = Math.abs(v - d0[c.knob]!) < c.step / 2;
              return (
                <label className="vm-slider" key={c.knob}>
                  <span className="vm-slider-head">
                    <span>{KNOB_LABEL[c.knob]}</span>
                    <b className={same ? "stored" : "moved"}>{same ? `Giả định gốc ${fmt(d0[c.knob]!)}` : fmt(v)}</b>
                  </span>
                  <input
                    type="range"
                    aria-label={KNOB_LABEL[c.knob]}
                    min={c.min}
                    max={c.max}
                    step={c.step}
                    value={v}
                    onChange={(e) => setA((s) => ({ ...s, [c.knob]: Number(e.target.value) }))}
                  />
                  <span className="vm-slider-foot">
                    <span>{fmt(c.min)}</span>
                    <span>Gốc {fmt(d0[c.knob]!)}</span>
                    <span>{fmt(c.max)}</span>
                  </span>
                </label>
              );
            })}
            <p className="footnote">
              Trọng số các phương pháp giữ nguyên.
              {fixed.length > 0 && ` ${fixed.map((m) => m.label).join(", ")} giữ giá trị gốc vì thiếu dữ liệu để tính lại tại trình duyệt.`}{" "}
              Với ngân hàng, Ke cần cao hơn g ít nhất 4 điểm phần trăm; với DCF, WACC cần cao hơn tăng trưởng dài hạn ít nhất 1 điểm.
            </p>
          </div>
          <div className="vm-result" aria-live="polite">
            <div>
              <span>Giá trị hợp lý gốc</span>
              <strong>{money(anchor)}</strong>
            </div>
            <div>
              <span>Giá trị sau mô phỏng</span>
              {sim.invalid ? (
                <p role="alert">{sim.invalid}</p>
              ) : (
                <strong className="vm-big">{money(shown)}</strong>
              )}
              <small>
                {!changed
                  ? "Chưa thay đổi giả định"
                  : sim.invalid
                    ? "Giả định chưa hợp lệ"
                    : `${signedPct(anchor ? (shown ?? anchor) / anchor - 1 : null)} so với giá trị gốc`}
              </small>
            </div>
            <div>
              <span>Chênh lệch so với giá tham chiếu</span>
              <strong>{signedPct(gap)}</strong>
              <small>Giá tham chiếu {money(price)}</small>
            </div>
            <ul className="vm-compare" aria-label="So sánh giá trị">
              {bars.map((b) => (
                <li key={b.label}>
                  <span>{b.label}</span>
                  <i className={b.cls} style={{ width: `${((b.value ?? 0) / top) * 100}%` }} aria-hidden="true" />
                  <b>{money(b.value)}</b>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Panel>

      {(grid || ranking.length > 0) && (
        <div className="sector-row even vm-pair">
          {grid && price != null && (
            <Panel>
              <SectionTitle
                title="Ma trận độ nhạy"
                sub="Giá trị hợp lý (nghìn đồng/cp) khi đổi cùng lúc bội số so sánh và chi phí vốn"
              />
              <div className="vm-matrix-wrap">
                <table className="vm-matrix">
                  <caption className="sr-only">Giá trị hợp lý theo bội số so sánh (cột) và mức dịch chuyển chi phí vốn (hàng)</caption>
                  <thead>
                    <tr>
                      <th scope="col">Chi phí vốn ↓ · Bội số →</th>
                      {grid.scales.map((s) => (
                        <th scope="col" key={s}>
                          {s === 1 ? "Gốc" : `${s > 1 ? "+" : "−"}${Math.round(Math.abs(s - 1) * 100)}%`}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {grid.rows.map((row, i) => (
                      <tr key={grid.shifts[i]}>
                        <th scope="row">
                          {grid.shifts[i] === 0 ? "Gốc" : `${grid.shifts[i] > 0 ? "+" : "−"}${Math.abs(grid.shifts[i] * 100)} điểm %`}
                        </th>
                        {row.map((v, j) => (
                          <td
                            key={j}
                            className={`vm-cell ${v == null ? "none" : gapTone(v, price)}${grid.shifts[i] === 0 && grid.scales[j] === 1 ? " centre" : ""}`}
                            title={v == null ? "Giả định không hợp lệ" : `${money(Math.round(v / 100) * 100)} · ${signedPct(v / price - 1)} so với giá`}
                          >
                            {v == null ? "—" : number(v / 1000, 1)}
                            {v != null && <small>{signedPct(v / price - 1)}</small>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="vm-legend">
                {TONE_LEGEND.map((t) => (
                  <li key={t.tone}>
                    <i className={`vm-cell ${t.tone}`} aria-hidden="true" /> {t.label}
                  </li>
                ))}
              </ul>
              <p className="footnote">
                Hàng: WACC (DCF) và Ke (ngân hàng) cùng dịch chuyển. Cột: P/E, P/B, EV/EBITDA mục tiêu cùng nhân lên. Ô viền đậm là kết quả gốc. Thang xanh dương → xám → hổ phách chỉ vị trí giá trị so với giá, không phải khuyến nghị.
              </p>
            </Panel>
          )}
          {ranking.length > 0 && (
            <Panel>
              <SectionTitle
                title="Mức độ ảnh hưởng của giả định"
                sub="Giá trị hợp lý đổi bao nhiêu (đồng/cp) khi từng giả định dịch chuyển lên hoặc xuống"
              />
              <ul className="vm-tornado">
                {ranking.map((r) => (
                  <li key={r.knob}>
                    <span className="vm-t-name">
                      {KNOB_LABEL[r.knob]}
                      <small>{r.stress}</small>
                    </span>
                    <span className="vm-t-track" aria-hidden="true">
                      <i className="down" style={{ width: `${(-r.down / reach) * 50}%` }} />
                      <i className="up" style={{ width: `${(r.up / reach) * 50}%` }} />
                    </span>
                    <span className="vm-t-val">
                      {signedMoney(r.down)} / {signedMoney(r.up)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="footnote">
                Thanh hổ phách: giá trị hợp lý giảm; thanh xanh dương: tăng. Giả định có thanh dài nhất là điều đáng kiểm tra kỹ nhất trước khi tin vào con số.
              </p>
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
