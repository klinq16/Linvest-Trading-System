// Re-prices a saved valuation under changed assumptions, in the browser.
//
// Nothing here replaces the stored analysis: every result is the stored base
// value plus the *change* the new assumptions cause, computed with the same
// formulas as the backend (valuation.py). That keeps "no change" exactly equal
// to the stored number and avoids needing inputs the API does not expose
// (net debt, minority interest) - they cancel in the difference.

export type SimMethod = {
  key: string;
  weight: number;
  values: Record<string, number | null>;
  inputs: Record<string, string | number>;
};
export type Knob = "pe" | "pb" | "ev" | "wacc" | "g" | "ke" | "bg";
export type Setting = Partial<Record<Knob, number>>;

export const DCF_YEARS = 5;
const MIN_SPREAD = 0.04; // Ke − g, as in the backend
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export const KNOB_LABEL: Record<Knob, string> = {
  pe: "P/E mục tiêu",
  pb: "P/B mục tiêu",
  ev: "EV/EBITDA mục tiêu",
  wacc: "WACC (chi phí vốn bình quân)",
  g: "Tăng trưởng FCFF giai đoạn đầu",
  ke: "Chi phí vốn chủ sở hữu Ke",
  bg: "Tăng trưởng bền vững g",
};

function find(methods: SimMethod[], key: string) {
  return methods.find((m) => m.key === key && m.weight > 0);
}

/** Share count from any method that records it (needed to turn a change in
 *  enterprise value into a change per share). */
export function sharesOf(methods: SimMethod[]): number | null {
  for (const m of methods) {
    const s = num(m.inputs["Số CP hiện tại"]);
    if (s && s > 0) return s;
  }
  return null;
}

/** The stored assumption behind each adjustable knob, for the methods in use. */
export function defaultsOf(methods: SimMethod[]): Setting {
  const out: Setting = {};
  const shares = sharesOf(methods);
  const pe = find(methods, "pe_relative");
  if (pe && num(pe.inputs["P/E mục tiêu"]) != null && num(pe.inputs["EPS dự phóng"]) != null) out.pe = num(pe.inputs["P/E mục tiêu"])!;
  const pb = find(methods, "pb_relative");
  if (pb && num(pb.inputs["P/B mục tiêu"]) != null && num(pb.inputs.BVPS) != null) out.pb = num(pb.inputs["P/B mục tiêu"])!;
  const ev = find(methods, "ev_ebitda");
  if (ev && shares && num(ev.inputs["EV/EBITDA mục tiêu"]) != null && num(ev.inputs.EBITDA) != null) out.ev = num(ev.inputs["EV/EBITDA mục tiêu"])!;
  const dcf = find(methods, "dcf_fcff");
  if (
    dcf &&
    shares &&
    num(dcf.inputs.WACC) != null &&
    num(dcf.inputs["Tăng trưởng giai đoạn đầu"]) != null &&
    num(dcf.inputs["Tăng trưởng dài hạn"]) != null &&
    num(dcf.inputs["FCFF cơ sở (bq 3 năm)"]) != null
  ) {
    out.wacc = num(dcf.inputs.WACC)!;
    out.g = num(dcf.inputs["Tăng trưởng giai đoạn đầu"])!;
  }
  const gor = find(methods, "justified_pb");
  if (gor && num(gor.inputs.Ke) != null && num(gor.inputs["g bền vững"]) != null && num(gor.inputs["ROE bq 3 năm"]) != null && num(gor.inputs.BVPS) != null) {
    out.ke = num(gor.inputs.Ke)!;
    out.bg = num(gor.inputs["g bền vững"])!;
  }
  return out;
}

/** Enterprise value of the FCFF projection (same recursion as the backend). */
export function dcfEnterprise(base: number, wacc: number, g: number, terminal: number, years = DCF_YEARS): number | null {
  if (!(wacc > terminal + 0.01)) return null;
  let pv = 0;
  let f = base;
  for (let t = 1; t <= years; t++) {
    const gt = g + ((terminal - g) * (t - 1)) / Math.max(years - 1, 1);
    f *= 1 + gt;
    pv += f / (1 + wacc) ** t;
  }
  const tv = (f * (1 + terminal)) / (wacc - terminal);
  return pv + tv / (1 + wacc) ** years;
}

export type Evaluation = { values: Record<string, number>; target: number; invalid: string | null };

/** Per-method base values and the weighted target under `a` (unset knobs keep
 *  their stored value). `invalid` explains an assumption set the model rejects. */
