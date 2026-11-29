# Kiểm chứng sự kiện 30 ngày — 29/11/2026

Triển khai tại `C:/Users/Admin/Desktop/anual/project`, Next.js + FastAPI +
SQLAlchemy/Alembic; Neon project `misty-shape-71435982`.

## Database và nguồn

- Migration 0002 thử trên nhánh `news-events-20261129` trước production.
  Nhánh thử hết hạn 01/12/2026; cấu hình local không đổi sang nhánh thử.
- Nhánh thử: migration chạy lại đạt; VCB lần đầu thêm 7, lần hai cập nhật 7,
  tổng không đổi. FastAPI trả 7 nhóm VCB.
- Production chạy 28 ngân hàng từ active dataset: 243 bản ghi tin theo mã;
  tổng bảng 244 gồm 1 tin FPT đã có. Không có cặp ticker/URL trùng. Một bài
  liên quan nhiều mã có thể có nhiều bản ghi, không coi đây là số bài độc lập.
- STB lượt đầu CafeF timeout; chạy lại thành công, thêm 8, lượt cuối `ok`.
  CTG bỏ qua 1 bài không đủ điều kiện. Mã không tìm được bài vẫn giữ độ phủ partial.
- Cửa sổ hôm nay và 29 ngày trước theo giờ Việt Nam; ngày 29/11/2026 bắt đầu
  từ 00:00 31/10/2026 UTC+7. Timestamp lưu UTC như schema cũ.
- Đọc ngày trên trang bài gốc, không lấy ngày thu hoặc tin liên quan bên dưới.
  VCB đã đối chiếu 5 bài đầu: giao dịch phó tổng giám đốc (27/11 12:39), thông
  báo Nguyễn Thị Hồng Vân (27/11 10:59), giá cổ phiếu doanh nghiệp đầu ngành
  (19/11 08:40), định giá Vietcombank (19/11 00:01), tín dụng VCBNeo (18/11 18:00).
  Tất cả năm 2026, giờ Việt Nam; URL gốc lưu trong bảng và trả qua API.

## Kiểm tra

- 23 test backend đạt: ngày thiếu/tương lai, biên ngày lịch, nhận diện mã,
  gộp không lẫn số liệu, dry-run không ghi, chạy lại không trùng, lỗi giữ lịch
  sử/lần thành công cũ, API filter và validation.
- Ruff module tin/CLI/migration/test mới, TypeScript và build Next.js đạt.
- Smoke API thật: health, ready, market, FPT overview/financials/peers/news,
  Excel đều 200; Excel mở được 5 sheet.
- Playwright: VCB 7 nhóm; lọc tăng vốn còn 1; tìm không khớp về 0 rồi phục hồi
  7. ABB phân trang 10 xuống 3. Giả lập API tin lỗi 503 vẫn giữ hồ sơ, thử lại
  đọc được tin. Không tràn ngang ở 390px/1440px; nhãn tiếng Việt đúng.
- Tạo báo cáo VCB trả 7 nhóm, trang report hiển thị đủ 7. Chromium tạo PDF
  193.860 bytes ở `data/news-vcb-review.pdf` (local, không commit).
  Chưa nghiệm thu trực quan toàn bộ trang PDF và deployment công khai.

## Vận hành và giới hạn

Task `Linvest-News` được cài từ đúng project, lịch 07:00, 12:00, 17:00.
Chưa chứng minh lượt tự kích hoạt đúng giờ; lượt kiểm chứng là CLI thật.
Laptop phải bật, có mạng và tài khoản cài task đăng nhập. Task cũ
`MachVon-News` ở package1 giữ Disabled. Web/API kiểm tra được dừng sau khi xong.

Phân loại/gộp theo từ khóa và độ giống tiêu đề, chưa nhận diện ngữ nghĩa.
Mô tả lấy từ nguồn, không dùng AI và không tự tạo tín hiệu mua/bán. Nguồn có
độ phủ partial; kết quả trống không khẳng định doanh nghiệp không có sự kiện.
