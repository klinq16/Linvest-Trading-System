# Linvest

**KNOWLEDGE & LOGIC INVEST**

Linvest là nền tảng nghiên cứu cổ phiếu Việt Nam, giúp bạn theo dõi thị trường, đọc báo cáo tài chính, so sánh doanh nghiệp và tạo báo cáo phân tích trong cùng một giao diện.

Từ tổng quan VN-Index đến số liệu của từng doanh nghiệp, Linvest hiển thị nguồn và kỳ dữ liệu để bạn có thể đối chiếu trước khi đưa ra quyết định.

> Phiên bản hiện tại chạy trên máy cá nhân hoặc hạ tầng bạn tự triển khai. Chưa có website công khai để sử dụng trực tiếp. Repository cung cấp mã nguồn; dữ liệu tài chính và thông tin truy cập nguồn dữ liệu cần được chuẩn bị riêng.

## Bạn có thể làm gì với Linvest?

| Nhu cầu | Tính năng |
| --- | --- |
| Theo dõi thị trường | Biểu đồ VN-Index, HNX-Index, UPCoM-Index; so sánh hiệu suất theo kỳ và xem bản đồ nhiệt ngành, cổ phiếu. |
| Tìm doanh nghiệp | Tìm theo mã hoặc tên có hỗ trợ không dấu; lọc theo sàn và ngành. |
| Phân tích tài chính | Xem bảng cân đối kế toán, kết quả kinh doanh, lưu chuyển tiền tệ và tỷ số tài chính theo năm; tra cứu công thức và so sánh doanh nghiệp cùng ngành. |
| Đọc diễn biến giá | Biểu đồ nến, khối lượng, đường EMA/SMA và các chỉ báo RSI, MACD, ATR, Bollinger. |
| Theo dõi tin doanh nghiệp | Đọc, tìm kiếm và lọc tin theo nhóm sự kiện; mở bài gốc để kiểm tra thông tin. |
| Tổng hợp nghiên cứu | Tạo báo cáo theo mã cổ phiếu, xem kịch bản định giá P/E, P/B do bạn nhập, lưu bản chụp và xuất Excel hoặc PDF. |
| Khuyến nghị cơ bản | Xem sáu mức xếp hạng, điểm thành phần, phương pháp định giá, ba kịch bản, thử giả định và lịch sử theo mã. |
| Nhận định tiếng Việt | AI OpenAI/Gemini tùy chọn diễn giải bằng chứng đã tính; khi không khả dụng, dùng nhận xét bằng quy tắc. |
| Backtest quy tắc toàn ngành | Xem kết quả từng mã, tổng hợp ngành và toàn danh mục; so sánh mua–giữ/VN-Index, công bố độ phủ và chi phí, không cần model ML. |

Thiết lập dữ liệu, migration, tác vụ cập nhật và AI: [Khuyến nghị cơ bản](docs/fundamental-recommendations.md). AI mặc định tắt; dữ liệu quý chưa có thì phân tích dùng BCTC năm FY và ghi rõ kỳ.

Backtest kỹ thuật đa ngành, dữ liệu đầu vào và tác vụ tính toán: [Backtest quy tắc toàn ngành](docs/market-rule-backtests.md). Đây là mô phỏng bộ quy tắc kỹ thuật, chưa phải backtest nhãn khuyến nghị cơ bản/giá mục tiêu.

## Cách sử dụng

Sau khi cài đặt và nhập dữ liệu:

1. Mở **Trang chủ** để xem chỉ số thị trường, so sánh hiệu suất và bản đồ nhiệt.
2. Nhập mã hoặc tên doanh nghiệp vào ô tìm kiếm, chẳng hạn `FPT` hoặc `VCB`.
3. Trong hồ sơ cổ phiếu, chuyển giữa báo cáo tài chính, chỉ số, kỹ thuật và tin tức để nghiên cứu doanh nghiệp.
4. Mở trang báo cáo `/report/FPT`, chọn giai đoạn phân tích và nhập các giả định định giá của bạn.
5. Xuất Excel để xử lý số liệu hoặc tải PDF để lưu và chia sẻ báo cáo. Tải PDF cần chạy thêm dịch vụ kết xuất bên dưới.

