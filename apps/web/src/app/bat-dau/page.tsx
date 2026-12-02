import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  Info,
  Scale,
  ShieldCheck,
} from "lucide-react";
import BacktestTeaser from "@/features/start/backtest-teaser";
import GlossaryBrowser from "@/features/start/glossary-browser";
import { DISCLAIMER } from "@/lib/rating";

export const metadata = { title: "Bắt đầu" };

const pillars = [
  {
    icon: ChartNoAxesCombined,
    title: "Sức khỏe doanh nghiệp",
    question: "Doanh nghiệp kinh doanh hiệu quả và tăng trưởng như thế nào?",
    chips: ["Doanh thu", "Lợi nhuận", "ROE", "ROA"],
    link: { href: "/stock/FPT#tai-chinh", label: "Phân tích cơ bản" },
  },
  {
    icon: Scale,
    title: "Định giá cổ phiếu",
    question: "Giá thị trường đang cao hay thấp so với giá trị hợp lý ước tính?",
    chips: ["P/E", "P/B", "Giá trị hợp lý"],
    link: { href: "/stock/FPT?tab=recommendation", label: "Phân tích định giá" },
  },
  {
    icon: ShieldCheck,
    title: "Rủi ro đầu tư",
    question: "Cổ phiếu biến động ra sao và tiềm ẩn những rủi ro nào?",
    chips: ["Beta", "Sụt giảm lớn nhất", "Thanh khoản"],
    link: { href: "/stock/FPT#rui-ro", label: "Phân tích rủi ro" },
  },
];

const steps = [
  { title: "Tìm kiếm", sub: "Chọn doanh nghiệp" },
  { title: "Tổng quan", sub: "Tài chính & rủi ro" },
  { title: "So sánh", sub: "Đối chiếu cùng ngành" },
  { title: "Định giá", sub: "Ba kịch bản giá" },
  { title: "Báo cáo", sub: "Tổng hợp kết quả" },
];

const starters = ["FPT", "VCB", "HPG", "TCB", "MWG"];

export default function Page() {
  return (
    <div className="page-stack start-page">
      <section className="start-hero">
        <p className="start-eyebrow">Linvest · Bắt đầu</p>
        <h1>Hiểu doanh nghiệp. Hiểu giá trị. Hiểu rủi ro.</h1>
        <p>
          Đọc một cổ phiếu qua ba câu hỏi, bằng dữ liệu SSI và phương pháp phân tích được công
          khai từng bước.
        </p>
        <Link className="start-cta" href="#quy-trinh">
          Bắt đầu khám phá <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <p className="start-disclaimer">{DISCLAIMER}</p>
      </section>

      <ul className="start-pillars">
        {pillars.map((p) => (
          <li key={p.title} className="start-card">
            <span className="start-icon" aria-hidden="true">
              <p.icon size={22} />
            </span>
            <h2>{p.title}</h2>
            <p>{p.question}</p>
            <hr />
            <ul className="start-chips">
              {p.chips.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <Link className="start-link" href={p.link.href}>
              {p.link.label}
            </Link>
          </li>
        ))}
      </ul>

      <section className="start-card" id="quy-trinh" aria-labelledby="quy-trinh-title">
        <h2 id="quy-trinh-title">Quy trình nghiên cứu cổ phiếu</h2>
        <p className="start-sub">5 bước để hiểu một doanh nghiệp toàn diện hơn.</p>
        <ol className="start-steps">
          {steps.map((s, i) => (
            <li key={s.title}>
              <span className="step-dot">{String(i + 1).padStart(2, "0")}</span>
              <b>{s.title}</b>
              <small>{s.sub}</small>
            </li>
          ))}
        </ol>
        <hr />
        <h3>Bắt đầu với một doanh nghiệp</h3>
        <p className="start-sub">Chọn một cổ phiếu và áp dụng quy trình trên.</p>
        <ul className="start-tickers">
          {starters.map((t) => (
            <li key={t}>
              <Link href={`/stock/${t}`}>
                {t} <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <BacktestTeaser />

      <GlossaryBrowser />

      <details className="start-card start-limits">
        <summary>
          <Info size={18} aria-hidden="true" /> Phương pháp và giới hạn dữ liệu
        </summary>
        <ul>
          <li>
            BCTC là số liệu năm; quý gần nhất có thể chưa phản ánh. Kỳ dữ liệu luôn được ghi bên
            cạnh mỗi con số.
          </li>
          <li>
            Giá ngày từ SSI FastConnect, cập nhật sau mỗi phiên (16:30). Đã đối chiếu: chuỗi giá VN30
            không có phiên giảm vượt biên độ sàn quanh các đợt chia tách, cổ tức cổ phiếu.
          </li>
          <li>
            Giá hợp lý là ước tính theo ba kịch bản; độ tin cậy và giả định (bội số, chi phí vốn)
            luôn đi kèm. Chênh lệch trên 40% được đánh dấu để đọc thận trọng.
          </li>
          <li>
            Tin tức thu từ CafeF và VnExpress, độ phủ một phần: không thấy tin không có nghĩa là
            không có sự kiện.
          </li>
          <li>
            Xem đầy đủ công thức ở <Link href="/cach-tinh">Cách tính</Link> và nguồn ở{" "}
            <Link href="/nguon">Dữ liệu &amp; nguồn</Link>.
          </li>
        </ul>
      </details>
    </div>
  );
}