export function evaluate(methods: SimMethod[], a: Setting): Evaluation {
  const d = defaultsOf(methods);
  const shares = sharesOf(methods);
  const values: Record<string, number> = {};
  let invalid: string | null = null;
  let target = 0;
  for (const m of methods) {
    if (!(m.weight > 0)) continue;
    let v = m.values.base ?? 0;
    if (m.key === "pe_relative" && d.pe != null) v = Number(m.inputs["EPS dự phóng"]) * (a.pe ?? d.pe);
    else if (m.key === "pb_relative" && d.pb != null) v = Number(m.inputs.BVPS) * (a.pb ?? d.pb);
    else if (m.key === "ev_ebitda" && d.ev != null && shares) v += (Number(m.inputs.EBITDA) * ((a.ev ?? d.ev) - d.ev)) / shares;
    else if (m.key === "dcf_fcff" && d.wacc != null && d.g != null && shares) {
      const base = Number(m.inputs["FCFF cơ sở (bq 3 năm)"]);
      const terminal = Number(m.inputs["Tăng trưởng dài hạn"]);
      const now = dcfEnterprise(base, a.wacc ?? d.wacc, a.g ?? d.g, terminal);
      const was = dcfEnterprise(base, d.wacc, d.g, terminal);
      if (now == null || was == null) invalid = "WACC cần cao hơn tăng trưởng dài hạn ít nhất 1 điểm phần trăm.";
      else v += (now - was) / shares;
    } else if (m.key === "justified_pb" && d.ke != null && d.bg != null) {
      const ke = a.ke ?? d.ke;
      const g = a.bg ?? d.bg;
      if (ke - g < MIN_SPREAD - 1e-9) invalid = "Ke cần cao hơn g ít nhất 4 điểm phần trăm.";
      else v = Number(m.inputs.BVPS) * Math.min(4, Math.max(0.3, (Number(m.inputs["ROE bq 3 năm"]) - g) / (ke - g)));
    }
    values[m.key] = v;
    target += v * m.weight;
  }
  return { values, target, invalid };
}

/** Fair value under `a`, anchored to the stored (rounded) base target. */
export function simulate(methods: SimMethod[], a: Setting, anchor: number) {
  const now = evaluate(methods, a);
  const was = evaluate(methods, {});
  return { fair: anchor + (now.target - was.target), change: now.target - was.target, invalid: now.invalid, values: now.values };
}

export type Impact = { knob: Knob; label: string; stress: string; down: number; up: number; span: number };

/** Change in fair value when each assumption moves by a standard amount in
 *  either direction; sorted by the width of the effect. */
export function impacts(methods: SimMethod[]): Impact[] {
  const d = defaultsOf(methods);
  const base = evaluate(methods, {}).target;
  const rows: Impact[] = [];
  const add = (knob: Knob, lo: number, hi: number, stress: string) => {
    const a = evaluate(methods, { [knob]: lo });
    const b = evaluate(methods, { [knob]: hi });
    if (a.invalid || b.invalid) return;
    const x = a.target - base;
    const y = b.target - base;
    const down = Math.min(x, y, 0);
    const up = Math.max(x, y, 0);
    rows.push({ knob, label: KNOB_LABEL[knob], stress, down, up, span: up - down });
  };
  for (const k of ["pe", "pb", "ev"] as const) if (d[k] != null) add(k, d[k]! * 0.8, d[k]! * 1.2, "±20%");
  if (d.wacc != null) add("wacc", d.wacc - 0.01, d.wacc + 0.01, "±1 điểm %");
  if (d.g != null) add("g", d.g - 0.02, d.g + 0.02, "±2 điểm %");
  if (d.ke != null) add("ke", d.ke - 0.01, d.ke + 0.01, "±1 điểm %");
  if (d.bg != null) add("bg", d.bg - 0.01, d.bg + 0.01, "±1 điểm %");
  return rows.sort((p, q) => q.span - p.span);
}

export const MATRIX_SCALES = [0.8, 0.9, 1, 1.1, 1.2];
export const MATRIX_SHIFTS = [0.02, 0.01, 0, -0.01, -0.02];

/** Fair value over a grid: relative multiples scaled (columns) against the
 *  discount rate shifted (rows). Null when either axis moves no method. */
export function matrix(methods: SimMethod[], anchor: number) {
  const d = defaultsOf(methods);
  const multiples = d.pe != null || d.pb != null || d.ev != null;
  const discount = d.wacc != null || d.ke != null;
  if (!multiples || !discount) return null;
  const was = evaluate(methods, {}).target;
  const rows = MATRIX_SHIFTS.map((r) =>
    MATRIX_SCALES.map((s) => {
      const a: Setting = {};
      for (const k of ["pe", "pb", "ev"] as const) if (d[k] != null) a[k] = d[k]! * s;
      if (d.wacc != null) a.wacc = d.wacc + r;
      if (d.ke != null) a.ke = d.ke + r;
      const e = evaluate(methods, a);
      return e.invalid ? null : anchor + (e.target - was);
    }),
  );
  return { rows, scales: MATRIX_SCALES, shifts: MATRIX_SHIFTS };
}

export type GapTone = "deep" | "below" | "fair" | "above" | "high";

/** Valuation colour step for a fair value against the reference price
 *  (blue → grey → amber; never green/red, which mean price up/down). */
export function gapTone(fair: number, price: number): GapTone {
  const gap = fair / price - 1;
  return gap > 0.3 ? "deep" : gap > 0.1 ? "below" : gap >= -0.1 ? "fair" : gap >= -0.3 ? "above" : "high";
}
