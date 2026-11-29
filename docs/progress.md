# Tiến độ triển khai

## Giao diện thị trường — 29/11/2026

Đã thêm gợi ý tìm mã, heatmap ngành → mã và ba ô chỉ số VN/HNX/UPCoM chọn
biểu đồ lớn. Dữ liệu SSI thật; snapshot heatmap có 912 mã đủ điều kiện cùng
phiên. Migration thử trên nhánh Neon riêng, 31 test backend đạt; đã kiểm tra
Playwright và mobile. [Chi tiết](market-dashboard-review.md).

## Thu toàn danh mục — 29/11/2026

Đã hoàn tất 1.563/1.563 mã, không lỗi nguồn. Neon có 3.472 bản ghi tin trong
cửa sổ 30 ngày cho 987 mã; 576 mã chưa có bài phù hợp. Phiên đầu dừng sau
1.184 mã, đã thu tiếp 379 mã còn lại và kiểm tra độ phủ trong PostgreSQL.
Chi tiết tại [kết quả toàn danh mục](news-all-stocks-20261129.md).

## Thu tin song song — 29/11/2026

Đã thêm 4 worker mặc định (giới hạn 1–8), RSS dùng chung và tùy chọn lấy 100
mã đa ngành. Đo thật cùng 100 mã: 1 worker 292,574 giây; 4 worker 75,993 giây,
nhanh hơn 3,85 lần. Hai lượt cùng 270 bản ghi, không lỗi nguồn; 26 test backend
đạt. Đã sửa nhận nhầm ticker trong thuộc tính HTML của RSS và bật lại lịch thu.
Xem [phương pháp và bằng chứng](news-parallel-benchmark.md).

## Sự kiện 30 ngày — 29/11/2026

Đã thêm thu CafeF theo mã, phân loại/gộp tin, lọc/tìm kiếm, trạng thái đồng bộ
và lịch Windows Task Scheduler trong đúng `project/`. Production có 243 bản
ghi tin cho 28 mã ngân hàng; VCB có 7. Build và 23 test backend đạt; đã kiểm
tra API thật, Playwright và xuất PDF. Xem [bằng chứng](news-review.md).

## Bản nền 0.1

Đã viết nền web/backend, gói xuất dữ liệu độc lập, schema/migration, import versioned, API tra cứu BCTC/ratios/peers, Excel và RSS partial. Next.js đã build production; các test backend chạy trên database test riêng.

### Kết quả kiểm chứng 29/11/2026

| Kiểm tra | Kết quả |
|---|---|
| Neon init/deploy | Liên kết project do chủ sản phẩm cung cấp; cấu hình Postgres khớp policy |
| Branch thử nghiệm | `dev-foundation`: migration và import đã thành công trước production |
| Branch production | Migration `0001`, 1.563 mã danh mục, 8.816 bản ghi tài chính FY2020–FY2025 |
| Nguồn chồng lấn | Phát hiện 92 mã/năm có bản nguồn khác nhau giữa các sàn; loại cả hai bản mơ hồ; giữ zero hợp lệ |
| Dataset đang phục vụ | `eab341f56a009d2b5a8f604fc4201e2e5c43aeda55d46d0f25b8bbe080ae89e4` |
| Root build | `npm run build`: thành công với Next.js 16.4.6, TypeScript và 7 route |
| Backend | `pytest -q`: 8 passed sau `uv sync --frozen --extra dev`; Ruff F checks passed |
| API production DB | health, ready, market, FPT overview/financials/peers/news đều HTTP 200; driver PostgreSQL, branch production |
| Excel | HTTP 200, 34.160 bytes ở lần kiểm tra, workbook mở được 5 sheet |
| RSS FPT | CafeF và VnExpress truy cập được, tìm 1 bài trong cửa sổ; trạng thái partial, không tuyên bố đủ 30 ngày |
| Browser | Trang tổng quan, hồ sơ/BCTC, bộ lọc và tab tin mở được; mobile 390px không tràn toàn trang; bảng cuộn trong vùng riêng |

