# Kiểm tra UI bản nền

Đã dùng `frontend-design` cho định hướng trong `design.md`, đọc guideline đi kèm `web-design-guidelines` và kiểm tra source của các màn hình đã triển khai. Đây chưa phải chứng nhận accessibility đầy đủ.

## Các điểm đã xử lý

- Điều hướng dùng Link/anchor; action dùng button; ô tìm kiếm và select có label; icon mở hồ sơ có accessible name.
- Có skip link, focus-visible và trạng thái lỗi/loading; không khóa zoom, chặn paste hay tự bắt phím đang nhập.
- Giảm motion theo prefers-reduced-motion; số/dates dùng Intl; biểu đồ có mô tả và bảng số liệu tương đương.
- Giữ trạng thái tab/filter/page trong URL. Bảng có vùng overflow riêng; kiểm tra mobile 390px không làm tràn toàn trang.
- Tăng cỡ chữ metadata và độ đậm màu chữ so với lượt thiết kế đầu, bổ sung icon ứng dụng thay favicon lỗi 404.
- Tách Financials, Ratios, PeerComparison và NewsList khỏi file hồ sơ để dễ đọc và bảo trì.

## Giới hạn kiểm tra

Chưa thử đầy đủ trình đọc màn hình hoặc mọi browser; chưa có dark mode, realtime và dialog BYOK để review. Không tính các phần này là đã pass từ checklist của bản nền.

## Báo cáo và kỹ thuật — 29/11/2026

Đọc lại `web-design-guidelines/references/command.md`, review các file báo cáo/kỹ thuật và kiểm tra bằng Playwright.

- `apps/web/src/features/reports/report-page.tsx`: label bao input, name/autocomplete/inputMode, button disabled khi chạy, thông báo aria-live, lỗi có role alert và focus, bản chụp trong URL, link quay về cổ phiếu.
- `apps/web/src/features/reports/document.tsx`: h1/h2/h3 trong tài liệu, bảng dùng th/thead, trạng thái kiểm tra có chữ PASS/WARN/SKIP ngoài màu, nguồn/ngày và dữ liệu thiếu hiện rõ.
- `apps/web/src/features/reports/comparison-chart.tsx`: SVG có nhãn mô tả, chú giải và ngày/gốc so sánh, không animation khi in.
- `apps/web/src/features/reports/report.css`: focus-visible, bảng cuộn riêng trên mobile, số tabular, A4 print CSS, lặp thead, tránh tách dòng bảng.
- `apps/web/src/features/technicals/panel.css`: tách style dùng chung để tab Kỹ thuật vẫn có layout khi mở trực tiếp từ URL.
- Đã sửa header bảng so sánh ngành thiếu cột mã đang xem.
- Playwright: chiều rộng 390px không tràn toàn trang; mở trực tiếp tab Kỹ thuật thấy đủ 12 chỉ báo; tạo mặc định, tạo P/B và lỗi thiếu kịch bản đều hoạt động. Lượt tải hợp lệ cuối không có console error.
- PDF cuối: 8 trang A4, 416.304 bytes, 12.626 ký tự đọc lại được; không có trang trắng; đã xem ảnh các trang để kiểm tra bảng, font và footer.

Kiểm tra này chưa thay thế đánh giá bằng screen reader hoặc thử đầy đủ mọi mẫu doanh nghiệp.

## Thương hiệu và tìm kiếm — 29/11/2026

- Thương hiệu thống nhất **Linvest**, slogan **KNOWLEDGE & LOGIC INVEST**, logo L; metadata web, báo cáo PDF, Excel và API cùng dùng tên mới.
- Desktop đặt tìm kiếm ngay dưới logo bên trái; tablet/mobile đưa sang đầu thanh nội dung, căn trái. Có nhãn hiển thị, nền/viền tương phản, focus-within và nút có accessible name.
- Playwright: tìm FPT ở desktop và VCB ở mobile đều cập nhật đúng URL; 1440px/390px không tràn ngang. Ảnh đã cập nhật ở `assets/dashboard.png` và `assets/dashboard-mobile.png`.
- Production build đạt, backend 20 tests và Ruff F đạt, renderer test/syntax check đạt. CLI `linvest --help` chạy được.
- Đã xuất lại PDF thử: 8 trang, 416.167 bytes; có tên/slogan mới, không có tên thương hiệu cũ. Cache PDF dùng namespace mới để không trả file mang thương hiệu trước đây.
