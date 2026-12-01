# Chạy và deploy chức năng báo cáo

## Local Windows

Giữ backend cổng 8100 và web cổng 3000 như cấu hình hiện tại. Cài Chrome rồi chạy thêm:

```powershell
npm.cmd --prefix apps/pdf-renderer ci
npm.cmd run dev:pdf
```

Renderer mặc định tìm Chrome ở `C:/Program Files/Google/Chrome/Application/chrome.exe`, hoặc nhận biến `CHROME_PATH`. Renderer đọc process environment, không tự đọc `.env`. Mẫu biến ở `apps/pdf-renderer/.env.example`. Dịch vụ chỉ bind loopback khi local; không gửi key SSI vào renderer.

Backend đọc ba biến tùy chọn: `PDF_RENDERER_URL=http://127.0.0.1:8101`, `REPORT_WEB_ORIGIN=http://127.0.0.1:3000`, `PDF_RENDERER_TOKEN`. Token có thể để trống khi tất cả đều local; production bắt buộc token giống nhau ở backend và renderer.

## Production

Frontend vẫn deploy Vercel. Backend và renderer chạy trên cùng host Docker/private network. Xem `infra/compose.production.yaml`. Ngoài các biến Neon/SSI hiện có, cung cấp:

- `REPORT_WEB_ORIGIN`: đúng HTTPS origin của web đã deploy.
- `PUBLIC_API_ORIGIN`: đúng origin trong `NEXT_PUBLIC_API_BASE_URL` lúc build web, không thêm path.
- `PDF_RENDERER_TOKEN`: chuỗi bí mật dài, dùng chung backend/renderer, không có prefix `NEXT_PUBLIC_`.

Compose đặt `PDF_RENDERER_URL=http://pdf:8101`, `INTERNAL_API_ORIGIN=http://api:8000`, không publish cổng renderer ra Internet. Khi xuất PDF, browser chỉ tải web theo origin cho phép và đọc đúng snapshot đang xuất. Renderer chuyển GET snapshot sang API private, nên không phụ thuộc browser trong container truy cập localhost của máy host.

Từ migration `0006`, các endpoint báo cáo lưu snapshot JSON và cache PDF trong bảng `report_snapshots`, dùng được qua nhiều instance API. Chạy `alembic upgrade head` trước khi cập nhật backend. Bản chụp hết hạn sau 24 giờ và được dọn theo lô khi tạo báo cáo mới. File snapshot cũ trên volume không tự nhập vào bảng mới; hãy tạo lại báo cáo. Hàm lưu file chỉ còn là lựa chọn cho công cụ gọi trực tiếp, không phải cách lưu của API.

Renderer xử lý một PDF tại một thời điểm, trả lỗi bận để tải lại. Backend trả 503 kèm hướng dẫn dùng In/Lưu PDF khi renderer lỗi. Giới hạn timeout phù hợp proxy: ít nhất 120 giây cho endpoint PDF. Renderer production từ chối khởi động khi thiếu token. Chromium trong container chạy không sandbox và không được publish port; chỉ dùng service private với nguồn dữ liệu/trang do ứng dụng kiểm soát.

Compose local cũng đã nối PDF service. Cần đặt `PDF_RENDERER_TOKEN` trước `docker compose`; mẫu local dùng Postgres riêng và cần import dữ liệu trước khi tạo báo cáo. Máy hiện tại chưa có Docker nên cấu hình container chưa được build/run, chỉ các process local và luồng PDF thật đã được kiểm tra.

## Demo chạy hoàn toàn trên Vercel

Web đã bổ sung route `POST /api/pdf-renderer/render`, dùng `puppeteer-core` và Chromium dành cho serverless. Không cần chạy thêm container PDF cho bản demo này. Cấu hình môi trường production:

- Web: `REPORT_WEB_ORIGIN=https://<web-domain>`, `PDF_RENDERER_TOKEN=<secret>`, `NEXT_PUBLIC_API_BASE_URL=https://<api-domain>`.
- API: `REPORT_WEB_ORIGIN=https://<web-domain>`, `PDF_RENDERER_URL=https://<web-domain>/api/pdf-renderer`, cùng `PDF_RENDERER_TOKEN`.

Token chỉ nằm phía server, không dùng prefix `NEXT_PUBLIC_`. Renderer chỉ mở URL snapshot đúng origin, không nhận URL tùy ý, và chỉ cho browser tải trang/report assets cùng snapshot đang xuất. Thiếu hoặc sai token sẽ bị từ chối trước khi mở Chromium. Backend giải phóng connection database trong lúc chờ render, rồi lưu cache PDF vào Neon. Giới hạn file 4 MiB; lần đầu có thể mất vài chục giây. Đã kiểm tra trên Vercel bằng PDF VCB 8 trang và tải từ nút trên web. Xem [bản demo](vercel-demo.md).

## API báo cáo

- `POST /api/v1/stocks/{ticker}/report`: JSON `years` 3–6, tùy chọn `pe_bear/base/bull`, `pb_bear/base/bull`.
- `GET /api/v1/reports/{id}`: bản chụp tồn tại 24 giờ; 404 nếu không có, 410 nếu hết hạn.
- `GET /api/v1/reports/{id}/pdf`: PDF từ đúng bản chụp, cache kết quả đến khi hết hạn.
- `GET /api/v1/stocks/{ticker}/technical`: chỉ báo từ tối đa 400 ngày lịch SSI.

Tài liệu PDF dựa trên print CSS theo [Puppeteer Page.pdf](https://pptr.dev/api/puppeteer.page.pdf). Các nguồn số liệu tài chính và giới hạn được lưu trong từng bản báo cáo.
