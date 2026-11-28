# Triển khai bản nền

## Frontend Vercel

1. Đưa repository `project/` lên Git, không kèm `data`, `.env.local`, `.venv`, node_modules.
2. Chọn root directory `apps/web`, framework Next.js; dùng lockfile của thư mục này.
3. Đặt `NEXT_PUBLIC_API_BASE_URL=https://api.<domain>` trước khi build. Đây là public API origin, không phải database URL.
4. Build command `npm run build`; start do Vercel quản lý. Hiện chưa deploy Vercel từ workspace này.

## API container + Neon

Chuẩn bị `.env.production` bên ngoài Git gồm pooled `DATABASE_URL`, direct `DATABASE_URL_UNPOOLED` và `ALLOWED_ORIGINS=https://<web-domain>`. Chọn đúng branch trước khi lấy env. Chạy migration một lần với direct URL:

```sh
docker compose --env-file .env.production -f infra/compose.production.yaml build
docker compose --env-file .env.production -f infra/compose.production.yaml --profile tools run --rm migrate
docker compose --env-file .env.production -f infra/compose.production.yaml up -d api
```

Database đã có gói nhập thì API không cần bản raw. Nếu chưa, mount gói nhập đọc-only vào container chạy CLI một lần; không copy toàn bộ repo arminer hoặc secret vào image. Đặt reverse proxy HTTPS trước `127.0.0.1:8000`; API không tự cấp TLS. Không mở tài khoản/database connection ra browser.

## Local Docker

```sh
docker compose -f infra/compose.yaml up --build -d
# Sau khi chuẩn bị bundle vào data/incoming/arminer:
docker compose -f infra/compose.yaml exec api linvest import /data/incoming/arminer
```

Local dùng PostgreSQL riêng, password trong compose chỉ là mật khẩu local không công khai cổng DB. Không dùng compose local làm cấu hình production. `down` không xóa volume trừ khi chỉ định `-v` rõ ràng.

## Smoke test release

- `/health` HTTP 200; `/ready` HTTP 200 và có dataset.
- `/api/v1/market/overview` có số mã/kỳ, `/stocks/FPT/overview` có series thật.
- Tìm kiếm không dấu, lọc ngành và deep-link `?tab=financials` hoạt động.
- Tải Excel mở được ít nhất 5 sheet; không cần LLM.
- Browser chỉ gọi API HTTPS; không mixed-content/CORS error.
- Giữ image/dataset trước release để có thể quay lại; không tự chạy downgrade phá dữ liệu.

Chưa có scheduler/live worker trong bản nền. PDF service đã bổ sung; xem [report-deployment.md](report-deployment.md) để cấu hình origin, private token và volume. Docker chưa có trên máy thực hiện nên cần chạy image smoke test trên host có Docker trước khi gọi release này là đã kiểm chứng container.