Số liệu hiển thị phụ thuộc vào bộ dữ liệu đã nhập và lần đồng bộ gần nhất. Kiểm tra nguồn, kỳ báo cáo và thời điểm cập nhật ngay trên giao diện.

## Cài đặt trên Windows

### Yêu cầu

- Git, Node.js từ phiên bản 22 và Python từ phiên bản 3.11.
- Bộ dữ liệu tài chính tương thích để tra cứu doanh nghiệp.
- Thông tin truy cập SSI API nếu muốn sử dụng dữ liệu giá và chỉ số từ SSI.
- Chrome hoặc Chromium nếu muốn xuất PDF.

Các lệnh dưới đây dùng PowerShell. SQLite được dùng cho cài đặt cá nhân; bạn cũng có thể cấu hình PostgreSQL khi triển khai trên máy chủ.

### 1. Tải mã nguồn và cài thư viện

```powershell
git clone https://github.com/klinq16/Linvest-Trading-System.git
cd Linvest-Trading-System

npm.cmd ci
npm.cmd --prefix apps/web ci
Copy-Item apps/web/.env.example apps/web/.env.local
Copy-Item services/backend/.env.example services/backend/.env

python -m venv services/backend/.venv
services/backend/.venv/Scripts/python.exe -m pip install -e "./services/backend[dev]"
```

Với cài đặt mới, các file mẫu đã cấu hình web ở cổng `3000`, API ở cổng `8100` và database SQLite cục bộ. Nếu đã có file cấu hình riêng, hãy giữ lại cấu hình đó khi cập nhật phiên bản.

### 2. Khởi tạo database

```powershell
cd services/backend
.venv/Scripts/python.exe -m alembic upgrade head
cd ../..
```

### 3. Chuẩn bị và nhập dữ liệu tài chính

Dữ liệu tài chính không đi kèm repository. Bạn cần một bundle tương thích gồm `manifest.json`, `symbols.json`, `catalog.json` và `annuals.jsonl.gz`; đặt các file trong `data/incoming/arminer/`.

