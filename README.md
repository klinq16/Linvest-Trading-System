# Linvest

**KNOWLEDGE & LOGIC INVEST**

Bản nền đầu tiên của sản phẩm riêng, sử dụng BCTC năm và kết quả tỷ số xuất từ arminer. Web không cần Studio cũ, LLM hoặc key SSI để xem dữ liệu tài chính.

## Đã có

- So sánh hiệu suất VN/HNX/UPCoM trên trang chủ, chuẩn hóa về 100 tại cùng phiên đầu; chọn kỳ, tooltip, bật/tắt đường và bảng số liệu. Chỉ dùng giao các phiên có đủ dữ liệu, không nội suy.

- Tab Chỉ số tài chính có tìm nhanh theo tên, mã, nhóm và công thức, hỗ trợ không dấu; hiện số kết quả và nút xóa bộ lọc.

- Ô tìm mã có gợi ý theo mã/tên (không dấu), ưu tiên mã khớp và mã bắt đầu bằng từ đang gõ; chọn bằng chuột hoặc phím ↑/↓, Enter, Escape.
- Trang chủ có ba biểu đồ nhỏ VN-Index, HNX-Index, UPCoM-Index; chọn ô để đổi biểu đồ lớn, lọc 1 tuần/1/3/6 tháng/1 năm theo ngày lịch từ phiên cuối.
- Bản đồ nhiệt ngành → cổ phiếu: diện tích theo vốn hóa niêm yết ước tính, màu theo hiệu suất giá 1 phiên/30/90 ngày; tooltip, bảng xếp hạng và điều hướng tới hồ sơ mã. Ghi rõ độ phủ và cơ sở giá.

- Dashboard kho dữ liệu thật và biểu đồ tài chính, danh mục tìm kiếm không dấu/lọc sàn/ngành/phân trang.
- Hồ sơ cổ phiếu, ba BCTC năm, tỷ số có công thức, trung bình/trung vị peer cùng kỳ và xuất Excel `.xlsx`.
- PostgreSQL/Neon hoặc SQLite local; migration Alembic, import có checksum và active dataset, chạy lại không trùng.
- CLI thu CafeF theo mã và RSS bổ sung, lọc 30 ngày lịch; phân loại/gộp tin, tìm kiếm và lịch Windows, giữ **partial coverage**.
- SSI v3 REST: VN-Index, độ rộng và lịch sử giá ngày, cache/retry xác thực, form cấu hình key local tại `/nguon`. Chưa phải stream WebSocket.
- Giao diện responsive, URL tab/filter, trạng thái nguồn và bản in trình duyệt.
- Báo cáo nghiên cứu `/report/{ticker}`: 3–6 năm BCTC, đối chiếu VN-Index/ngành, kịch bản P/E/P/B do bạn nhập, tin 30 ngày, kiểm tra và nhật ký nguồn; lưu bản chụp và tải PDF qua Chromium riêng.
- Chỉ báo kỹ thuật ngày: SMA20/50/200, RSI14, MACD, ATR14, Bollinger và khối lượng tương đối.

## Chưa có trong bản nền

SSI WebSocket, backtest, job queue, dữ liệu vĩ mô và nhận định AI chưa triển khai. Các tab liên quan ghi rõ trạng thái; không có giá hoặc nhận định giả. Chưa có URL triển khai web công khai. Xem [tiến độ](docs/progress.md) và [kế hoạch](IMPLEMENTATION_PLAN.md).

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

## Thu sự kiện 30 ngày

Từ `services/backend/`:

```powershell
.venv/Scripts/python.exe -m alembic upgrade head
.venv/Scripts/python.exe -m stock_platform.runtime.cli sync-news VCB --dry-run
.venv/Scripts/python.exe -m stock_platform.runtime.cli sync-news VCB --days 30
.venv/Scripts/python.exe -m stock_platform.runtime.cli sync-news --all-banks
.venv/Scripts/python.exe -m stock_platform.runtime.cli sync-news --all-stocks --limit 100 --workers 4 --benchmark-file ../../data/news-benchmark-100-parallel.json
```

