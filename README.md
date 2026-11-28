# Linvest

**KNOWLEDGE & LOGIC INVEST**

Bản nền đầu tiên của sản phẩm riêng, sử dụng BCTC năm và kết quả tỷ số xuất từ arminer. Web không cần Studio cũ, LLM hoặc key SSI để xem dữ liệu tài chính.

## Đã có

- Dashboard kho dữ liệu thật và biểu đồ tài chính, danh mục tìm kiếm không dấu/lọc sàn/ngành/phân trang.
- Hồ sơ cổ phiếu, ba BCTC năm, tỷ số có công thức, trung bình/trung vị peer cùng kỳ và xuất Excel `.xlsx`.
- PostgreSQL/Neon hoặc SQLite local; migration Alembic, import có checksum và active dataset, chạy lại không trùng.
- CLI thu RSS, lọc cửa sổ 30 ngày; hiện **partial coverage**, chưa phải công cụ tìm đủ lịch sử 30 ngày.
- SSI v3 REST: VN-Index, độ rộng và lịch sử giá ngày, cache/retry xác thực, form cấu hình key local tại `/nguon`. Chưa phải stream WebSocket.
- Giao diện responsive, URL tab/filter, trạng thái nguồn và bản in trình duyệt.
- Báo cáo nghiên cứu `/report/{ticker}`: 3–6 năm BCTC, đối chiếu VN-Index/ngành, kịch bản P/E/P/B do bạn nhập, tin 30 ngày, kiểm tra và nhật ký nguồn; lưu bản chụp và tải PDF qua Chromium riêng.
- Chỉ báo kỹ thuật ngày: SMA20/50/200, RSI14, MACD, ATR14, Bollinger và khối lượng tương đối.

## Chưa có trong bản nền

SSI WebSocket, backtest, scheduler/job queue, dữ liệu vĩ mô và nhận định AI chưa triển khai. Các tab liên quan ghi rõ trạng thái; không có giá hoặc nhận định giả. Chưa có URL triển khai web công khai. Xem [tiến độ](docs/progress.md) và [kế hoạch](IMPLEMENTATION_PLAN.md).

Phần đối chiếu PDF mẫu và hướng dẫn dùng thử nằm trong [sample-report-review.md](docs/sample-report-review.md). Để tải PDF trực tiếp, xem [report-deployment.md](docs/report-deployment.md), chạy thêm `npm.cmd run dev:pdf` sau khi cài dependency tại `apps/pdf-renderer`.

## Chạy trên Windows (không cần Docker)

Yêu cầu Node ≥22, Python ≥3.11; Docker target dùng Python 3.12. Luôn chạy lệnh từ đúng thư mục bên dưới. PowerShell có thể dùng `npm.cmd` nếu policy chặn `npm.ps1`.

```powershell
# Từ project/
npm.cmd ci
npm.cmd --prefix apps/web ci
# Nếu chưa có apps/web/.env.local:
Copy-Item apps/web/.env.example apps/web/.env.local
python -m venv services/backend/.venv
services/backend/.venv/Scripts/python.exe -m pip install uv
services/backend/.venv/Scripts/uv.exe sync --project services/backend --extra dev --frozen
```

Backend đọc `project/.env.local` (do Neon pull) rồi `services/backend/.env`; biến môi trường process có ưu tiên cao nhất. Không có URL thì mặc định SQLite tại `project/data/platform.sqlite3`. Nếu muốn local dù đã link Neon, đặt `DATABASE_URL=sqlite:///local.db` trong `services/backend/.env` và để `DIRECT_DATABASE_URL=sqlite:///local.db` để migration cũng vào local. Không commit file này.

```powershell
# Từ services/backend/
.venv/Scripts/python.exe -m alembic upgrade head

# Từ project/: chuẩn bị bundle độc lập, không import runtime arminer
services/backend/.venv/Scripts/python.exe tools/arminer-export/export_bundle.py --source ../vn-annual-report-miner --output data/incoming/arminer --start-year 2020

# Từ services/backend/
.venv/Scripts/python.exe -m stock_platform.runtime.cli import ../../data/incoming/arminer --dry-run
.venv/Scripts/python.exe -m stock_platform.runtime.cli import ../../data/incoming/arminer
.venv/Scripts/python.exe -m uvicorn stock_platform.api.main:app --host 127.0.0.1 --port 8100

# Terminal khác, từ project/
npm.cmd run dev:web
```

Mở http://127.0.0.1:3000. API docs: http://127.0.0.1:8100/docs. Cổng 8100 tránh xung đột với Studio cũ đang dùng 8000; cấu hình Docker local vẫn dùng cổng 8000 riêng. Bundle mặc định lấy từ 2020; đổi `--start-year 2004` khi muốn nhập toàn bộ các năm có sẵn. File nguồn có giá trị 0 được giữ, chỉ tiêu xung đột bị loại và thống kê trong manifest. ROA/ROE theo công thức gốc của arminer, không mặc định dùng mẫu số bình quân.

