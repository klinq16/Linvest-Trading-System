import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Panel, SectionTitle } from "@/components/ui/common";
import { GLOSSARY } from "@/lib/glossary";
import { DISCLAIMER } from "@/lib/rating";

export const metadata = { title: "Bắt đầu" };

const questions = [
  {
    title: "1. Doanh nghiệp làm ăn thế nào?",
    text: "Doanh thu, lợi nhuận, ROE, ROA qua nhiều năm và so với trung vị cùng ngành. Xem ở tab Tổng quan, BCTC, Chỉ số tài chính và So sánh ngành.",
  },
  {
    title: "2. Giá hiện tại đắt hay rẻ?",
    text: "P/E, P/B từ giá SSI, ba kịch bản giá hợp lý (bi quan, cơ sở, lạc quan) và so với cùng ngành. Xem ở tab Đánh giá và trang Báo cáo.",
  },
  {
    title: "3. Mua vào có rủi ro gì?",
    text: "Độ biến động, sụt giảm lớn nhất, thanh khoản và beta tính từ giá SSI, đặt cạnh VN-Index và độ rộng thị trường. Xem ở thẻ Rủi ro trong tab Tổng quan.",
  },
];

export default function Page() {
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <h1>Bắt đầu với Linvest</h1>
          <p>
            Linvest giúp người mới đọc một cổ phiếu qua ba câu hỏi, bằng ngôn
            ngữ đơn giản, kèm nguồn và kỳ dữ liệu.
          </p>
        </div>
      </div>
      <div className="disclaimer-line" role="note">
        <AlertTriangle size={16} aria-hidden="true" /> {DISCLAIMER} Mọi con số
        phụ thuộc dữ liệu và giả định được ghi rõ bên cạnh.
      </div>

      <div className="guide-questions">
        {questions.map((q) => (
          <Panel key={q.title}>
            <h3>{q.title}</h3>
            <p>{q.text}</p>
          </Panel>
        ))}
      </div>

      <Panel>
        <SectionTitle title="Cách đọc một mã trong 5 bước" />
        <ol className="guide-steps">
          <li>
            Gõ mã hoặc tên công ty vào ô tìm kiếm phía trên (ví dụ{" "}
            <Link href="/stock/FPT">FPT</Link>, <Link href="/stock/VCB">VCB</Link>
            ). Tìm không dấu cũng được.
          </li>
          <li>
            Ở tab <strong>Tổng quan</strong>: xem lợi nhuận, ROE nhiều năm và
            thẻ <strong>Rủi ro</strong> (giá dao động mạnh đến đâu, từng giảm
            sâu bao nhiêu, mua bán có dễ không).
          </li>
          <li>
            Ở tab <strong>So sánh ngành</strong>: đặt ROE, ROA cạnh trung vị
            các doanh nghiệp cùng ngành. Một con số tách khỏi ngành ít có ý
            nghĩa.
          </li>
          <li>
            Ở tab <strong>Đánh giá</strong>: xem giá hợp lý ước tính theo ba
            kịch bản và lý do. Nhãn như “Gần mức hợp lý” là bản tóm tắt có giải
            thích, không phải lời khuyên mua/bán.
          </li>
          <li>
            Mở <strong>Báo cáo PDF</strong> để có bản tổng hợp ngắn gồm luận
            điểm, rủi ro và nguồn. Đọc phần <em>Giới hạn</em> trước khi dùng con
            số nào.
          </li>
        </ol>
      </Panel>

      <Panel>
        <SectionTitle
          title="Backtest dùng để làm gì?"
          sub="Một bài học, không phải công cụ chọn mã"
        />
        <p className="page-purpose">
          Trang <Link href="/backtest">Backtest</Link> trả lời câu hỏi: các quy
          tắc kỹ thuật phổ biến (EMA29/50, MACD, RSI) có thật sự thắng thị
          trường sau phí và thuế không? Kết quả được trình bày trung thực, kể cả
          khi quy tắc thua.
        </p>
      </Panel>

      <Panel>
        <SectionTitle
          title="Thuật ngữ"
          sub="Di chuột hoặc nhấn Tab vào chữ gạch chấm trong ứng dụng để xem giải thích nhanh"
        />
        <dl className="glossary-list">
          {Object.entries(GLOSSARY).map(([key, entry]) => (
            <div key={key} id={`thuat-ngu-${key}`}>
              <dt>{entry.term}</dt>
              <dd>{entry.text}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <Panel>
        <SectionTitle title="Giới hạn dữ liệu cần biết" />
        <ul className="guide-steps">
          <li>
            BCTC là số liệu năm; quý gần nhất có thể chưa phản ánh. Kỳ dữ liệu
            luôn được ghi bên cạnh.
          </li>
          <li>
            Giá lịch sử từ SSI có dấu hiệu đã điều chỉnh theo chia tách/cổ phiếu
            thưởng (nên giá cũ trên biểu đồ thấp hơn giá giao dịch thời đó), nhưng
            SSI chưa xác nhận chính thức; khi phát hiện phiên vượt biên độ sàn,
            Linvest gắn cảnh báo.
          </li>
          <li>
            Tin tức thu từ CafeF và VnExpress, độ phủ một phần: không thấy tin
            không có nghĩa là không có sự kiện.
          </li>
          <li>
            Xem đầy đủ ở trang <Link href="/nguon">Dữ liệu &amp; nguồn</Link>.
          </li>
        </ul>
      </Panel>
    </div>
  );
}