Nếu sử dụng [vn-annual-report-miner](https://github.com/Tumiqa/vn-annual-report-miner), chuẩn bị mã nguồn và dữ liệu đã thu thập của dự án đó trong thư mục `../vn-annual-report-miner`, sau đó tạo bundle bằng:

```powershell
# Chạy từ thư mục gốc Linvest-Trading-System
services/backend/.venv/Scripts/python.exe tools/arminer-export/export_bundle.py --source ../vn-annual-report-miner --output data/incoming/arminer --start-year 2020
```

Công cụ cần danh mục `danh_sach_doanh_nghiep_niem_yet.csv` và các file Parquet trong `src/arminer/data/bctc_data/` của nguồn. Chỉ clone mã nguồn sẽ chưa đủ nếu thiếu các file dữ liệu này.

Khi đã có bundle, kiểm tra rồi nhập vào database:

```powershell
cd services/backend
.venv/Scripts/python.exe -m stock_platform.runtime.cli import ../../data/incoming/arminer --dry-run
.venv/Scripts/python.exe -m stock_platform.runtime.cli import ../../data/incoming/arminer
cd ../..
```

### 4. Khởi chạy ứng dụng

Terminal thứ nhất, từ thư mục gốc repository:

```powershell
cd services/backend
.venv/Scripts/python.exe -m uvicorn stock_platform.api.main:app --host 127.0.0.1 --port 8100
```

Terminal thứ hai, từ thư mục gốc repository:

```powershell
npm.cmd run dev:web
```

- Ứng dụng: <http://127.0.0.1:3000>
- Tài liệu API: <http://127.0.0.1:8100/docs>

## Kết nối giá thị trường và tin tức

### Dữ liệu SSI

Khi chạy trên máy cá nhân, mở <http://127.0.0.1:3000/nguon>, nhập **SSI API key** và **SSI API secret**, sau đó chọn **Lưu và kiểm tra SSI**.

Thông tin truy cập được lưu trong `services/backend/.env`, thuộc danh sách Git bỏ qua. Dữ liệu tài chính đã nhập có thể được tra cứu độc lập với kết nối SSI.

Để cập nhật snapshot thị trường, chạy từ `services/backend/`:

```powershell
.venv/Scripts/python.exe -m stock_platform.runtime.cli sync-market
```

### Tin doanh nghiệp

Chạy từ `services/backend/` để thu tin của một mã hoặc nhóm mã:

```powershell
.venv/Scripts/python.exe -m stock_platform.runtime.cli sync-news VCB --days 30
.venv/Scripts/python.exe -m stock_platform.runtime.cli sync-news --tickers VCB,FPT,HPG --days 30
```

Nguồn tin gồm CafeF và RSS bổ sung từ CafeF, VnExpress. Độ phủ phụ thuộc vào nguồn; ứng dụng không bảo đảm thu thập mọi tin tức liên quan.

Có thể cài lịch đồng bộ trên Windows bằng các script trong `scripts/`. Xem [hướng dẫn thu tin](docs/news-review.md) và [tài liệu thị trường](docs/market-dashboard-review.md).

## Xuất báo cáo PDF

Cài Chrome hoặc Chromium, sau đó mở một terminal khác tại thư mục gốc repository:

```powershell
npm.cmd --prefix apps/pdf-renderer ci
npm.cmd run dev:pdf
```

Nếu dịch vụ không tìm thấy trình duyệt, đặt biến môi trường `CHROME_PATH` trỏ tới file thực thi Chrome/Chromium trước khi khởi chạy. Dịch vụ PDF dùng cổng `8101`; web và API cần chạy đồng thời.

Xem [cấu hình PDF](docs/report-deployment.md) để thiết lập đường dẫn trình duyệt, origin và token khi triển khai.

## Nguồn dữ liệu và phạm vi sử dụng

- **Tài chính:** báo cáo năm và tỷ số từ bộ dữ liệu được nhập, có nguồn gốc và kỳ báo cáo. Cần đối chiếu công thức theo loại hình doanh nghiệp.
- **Thị trường:** SSI REST API. Dữ liệu ngày và snapshot có thời điểm cập nhật riêng; phiên bản này chưa cung cấp luồng giá WebSocket.
- **Bản đồ nhiệt:** diện tích dựa trên vốn hóa niêm yết ước tính; màu dựa trên biến động giá của các mã đủ dữ liệu.
- **Định giá:** kịch bản P/E, P/B phụ thuộc vào giả định bạn nhập. Đây là công cụ hỗ trợ nghiên cứu, không phải cam kết lợi nhuận hay khuyến nghị giao dịch cá nhân.

Các chức năng phụ thuộc nguồn dữ liệu sẽ hiển thị trạng thái khi thiếu đầu vào. Dữ liệu vĩ mô và nhận định AI chưa được cung cấp trong phiên bản hiện tại.

## Dành cho người phát triển

Linvest sử dụng **Next.js, React, TypeScript** cho giao diện và **FastAPI, Python, SQLAlchemy, Alembic** cho backend. Database hỗ trợ SQLite và PostgreSQL; dịch vụ PDF sử dụng Chromium qua Puppeteer.

```text
apps/web/             Giao diện web
apps/pdf-renderer/    Dịch vụ xuất PDF
services/backend/     API, xử lý dữ liệu, migration và CLI
tools/arminer-export/ Công cụ chuyển đổi dữ liệu tài chính
scripts/              Tác vụ đồng bộ theo lịch
infra/                Docker và cấu hình triển khai
docs/                 Tài liệu tính năng và vận hành
```

Kiểm tra mã nguồn từ thư mục gốc repository:

```powershell
npm.cmd run typecheck
npm.cmd run build
cd services/backend
.venv/Scripts/python.exe -m pytest -q
```

Để tự triển khai, xem [hướng dẫn triển khai](docs/deployment.md) và [cấu hình PDF](docs/report-deployment.md). Trên môi trường công khai, cấu hình `APP_ENV=production`, HTTPS, CORS và thông tin truy cập nguồn dữ liệu ở phía máy chủ.

## Góp ý và báo lỗi

Bạn có thể [tạo issue](https://github.com/klinq16/Linvest-Trading-System/issues) để báo lỗi hoặc đề xuất tính năng. Khi báo lỗi, hãy gửi các bước tái hiện, thông báo lỗi và môi trường đang sử dụng; loại bỏ mật khẩu, API key và chuỗi kết nối database khỏi nội dung đính kèm.
