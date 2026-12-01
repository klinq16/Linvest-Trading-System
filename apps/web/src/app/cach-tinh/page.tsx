import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Panel, SectionTitle } from "@/components/ui/common";
import { DISCLAIMER, RATING_DISPLAY } from "@/lib/rating";

export const metadata = { title: "Cách tính & giới hạn" };

const ratingRules: [string, string][] = [
  ["MUA", "Chênh lệch giá hợp lý cơ sở so với giá hiện tại từ +20%"],
  ["KHẢ QUAN", "Từ +10% đến dưới +20%"],
  ["NẮM GIỮ", "Từ −5% đến dưới +10%"],
  ["KÉM KHẢ QUAN", "Từ −15% đến dưới −5%"],
  ["BÁN", "Dưới −15%"],
  [
    "THEO DÕI",
    "Thiếu ba nhóm điểm, hoặc định giá có độ tin cậy thấp (ví dụ chênh lệch ngoài dải −50% đến +100%) hay thiếu đầu vào thiết yếu",
  ],
];

export default function Page() {
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumb">Minh bạch / Cách tính</div>
          <h1>Cách tính và giới hạn dữ liệu.</h1>
          <p>
            Mọi con số trên Linvest đều tính theo công thức cố định dưới đây, từ
            dữ liệu có nguồn và kỳ ghi rõ.
          </p>
        </div>
      </div>
      <div className="disclaimer-line" role="note">
        <AlertTriangle size={16} aria-hidden="true" /> {DISCLAIMER}
      </div>

      <Panel>
        <SectionTitle title="1. Rủi ro khi nắm giữ" sub="Từ giá đóng cửa ngày SSI" />
        <dl className="glossary-list">
          <div>
            <dt>Độ biến động</dt>
            <dd>
              Độ lệch chuẩn lợi suất ngày × √250, trên 250 phiên gần nhất. Mức quy
              ước: dưới 25%/năm thấp, 25–45% trung bình, trên 45% cao.
            </dd>
          </div>
          <div>
            <dt>Sụt giảm lớn nhất</dt>
            <dd>
              Mức giảm sâu nhất từ một đỉnh xuống đáy sau đó trong 250 hoặc 750
              phiên. Mức quy ước: giảm ít hơn 20% thấp, 20–40% trung bình, sâu hơn
              40% cao.
            </dd>
          </div>
          <div>
            <dt>Thanh khoản</dt>
            <dd>
              Trung bình giá đóng cửa × khối lượng khớp 20 phiên. Trên 10 tỷ/phiên
              rủi ro thấp, 1–10 tỷ trung bình, dưới 1 tỷ cao. Quy tắc backtest dùng
              ngưỡng 5 tỷ.
            </dd>
          </div>
          <div>
            <dt>Beta</dt>
            <dd>
              Hiệp phương sai lợi suất tuần của mã với VN-Index chia phương sai
              VN-Index, khoảng 2 năm, cần ít nhất 26 tuần chung.
            </dd>
          </div>
          <div>
            <dt>Cờ nghi giá chưa điều chỉnh</dt>
            <dd>
              Hai phiên liền kề có biến động vượt biên độ sàn (HOSE 7%, HNX 10%,
              UPCoM 15%, cộng 1% sai số làm tròn). Phiên đầu sau khi nghỉ quá 5
              phiên không xét vì biên độ khác.
            </dd>
          </div>
          <div>
            <dt>Hiệu suất 1T/3T/6T/1N</dt>
            <dd>
              Thay đổi giá đóng cửa sau 21, 63, 126, 250 phiên của mã và VN-Index;
              chưa tính cổ tức.
            </dd>
          </div>
        </dl>
      </Panel>

      <Panel>
        <SectionTitle
          title="Chỉ báo trên biểu đồ"
          sub="Mô tả diễn biến giá, không phải lệnh mua/bán"
        />
        <dl className="glossary-list">
          <div>
            <dt>EMA, SMA</dt>
            <dd>
              Trung bình giá đóng cửa N phiên. EMA khởi tạo bằng SMA của N phiên
              đầu, sau đó trọng số 2/(N+1) cho phiên mới.
            </dd>
          </div>
          <div>
            <dt>RSI14</dt>
            <dd>
              100 − 100/(1 + trung bình tăng / trung bình giảm), làm mượt kiểu
              Wilder 14 phiên. Quy ước: trên 70 &ldquo;quá mua&rdquo;, dưới 30
              &ldquo;quá bán&rdquo;.
            </dd>
          </div>
          <div>
            <dt>MACD (12, 26, 9)</dt>
            <dd>
              MACD = EMA12 − EMA26; đường tín hiệu = EMA9 của MACD; histogram =
              MACD − tín hiệu.
            </dd>
          </div>
          <div>
            <dt>Dải Bollinger (20, ±2)</dt>
            <dd>
              Trung bình 20 phiên ± 2 độ lệch chuẩn tổng thể của 20 giá đóng cửa
              gần nhất.
            </dd>
          </div>
        </dl>
        <p className="footnote">
          Biểu đồ và phần tính phía máy chủ dùng cùng công thức, kiểm tra khớp
          nhau trên cùng chuỗi giá.
        </p>
      </Panel>

      <Panel>
        <SectionTitle title="2. Định giá và nhãn đánh giá" />
        <p className="page-purpose">
          Giá hợp lý theo loại doanh nghiệp: P/E và P/B tương đối (tứ phân vị
          nhóm cùng ngành có thanh khoản, cần ít nhất 5 mã; nếu thiếu thì dùng
          lịch sử 5 năm của chính doanh nghiệp), P/B hợp lý Gordon cho ngân hàng,
          DCF và EV/EBITDA cho doanh nghiệp phi tài chính. Ba kịch bản bi quan,
          cơ sở, lạc quan. Độ tin cậy phản ánh số phương pháp hợp lệ và độ phân
          tán, không phải xác suất sinh lời.
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Nhãn hiển thị</th>
                <th>Điều kiện ban đầu</th>
              </tr>
            </thead>
            <tbody>
              {ratingRules.map(([code, rule]) => (
                <tr key={code}>
                  <th scope="row">{RATING_DISPLAY[code]}</th>
                  <td>{rule}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="footnote">
          Điểm tổng hợp từ 70 nâng một bậc, dưới 40 hạ một bậc. Trọng số: vĩ mô
          10%, ngành 15%, chất lượng 20%, tăng trưởng 10%, định giá 25%, kỹ thuật
          10%, tin tức 10%; nhóm thiếu dữ liệu được bỏ và chuẩn hóa lại. Điểm tin
          tức chỉ tính khi có ít nhất 3 tiêu đề mang tín hiệu.
        </p>
      </Panel>

      <Panel>
        <SectionTitle title="3. So sánh cùng ngành" />
        <p className="page-purpose">
          Nhóm so sánh là doanh nghiệp cùng loại (ngân hàng, chứng khoán, bảo
          hiểm, bất động sản, phi tài chính) trong cùng ngành ICB cấp 4, mở rộng
          lên cấp 2 khi quá ít mã. P/E, P/B trong bảng = vốn hóa (giá SSI × số cổ
          phiếu niêm yết hiện tại) chia lợi nhuận, vốn chủ sở hữu năm tài chính
          gần nhất; giá và BCTC khác thời điểm. Trung vị cần ít nhất 3 doanh
          nghiệp và không gồm mã đang xem.
        </p>
      </Panel>

      <Panel>
        <SectionTitle title="4. Backtest quy tắc kỹ thuật" />
        <p className="page-purpose">
          Mua khi đồng thời: giá trên EMA29, EMA29 trên EMA50, MACD trên đường tín
          hiệu, RSI14 từ 50 đến 70, khối lượng trên trung bình 20 phiên, VN-Index
          trên EMA50, giá trị giao dịch trung bình từ 5 tỷ. Bán khi giá đóng cửa
          xuống EMA50, chạm dừng lỗ 2 ATR14 hoặc đủ 20 phiên. Khớp giá mở cửa
          phiên sau; có phí, thuế bán, trượt giá, lô 100 và T+2. So sánh chính
          với mua-và-giữ cùng rổ; VN-Index chỉ là bối cảnh. Xem{" "}
          <Link href="/backtest">trang Backtest</Link>.
        </p>
      </Panel>

      <Panel>
        <SectionTitle title="5. Nguồn dữ liệu và giới hạn" />
        <ul className="guide-steps">
          <li>
            Giá, chỉ số, độ rộng thị trường: SSI FastConnect REST, theo phiên ghi
            bên cạnh, không phải giá trực tiếp.
          </li>
          <li>
            BCTC năm và 116 tỷ số: bộ dữ liệu nhập (vn-annual-report-miner, giấy
            phép MIT); không có ngày công bố nên không dùng cho backtest cơ bản.
          </li>
          <li>
            Tin doanh nghiệp: CafeF theo mã và RSS CafeF, VnExpress; độ phủ một
            phần.
          </li>
          <li>
            Rổ VN30: lưu trong tệp cấu hình kèm kỳ xem xét và ngày hiệu lực; xem
            ghi chú nguồn ở chip VN30 tại{" "}
            <Link href="/thi-truong?universe=VN30">trang Khám phá</Link>.
          </li>
          <li>
            Giá lịch sử SSI có dấu hiệu đã điều chỉnh theo quyền: quanh các đợt
            phát hành cổ phiếu thưởng lớn (ví dụ VCB năm 2025) không có phiên nào
            vượt biên độ sàn. Vì vậy bội số lịch sử dùng giá đã điều chỉnh × số cổ
            phiếu hiện tại là nhất quán. SSI chưa xác nhận chính thức điều này;
            khi gặp phiên vượt biên độ, Linvest vẫn gắn cảnh báo.
          </li>
        </ul>
      </Panel>
    </div>
  );
}
