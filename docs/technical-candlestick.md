# Biểu đồ nến ngày

Tab Kỹ thuật hiển thị nến OHLC và khối lượng SSI. API `/api/v1/stocks/{ticker}/technical` trả thêm `bars` cùng nguồn, cơ sở giá và trạng thái cache; giữ nguyên các chỉ báo dùng trong báo cáo PDF.

- Mặc định bật EMA29 và EMA50. Bộ chọn góc phải có EMA20/29/50/100/200 và SMA20/50/200, thêm EMA/SMA tùy chỉnh từ 2 đến 250 phiên, hoặc ẩn tất cả.
- Kéo để di chuyển, cuộn/chụm để thu phóng. Crosshair hiển thị ngày, OHLC, khối lượng và giá trị đường tại phiên đó. Các nút 1T/3T/6T/1N/Tất cả thay đổi vùng nhìn; bật/tắt đường giữ nguyên vùng đang xem.
- EMA khởi tạo bằng SMA của N phiên đầu rồi dùng hệ số 2/(N+1). Tính trên toàn bộ lịch sử tải được, không tính lại từ đầu vùng đang xem. Không hiển thị giá trị trước khi đủ N phiên.
- Không suy diễn OHLC thiếu từ giá đóng cửa. Nến sai/thiếu OHLC bị bỏ qua và ghi rõ số phiên; EMA/SMA vẫn dùng chuỗi đóng cửa. Cần đọc cơ sở điều chỉnh giá và cảnh báo cache trước khi sử dụng.
- Chỉ báo dạng bảng và nhận xét vẫn mở được qua “Xem chỉ báo và nhận xét”.

Thư viện biểu đồ: TradingView Lightweight Charts™; Copyright (с) 2025 TradingView, Inc. https://www.tradingview.com/ — Apache 2.0, thông báo ghi trên giao diện.

Kiểm thử tính đường và OHLC: `node --test apps/web/tests/technical-chart.test.cjs`. Kiểm thử API/backend: `services/backend/.venv/Scripts/python.exe -m pytest services/backend/tests -q`. Build: `npm run build`.

Kiểm tra local ngày 30/11/2026: production build đạt, 32 kiểm thử backend và 5 kiểm thử đường/OHLC đạt. Playwright mở VCB bằng dữ liệu SSI, thêm EMA20 và EMA37, đổi 1T, kéo/zoom và đọc OHLC/khối lượng/EMA tại phiên 19/11/2026 thành công. Menu ở viewport 390px nằm trong trang, không tràn ngang. Chưa nghiệm thu Vercel Preview.

Ruff trên hai file Python còn báo các vấn đề có sẵn: thứ tự import, cách dùng `Depends` ở tham số mặc định và `timezone.utc`; chưa thay đổi các phần ngoài phạm vi này.
