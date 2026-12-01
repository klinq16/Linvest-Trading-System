import type { ReactNode } from "react";
import { billion, date, number, percent } from "@/lib/format";
import type { FinancialTable } from "@/lib/api/types";
import { TechnicalMetrics } from "@/features/technicals/panel";
import ComparisonChart from "./comparison-chart";
import ReportRecommendation from "./recommendation";
import { CandleChart, FinancialTrend, IndicatorChart } from "./print-charts";
import type { Report } from "./types";
import { BRAND } from "@/lib/brand";
import ResearchDocument from "@/features/recommendations/research-document";
import { RiskBody } from "@/features/risk/risk-card";
import ReportAnswers from "./answers";

function Section({
  n,
  title,
  children,
}: {
  n: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="report-section">
      <h2>
        <span>{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}
function Table({
  items,
  years,
  ratio = false,
}: {
  items: (FinancialTable["items"][number] & { fmt?: string })[];
  years: number[];
  ratio?: boolean;
}) {
  if (!items.length) return <p>Chưa có số liệu phù hợp trong bộ dữ liệu.</p>;
  return (
    <div className="report-table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">Chỉ tiêu {ratio ? "" : "· tỷ VND, trừ EPS"}</th>
            {years.map((y) => (
              <th scope="col" key={y}>
                FY{y}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((row) => (
            <tr key={row.code}>
              <th scope="row">{row.name}</th>
              {years.map((y) => (
                <td key={y}>
                  {ratio
                    ? row.fmt?.includes("%")
                      ? percent(row.values[y])
                      : number(row.values[y], 3)
                    : row.code.includes("tren_co_phieu")
                      ? number(row.values[y], 0)
                      : billion(row.values[y])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const peerLabels: Record<string, string> = {
  roe: "ROE",
  roa: "ROA",
  net_margin: "Biên LN ròng",
  debt_to_assets: "Nợ / tài sản",
  current_ratio: "Thanh toán hiện hành",
};

function excerpt(d: Report, statement: string, limit: number) {
  const items = d.tables[statement] || [];
  const priority: Record<string, string[]> = {
    income_statement: [
      d.mapping.revenue?.code || "",
      "is_thu_nhap_lai_thuan",
      "is_lai_thuan_tu_hoat_dong_dich_vu",
      "is_gia_von_hang_ban",
      "is_loi_nhuan_gop",
      "is_chi_phi_hoat_dong",
      "is_chi_phi_du_phong_rui_ro_tin_dung",
      "is_tong_loi_nhuan_truoc_thue",
      "is_loi_nhuan_sau_thue",
      d.mapping.profit?.code || "",
      d.mapping.eps?.code || "",
    ],
    balance_sheet: [
      d.mapping.assets?.code || "",
      "bs_tai_san_ngan_han",
      "bs_tien_va_cac_khoan_tuong_duong_tien",
      "bs_tien_mat_vang_bac_da_quy",
      "bs_cho_vay_khach_hang",
      "bs_tien_gui_cua_khach_hang",
      d.mapping.liabilities?.code || "",
      d.mapping.equity?.code || "",
      "bs_von_dieu_le",
      "bs_loi_nhuan_chua_phan_phoi",
    ],
    cash_flow: [
      d.mapping.cfo?.code || "",
      "cf_luu_chuyen_tien_thuan_tu_hoat_dong_dau_tu",
      "cf_luu_chuyen_tien_tu_hoat_dong_tai_chinh",
      "cf_luu_chuyen_tien_thuan_trong_ky",
      "cf_tien_va_tuong_duong_tien_dau_ky",
      "cf_tien_va_tuong_duong_tien_cuoi_ky",
      "cf_co_tuc_da_tra",
    ],
  };
  const ordered = [
    ...new Set([...(priority[statement] || []), ...items.map((r) => r.code)]),
  ];
  return ordered
    .flatMap((code) => {
      const row = items.find((r) => r.code === code);
      return row ? [row] : [];
    })
    .slice(0, limit);
}

export default function ReportDocument({ data: d }: { data: Report }) {
  const last = d.summary.at(-1);
  return (
    <article
      className="report-paper"
      aria-label={`Báo cáo nghiên cứu ${d.profile.ticker}`}
    >
      <header className="report-masthead">
        <div className="report-brand" translate="no">
          <strong>{BRAND.name}</strong>
          <span>{BRAND.slogan}</span>
        </div>
        <span>BÁO CÁO DOANH NGHIỆP · {date(d.created_at)}</span>
      </header>
      <div className="report-cover">
        <div>
          <div className="report-eyebrow">
            {d.profile.exchange} / {d.profile.industry}
          </div>
          <h1 translate="no">{d.profile.ticker}</h1>
          <p className="report-company">{d.profile.name}</p>
          <p>Đọc doanh nghiệp qua dữ liệu.</p>
        </div>
        <div className="report-price">
          <span>Giá đóng cửa · VND</span>
          <strong>{number(d.quote.price, 0)}</strong>
          <small>SSI · {date(d.quote.as_of)}</small>
        </div>
      </div>
      <div className="report-kpis">
        {[
          ["ROE · FY" + (last?.year ?? "—"), percent(last?.roe)],
          ["ROA", percent(last?.roa)],
          ["P/E tham khảo", number(d.quote.pe, 2) + "×"],
          ["P/B tham khảo", number(d.quote.pb, 2) + "×"],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <ReportAnswers data={d} />
      <Section n="01" title="Đánh giá cơ bản">
        <ReportRecommendation
          data={d.recommendation}
          showNarrative={!d.research_commentary}
        />
        {d.research_commentary && (
          <ResearchDocument report={d.research_commentary} print />
        )}
      </Section>
      <Section n="02" title="Diễn biến giá và điểm đọc từ dữ liệu">
        <ul>
          {d.findings.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
        <p className="report-caption">
          Các điểm đọc bổ sung từ BCTC và lịch sử giá của báo cáo. Đánh giá
          cơ bản cùng cơ sở phân tích được trình bày ở phần 01.
        </p>
        <h3>So sánh hiệu suất với VN-Index</h3>
        <ComparisonChart
          rows={d.comparison}
          ticker={d.profile.ticker}
          days={d.options.chart_days ?? 90}
        />
        <p className="report-caption">
          Biến động giá, chưa tính cổ tức; basis điều chỉnh chia tách chưa xác
          minh. Đây chưa phải kết quả backtest.
        </p>
      </Section>
      <Section n="03" title="Rủi ro khi nắm giữ">
        {d.risk ? (
          <RiskBody risk={d.risk} />
        ) : (
          <p>
            Bản chụp này được tạo trước khi có chỉ số rủi ro. Tạo báo cáo mới để
            xem độ biến động, sụt giảm lớn nhất và thanh khoản.
          </p>
        )}
      </Section>
      <Section n="04" title="Bối cảnh ngành">
        <p>
          {d.peers.name || d.profile.industry} · FY{d.peers.year ?? "—"} ·{" "}
          {d.peers.count} doanh nghiệp khác cùng nhóm.
        </p>
        <p className="report-caption">{d.peers.note}</p>
        <div className="report-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Chỉ số</th>
                <th>{d.profile.ticker}</th>
                <th>Trung bình</th>
                <th>Trung vị</th>
                <th>Mẫu hợp lệ</th>
              </tr>
            </thead>
            <tbody>
              {d.peers.metrics.map((m) => (
                <tr key={m.key}>
                  <th scope="row">{peerLabels[m.key] || m.key}</th>
                  {[m.own, m.mean, m.median].map((v, i) => (
                    <td key={i}>
                      {m.key === "current_ratio" ? number(v, 2) : percent(v)}
                    </td>
                  ))}
                  <td>{m.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {d.peer_rows.length > 0 && (
          <>
            <h3>Một số doanh nghiệp đối chiếu</h3>
            <div className="report-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mã / doanh nghiệp</th>
                    <th>ROE</th>
                    <th>ROA</th>
                  </tr>
                </thead>
                <tbody>
                  {d.peer_rows.slice(0, 8).map((p) => (
                    <tr key={p.ticker}>
                      <th scope="row">
                        {p.ticker} · {p.name}
                      </th>
                      <td>{percent(p.roe)}</td>
                      <td>{percent(p.roa)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="report-caption">
              Tối đa 8 mã theo thứ tự tên mã, cùng loại hình doanh nghiệp; chưa
              phải xếp hạng.
            </p>
          </>
        )}
      </Section>
      <Section n="05" title="Tài chính doanh nghiệp">
        <FinancialTrend rows={d.summary} />
        <h3>Các chỉ tiêu tổng hợp</h3>
        <div className="report-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tỷ VND / tỷ lệ</th>
                {d.years.map((y) => (
                  <th key={y}>FY{y}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["revenue", "Doanh thu / thu nhập hoạt động"],
                  ["profit", "LNST theo ánh xạ"],
                  ["assets", "Tổng tài sản"],
                  ["roe", "ROE"],
                  ["roa", "ROA"],
                ] as const
              ).map(([key, label]) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  {d.summary.map((r) => (
                    <td key={r.year}>
                      {key === "roe" || key === "roa"
                        ? percent(r[key])
                        : billion(r[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>Kết quả kinh doanh · trích yếu</h3>
        <Table years={d.years} items={excerpt(d, "income_statement", 14)} />
        <h3>Cân đối kế toán · trích yếu</h3>
        <Table years={d.years} items={excerpt(d, "balance_sheet", 12)} />
        <h3>Lưu chuyển tiền tệ · trích yếu</h3>
        <Table years={d.years} items={excerpt(d, "cash_flow", 8)} />
        <p className="report-caption">
          Ưu tiên chỉ tiêu tổng hợp đã ánh xạ, bổ sung dòng theo catalog gốc.
          Xem toàn bộ BCTC trên trang cổ phiếu hoặc file Excel; “—” là thiếu dữ
          liệu, 0 là giá trị nguồn.
        </p>
        <h3>Tỷ số có sẵn · giá trị theo công thức gốc</h3>
        <Table years={d.years} items={d.ratios.slice(0, 12)} ratio />
        <p className="report-caption">
          Đơn vị theo catalog: % cho tỷ lệ, số thập phân cho các chỉ số còn lại.
          Xem định nghĩa trong phụ lục.
        </p>
      </Section>
      <Section
        n="06"
        title={
          d.valuation.defaulted?.length
            ? "Kịch bản định giá theo bội số ngành"
            : "Kịch bản định giá do bạn giả định"
        }
      >
        <p className="report-caption">{d.valuation.note}</p>
        {d.valuation.warnings?.map((w) => (
          <p className="report-disclaimer" key={w}>
            {w}
          </p>
        ))}
        <p>
          EPS năm: {number(d.quote.eps, 0)} VND · BVPS quy đổi:{" "}
          {number(d.quote.bvps, 0)} VND · Số CP niêm yết hiện tại:{" "}
          {number(d.quote.shares, 0)}.
        </p>
        {d.valuation.methods.length ? (
          <div className="report-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Phương pháp / VND</th>
                  <th>Bi quan</th>
                  <th>Cơ sở</th>
                  <th>Lạc quan</th>
                </tr>
              </thead>
              <tbody>
                {d.valuation.methods.map((m) => (
                  <tr key={m.kind}>
                    <th scope="row">{m.method}</th>
                    {["bear", "base", "bull"].map((k) => (
                      <td key={k}>
                        {number(m.values[k], 0)}
                        <small>{number(m.multiples[k], 2)}×</small>
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th scope="row">Giá theo giả định · bình quân</th>
                  {["bear", "base", "bull"].map((k) => (
                    <td key={k}>{number(d.valuation.targets[k], 0)}</td>
                  ))}
                </tr>
              </tbody>
            </table>
            <p>
              Chênh lệch kịch bản cơ sở / giá đóng cửa:{" "}
              {percent(d.valuation.upside)}.
            </p>
          </div>
        ) : (
          <p className="report-empty">
            Chưa có bội số ngành hoặc giả định hợp lệ để tính kịch bản (thiếu
            bản đánh giá cơ bản đã lưu, EPS hoặc BVPS không dương). Bạn có thể
            nhập P/E hoặc P/B trong phần tùy chọn nâng cao rồi tạo lại báo cáo.
          </p>
        )}
        <p className="report-caption">
          P/E cần EPS dương từ BCTC; P/B cần vốn và số CP. Phương pháp thiếu dữ
          liệu sẽ không được tính.
        </p>
      </Section>
      <Section n="07" title="Phân tích kỹ thuật · nến ngày, RSI và MACD">
        <CandleChart
          history={d.price_history}
          days={d.options.chart_days ?? 90}
        />
        <IndicatorChart
          history={d.price_history}
          days={d.options.chart_days ?? 90}
        />
        <TechnicalMetrics data={d.technical} />
        <p className="report-caption">
          Giá lịch sử SSI có dấu hiệu đã điều chỉnh theo quyền nhưng chưa được
          SSI xác nhận chính thức. Chỉ báo mô tả diễn biến giá, không phải lệnh
          mua/bán.
        </p>
      </Section>
      <Section n="08" title="Tin tức 30 ngày">
        <p className="report-caption">
          Trạng thái thu thập: {d.news_coverage} · Tin được lưu trước lúc tạo
          báo cáo, tối đa 10 nhóm sự kiện. Nguồn tin có độ phủ một phần.
        </p>
        {d.news.length ? (
          <ol className="report-news">
            {d.news.map((a) => (
              <li key={a.url}>
                <small>
                  {a.source} · {date(a.published_at)}
                </small>
                <a
                  href={/^https?:\/\//.test(a.url) ? a.url : undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {a.title}
                </a>
                {a.summary && a.summary !== a.title && <p>{a.summary}</p>}
                {(a.articles?.length || 0) > 1 && (
                  <ul>
                    {a.articles!.map((article) => (
                      <li key={article.url}>
                        <a
                          href={
                            /^https?:\/\//.test(article.url)
                              ? article.url
                              : undefined
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {article.title}
                        </a>{" "}
                        · {article.source} · {date(article.published_at)}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="report-empty">
            Kho tin hiện chưa có bài phù hợp. Chưa thể kết luận doanh nghiệp
            không có tin tức trong 30 ngày.
          </p>
        )}
      </Section>
      <Section n="09" title="Phụ lục kiểm tra và nguồn">
        <h3>Ánh xạ các chỉ tiêu tổng hợp · FY{last?.year ?? "—"}</h3>
        <div className="report-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Chỉ tiêu</th>
                <th>Mã nguồn</th>
                <th>Giá trị gốc (VND; EPS VND/CP)</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(d.mapping).map(([key, m]) => (
                <tr key={key}>
                  <th scope="row">{m.name || key}</th>
                  <td className="report-code">{m.code || "Chưa xác định"}</td>
                  <td>{number(m.value, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>Định nghĩa tỷ số đã trích</h3>
        <dl className="report-formulas">
          {d.ratios.slice(0, 12).map((r) => (
            <div key={r.code}>
              <dt>
                {r.name} · <code>{r.code}</code>
              </dt>
              <dd>{r.formula}</dd>
            </div>
          ))}
        </dl>
        <h3>Kiểm tra chất lượng dữ liệu</h3>
        <div className="report-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Kết quả</th>
                <th>Kiểm tra</th>
                <th>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {d.checks.map((c) => (
                <tr key={c.name}>
                  <td>
                    <span className={`check-state ${c.status.toLowerCase()}`}>
                      {c.status}
                    </span>
                  </td>
                  <th scope="row">{c.name}</th>
                  <td className="report-prose">{c.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>Nhật ký nguồn</h3>
        {d.sources.map((s) => (
          <div className="report-source" key={s.item}>
            <strong>
              {s.item} · {s.source}
            </strong>
            <p>
              Thời điểm dữ liệu:{" "}
              {s.as_of?.startsWith("FY")
                ? s.as_of
                : s.as_of && /^\d{4}-/.test(s.as_of)
                  ? date(s.as_of)
                  : s.as_of || "Chưa có"}{" "}
              · Thu thập: {date(s.fetched_at)}
            </p>
            <small>{s.note}</small>
          </div>
        ))}
        <h3>Giới hạn đang được theo dõi</h3>
        <ul>
          {d.limitations.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
        <p className="report-caption report-id">
          Bản chụp {d.id} · Dataset {d.dataset_id} · Tạo {date(d.created_at)}.
          Đường dẫn tải bản chụp có hiệu lực 24 giờ. PDF đã tải giữ nội dung tại
          thời điểm tạo.
        </p>
      </Section>
    </article>
  );
}