Nguồn chính: danh sách tin doanh nghiệp CafeF có phân trang theo mã; bổ sung RSS
CafeF chứng khoán và VnExpress kinh doanh. Tin CafeF cần ngày công bố trên bài
gốc và mã/tên doanh nghiệp trong nội dung. Mô tả lấy từ nguồn, tối đa 350 ký tự,
không dùng AI. Giữ độ phủ **partial**, không cam kết tìm đủ mọi tin thị trường.

`--days` nhận 1–90, mặc định hôm nay và 29 ngày trước theo giờ Việt Nam.
`--dry-run` không ghi database; `--all-banks` chọn ngân hàng trong active dataset.
`--tickers VCB,FPT,HPG` chạy một danh sách mã cụ thể (loại trùng, chuẩn hóa viết
hoa); có thể dùng để chạy tiếp các mã còn lại sau khi đối chiếu log của lượt bị ngắt.
`--all-stocks` chọn toàn bộ mã của active dataset. Khi kết hợp `--limit`, danh
sách được lấy luân phiên theo ngành với seed cố định để tránh chỉ lấy các mã
đầu bảng chữ cái. Bỏ `--limit` để chạy hết danh mục. Giới hạn này không phải
checkpoint: chạy lại cùng dataset sẽ chọn cùng nhóm, chưa tự chuyển nhóm sau.
`--workers` nhận 1–8, mặc định 4 mã đồng thời; mỗi mã dùng HTTP client và
database session riêng. RSS được tải một lần cho mỗi nguồn trong cả đợt,
lỗi một mã không dừng các mã còn lại. `--workers 1` dùng để đo đối chứng tuần tự.
`--benchmark-file` lưu thời gian thực, tốc độ, số bài, lỗi nguồn và kết quả
từng mã; thời gian bao gồm đọc database, khóa batch, RSS và ghi kết quả vào Neon.
Phương pháp và số đo thực tế: [benchmark 100 mã](docs/news-parallel-benchmark.md).
Chạy lại upsert cùng mã/URL và giữ lịch sử. Có phân loại cổ tức, tăng vốn, cổ
đông/nội bộ, nhân sự, kết quả kinh doanh và khác. Gộp tiêu đề gần trùng trong
3 ngày khi các con số khớp; chưa nhận biết mọi bài cùng sự kiện.

API `/api/v1/stocks/{ticker}/news` hỗ trợ `days`, `page`, `category`, `q`.
`items` là nhóm sự kiện có `articles`, `summary`, `category`; bổ sung
`article_count`, `last_success_at`, `sync_status`, `last_run`. `total` đếm nhóm
phù hợp, mỗi trang 10 nhóm. Các trường cũ vẫn có. Tham số sai trả 422 theo
FastAPI, mã không tồn tại trả 404. Báo cáo dùng cùng cửa sổ/gộp tin và chụp tối đa
10 nhóm khi tạo; bộ lọc tab tin không sửa các bản báo cáo đã lưu.