Preview local: `http://127.0.0.1:3000`; API: `http://127.0.0.1:8100`. Đây là tiến trình trên máy hiện tại, không phải deployment web công khai. [Ảnh dashboard](assets/dashboard.png).

Số liệu trên là kết quả kiểm chứng bản nền; số mã có một bản ghi không chứng minh đủ ba báo cáo hoặc tất cả chỉ tiêu. Không dùng dữ liệu này để công bố nhận định đầu tư đã kiểm chứng.

## Cập nhật SSI REST — 29/11/2026

- Đã xác thực key SSI v3 và gọi read-only Market Data thành công; key nằm trong file backend `.env` bị Git bỏ qua, không nằm trong file mẫu.
- VN-Index trả 1.653,90 điểm, phiên 27/11/2026; lịch sử trong cửa sổ 120 ngày trả 81 nến ngày cho cả VN-Index và FPT.
- Có biểu đồ VN-Index trên trang chủ và giá SSI trong hồ sơ; nhãn phân biệt REST định kỳ với WebSocket.
- Trang `/nguon` có form nhập key/secret (password field, không điền lại key đã lưu), nút xác thực/lưu và nút kiểm tra key hiện tại. Production không mở endpoint thay key cho khách.
- Backend: 14 test đạt; kiểm tra bảo vệ key, origin/production, phân trang, auth cache và dữ liệu stale. Build frontend production đạt.
- Endpoint `data/ohlc` trả HTTP 400 trong lần thử thực tế; lịch sử hiện dùng `data/securitiesSummary` đã kiểm tra thành công. Không tuyên bố endpoint lỗi đã được tích hợp hoạt động.

## Báo cáo theo mẫu PDF — 29/11/2026

- Đọc đủ 7 trang `sample_report.pdf`, lưu đối chiếu chức năng tại [sample-report-review.md](sample-report-review.md).
- Thêm trang báo cáo riêng, tùy chọn 3–6 năm, kịch bản P/E/P/B, biểu đồ cổ phiếu và VN-Index quy đổi 100, bảng ngành, tin từ kho 30 ngày, ánh xạ và PASS/WARN/SKIP.
- Có chỉ báo SMA/RSI/MACD/ATR/Bollinger/khối lượng; dùng chung trên tab Kỹ thuật và báo cáo.
- PDF server Chromium riêng, bản chụp có thời hạn 24 giờ, API tải PDF và phương án In/Lưu PDF; cấu hình service/volume/token cho Docker. Luồng local đã xuất PDF thật, Docker chưa chạy.
- Backend 20 tests đạt, Ruff F đạt; renderer policy test và Node syntax check đạt; frontend production build đạt. Đã kiểm tra report ở desktop và 390px, tạo kịch bản tùy chọn, tải PDF A4 có văn bản tiếng Việt.

## Chưa triển khai

Cập nhật thương hiệu: **Linvest — KNOWLEDGE & LOGIC INVEST**. Đã đồng bộ UI, metadata, API, Excel/PDF, tài liệu, package/CLI và Compose; tìm kiếm chuyển sang cột trái desktop, giữ dễ dùng trên mobile. CLI hiện tại: `linvest`. Tên project Compose mới là `linvest-local` / `linvest-production`; các volume của project Compose cũ vẫn do Docker giữ riêng, không có lệnh xóa hoặc đổi database Neon.

- WebSocket SSI và Redis live relay; giá lịch sử hiện đã có qua REST.
- Backtest, Ichimoku và xác minh chuỗi giá điều chỉnh.
- Job queue/scheduler, backfill lịch sử tin đủ 30 ngày và IR.
- Vĩ mô tự động, LLM BYOK, sinh DTO từ OpenAPI.
- Docker image smoke test, HTTPS domain và deploy Vercel/backend công khai.

Đây là các phần tiếp theo theo kế hoạch, không có nút giả gọi tính năng chưa tồn tại.