Import diễn ra trong một transaction: dataset mới chỉ active khi thành công. Chạy lại bundle có cùng checksum kích hoạt lại dataset cũ. Gói đã nhập không cần tồn tại ở máy phục vụ API. Chưa có cơ chế resume theo checkpoint giữa chừng; lỗi sẽ rollback transaction.

## Thu tin RSS (không cần LLM)

```powershell
# services/backend/
.venv/Scripts/python.exe -m stock_platform.runtime.cli sync-news FPT
```

Nguồn hiện tại: RSS CafeF chứng khoán và VnExpress kinh doanh. Giữ ngày bài thật, URL, mã được nhắc trong tiêu đề/mô tả. RSS chỉ chứa bài mới nhất nên UI luôn ghi phạm vi partial, kể cả khi không có bài phù hợp. Chưa chạy scraper backfill IR hoặc scheduler 30 phút; không nên diễn giải “0 bài” là không có tin.

## Kiểm tra

```powershell
# project/
npm.cmd run build
npm.cmd run typecheck
# services/backend/
.venv/Scripts/python.exe -m pytest -q
```

Test sử dụng database in-memory riêng, không ghi production. Các test có kiểm tra import rollback, checksum, idempotency, zero/null, đọc API và workbook thật, ranh giới thời gian tin tức và trùng mã/năm giữa sàn. Bridge loại toàn bộ mã/năm mơ hồ thay vì chọn tùy tiện một bản nguồn.

## Cấu hình SSI

Trên máy local mở `http://127.0.0.1:3000/nguon`, nhập **SSI API key** và **SSI API secret**, bấm **Lưu và kiểm tra SSI**. Chỉ lưu sau khi SSI xác thực và trả VN-Index hợp lệ; không trả key/token về browser. Có nút kiểm tra lại key hiện tại mà không cần nhập lại.

Key lưu trong `services/backend/.env` được Git bỏ qua, không điền vào `.env.example`. Có thể sửa hai biến `SSI_API_KEY`/`SSI_API_SECRET` trong file đó rồi restart backend. Không sao chép dòng DATABASE_URL mặc định SQLite từ file mẫu vào cấu hình Neon đang chạy.

Form lưu key chỉ chấp nhận backend development, địa chỉ loopback và Origin local được cho phép. Production đặt `APP_ENV=production`, cấu hình key qua secret môi trường, không cho khách thay key chung. Các container nhận hai biến qua env Compose.

VN-Index làm mới qua REST mỗi 30 giây khi tab hiển thị; lịch sử ngày mỗi 60 giây, backend cache tương ứng. Phiên cuối khác thời điểm lấy dữ liệu. Chưa có tick-by-tick WebSocket; giá ngày SSI chưa được chứng minh basis điều chỉnh để dùng làm total-return backtest.

## Neon

Project đã liên kết theo yêu cầu của chủ sản phẩm. `neon init` tạo `neon.ts`, `.neon` và `.env.local`; không in connection string trong log hoặc đưa vào frontend.

```powershell
neon.cmd checkout dev-foundation
# migration + import + kiểm tra ở branch phát triển trước
neon.cmd checkout production
neon.cmd deploy
# từ services/backend/: migration, import gói đã xác minh
```

Branch dev tạo theo policy hiện tại có TTL 7 ngày. Production là branch dài hạn. Backend dùng psycopg qua pooled URL; migration ưu tiên `DATABASE_URL_UNPOOLED` hoặc `DIRECT_DATABASE_URL`. Đừng sửa connection string bằng tay khi đổi branch; Neon pull env vào `.env.local`. Process đang chạy cần restart sau khi đổi branch để đọc cấu hình mới.

## Deploy

Xem [deployment.md](docs/deployment.md). Có Dockerfile và Compose cho những thành phần **đã triển khai**, không thêm worker giả cho phần chưa làm. Máy hiện tại chưa có Docker nên image chưa được build/run tại đây; build Next.js và chạy backend đã được kiểm tra riêng. Không gọi Docker configuration là deployment đã xác minh.

## Tổ chức

- `apps/web`: UI theo feature, route mỏng, định dạng dùng chung.
- `services/backend`: API, nghiệp vụ, persistence, migration và CLI.
- `tools/arminer-export`: bridge chuẩn bị dữ liệu; không thuộc runtime production.
- `infra`: cấu hình chạy local/production; `docs`: thiết kế, deploy và tiến độ.

Nguồn: [arminer](https://github.com/Tumiqa/vn-annual-report-miner), [SSI docs](https://developers.ssi.com.vn/docs/api-reference). Các chỉ số nhập cần kiểm tra khả năng áp dụng theo loại doanh nghiệp trước khi đưa ra quyết định đầu tư.