Từ `project/`, cài lịch Windows:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install-news-task.ps1
Get-ScheduledTask -TaskName Linvest-News
Disable-ScheduledTask -TaskName Linvest-News
```

Task chạy 07:00, 12:00, 17:00 khi Windows đặt múi giờ Việt Nam, chạy bù khi lỡ
lịch và không chồng lượt. Laptop cần bật, có mạng và tài khoản cài task đã đăng
nhập. Runner dùng Python trong `services/backend/.venv`, thư mục làm việc backend.
Log tại `data/logs/news-YYYYMMDD.log`; PostgreSQL dùng advisory lock cho batch,
SQLite dùng khóa file. Laptop tắt thì web vẫn đọc tin đã lưu.
Lỗi thu giữ dữ liệu và thời điểm thành công cũ. Tin chỉ cung cấp bối cảnh.
Xem bằng chứng tại [news-review.md](docs/news-review.md).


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

### Bản đồ nhiệt và ba chỉ số

Migration mới: từ `services/backend/`, chạy `.venv/Scripts/python.exe -m alembic upgrade head`.
Để cập nhật bản đồ nhiệt, chạy `.venv/Scripts/python.exe -u -m stock_platform.runtime.cli sync-market`.
Bộ thu lấy danh mục active dataset, `listedShare` từ SSI securitiesByBoard và khoảng 100 ngày giá;
4 worker sở hữu client riêng, web chỉ đọc snapshot đã lưu trong bảng `market_snapshots`.
Không gọi từng mã khi người dùng mở trang chủ. Chỉ vẽ các mã có giá cùng phiên và listedShare dương;
ô xám giữ nghĩa thiếu đầu vào, không đổi thành hiệu suất 0%.

Vốn hóa niêm yết **ước tính** = giá đóng cửa × số cổ phiếu niêm yết hiện tại;
không mặc định đồng nhất với vốn hóa theo cổ phiếu đang lưu hành/free float.
Hiệu suất giá chưa xác minh điều chỉnh quyền; màu ngành là trung vị các mã đủ cùng kỳ,
không phải lợi suất danh mục theo trọng số vốn hóa. Nguồn/kỳ/số mã luôn hiển thị trên bản đồ.

API mới: `/api/v1/market/heatmap?period=1d|1m|3m`, `/api/v1/indices/{symbol}/summary`
và `/api/v1/indices/{symbol}/prices?days=365`, với VNINDEX/HNXINDEX/UPCOMINDEX.
Đường dẫn VNINDEX cũ vẫn hoạt động. Lịch sử được chia cửa sổ tối đa 90 ngày để giảm
chồng lặp/thiếu phiên khi nguồn phân trang khoảng dài; không nội suy nến thiếu.

Cài lịch từ `project/`: `powershell -ExecutionPolicy Bypass -File scripts/install-market-task.ps1`.
Task `Linvest-Market` chạy 16:30 giờ Việt Nam, dùng venv backend; log ở `data/logs/market-YYYYMMDD.log`.
Laptop cần bật, có mạng và tài khoản cài task đăng nhập; web vẫn đọc snapshot khi máy thu tắt.
Lần kiểm chứng hiện có 912/1.563 mã đủ dữ liệu vẽ bản đồ, phiên 27/11/2026.
Xem [kiểm chứng giao diện thị trường](docs/market-dashboard-review.md).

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

Tab Kỹ thuật có [biểu đồ nến tương tác](docs/technical-candlestick.md), khối lượng và bộ chọn EMA/SMA (mặc định EMA29, EMA50). Có thể thêm chu kỳ 2–250 phiên; chỉ báo dạng bảng vẫn mở được bên dưới biểu đồ.

Xem [deployment.md](docs/deployment.md). Có Dockerfile và Compose cho những thành phần **đã triển khai**, không thêm worker giả cho phần chưa làm. Máy hiện tại chưa có Docker nên image chưa được build/run tại đây; build Next.js và chạy backend đã được kiểm tra riêng. Không gọi Docker configuration là deployment đã xác minh.

## Tổ chức

- `apps/web`: UI theo feature, route mỏng, định dạng dùng chung.
- `services/backend`: API, nghiệp vụ, persistence, migration và CLI.
- `tools/arminer-export`: bridge chuẩn bị dữ liệu; không thuộc runtime production.
- `infra`: cấu hình chạy local/production; `docs`: thiết kế, deploy và tiến độ.

Nguồn: [arminer](https://github.com/Tumiqa/vn-annual-report-miner), [SSI docs](https://developers.ssi.com.vn/docs/api-reference). Các chỉ số nhập cần kiểm tra khả năng áp dụng theo loại doanh nghiệp trước khi đưa ra quyết định đầu tư.
