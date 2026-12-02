# Khuyến nghị cơ bản và nhận định tiếng Việt

Tab Khuyến nghị dùng bộ phân tích chuyển từ `invest-system` (nguồn tham chiếu commit `b84273ccaf00e5c8317960de052f96e644efe570`). Các công thức và cấu hình nằm trong package `stock_platform.modules.fundamental`; runtime không cần repository mẫu. Giao diện giữ thiết kế Linvest. Quy tắc kỹ thuật/vị thế ngân hàng và nghiên cứu ML hiện có vẫn độc lập trong các phần mở rộng.

## Xếp hạng và định giá

Xếp hạng ban đầu theo upside: MUA ≥20%; KHẢ QUAN từ 10% đến dưới 20%; NẮM GIỮ từ −5% đến dưới 10%; KÉM KHẢ QUAN từ −15% đến dưới −5%; BÁN dưới −15%. Điểm tổng hợp từ 70 nâng một bậc, dưới 40 hạ một bậc, giới hạn trong năm mức trên. Thiếu ba nhóm điểm hoặc định giá có độ tin cậy thấp/đầu vào thiết yếu thất bại thì THEO DÕI.

Trọng số gốc: vĩ mô 10%, ngành 15%, chất lượng 20%, tăng trưởng 10%, định giá 25%, kỹ thuật 10%, tin tức 10%. Nhóm thiếu dữ liệu được bỏ và chuẩn hóa lại. Tin tức tính từ bản tin đã lưu, không phụ thuộc tab đang mở.

Phương pháp theo loại doanh nghiệp: P/E và P/B tương đối; P/B hợp lý Gordon cho ngân hàng; DCF FCFF và EV/EBITDA cho doanh nghiệp phi tài chính đủ dữ liệu. Các tập đoàn đa ngành giữ danh sách ngoại lệ như mẫu. Ba kịch bản và kiểm tra độ phân tán giữ công thức của mẫu. Độ tin cậy phản ánh số phương pháp và độ phân tán, không phải xác suất sinh lời.

Các điều chỉnh so với mẫu: ánh xạ BCTC có kiểm tra đúng loại báo cáo/xung đột, ghép chỉ tiêu thay tên theo từng năm, không lấy số năm cũ thay số thiếu năm mới; peer cùng loại doanh nghiệp, phiên giá và kỳ FY/TTM, loại mã đang xem; beta không điền lợi suất cho tuần thiếu dữ liệu. Giữ nguyên công thức tỷ số arminer đang hiển thị ở BCTC/chỉ số; tỷ số phục vụ nghiên cứu có công thức chuẩn hóa riêng của mẫu, không ghi đè tỷ số đã nhập.

Fallback bội số lịch sử cần ít nhất ba năm hợp lệ trong năm FY gần nhất, dùng giá tháng 12 và số cổ phiếu hiện tại giống mẫu. SSI chưa xác minh điều chỉnh cổ tức/chia tách; số cổ phiếu niêm yết hiện tại không phải số bình quân quá khứ. Đây là giới hạn của ước tính, không phải kết quả đầu tư được kiểm chứng.

## Dữ liệu và cập nhật

- BCTC năm: bundle từ `vn-annual-report-miner`, nhập qua cầu nối hiện có. Giữ nguồn, mã chỉ tiêu, kỳ, đơn vị và dữ liệu dataset gốc.
- Giá/số cổ phiếu/VN-Index: SSI. Bootstrap tối đa 2.192 ngày lịch, sau đó cập nhật chồng lấn; chỉ lưu nến đóng cửa. Phạm vi huấn luyện ML không đổi.
- Vĩ mô: World Bank, FRED; số chính thức do chủ ứng dụng cung cấp tại `data/recommendations/macro_vn.csv`, cột `key,value,period,source,as_of`. Ngày công bố không được nằm trong tương lai. Giá trị nhập có nguồn được ưu tiên, các chỉ tiêu thiếu không được bịa hoặc điền số trung tính.
- Quý/TTM: nhập bản xuất VCI có nguồn và cơ sở báo cáo rõ ràng. Thư viện vnstock đời cũ của mẫu đã không còn cài được qua PyPI tại thời điểm triển khai; tích hợp này **không tuyên bố đã có collector quý trực tuyến hoạt động**. Khi thiếu bản xuất hợp lệ, dùng FY và ghi rõ; không dùng tệp TTM đóng gói cũ giả làm dữ liệu quý mới.

Đặt `QUARTERLY_IMPORT_DIR` tới thư mục chứa `TICKER.parquet` (mặc định `data/recommendations/quarters-import`). Mỗi dòng là một quý với:

- `year`, `quarter` 1–4, `published_at` hợp lệ.
- `source="VCI raw"`, `consolidated=true` có căn cứ từ bản xuất.
- `basis="standalone-quarter"`, hoặc `cashflow-ytd` nếu chỉ LCTT lũy kế; hệ thống đổi LCTT về từng quý trước khi lưu. KQKD phải là từng quý.
- Các cột chuẩn hóa như `net_income_parent`, `revenue` hoặc `total_operating_income` cho ngân hàng, `total_assets`, `total_liabilities`, `equity`; đơn vị tiền tệ VND. Các chỉ tiêu không có giữ null.

Tệp trùng quý, khác cơ sở, thiếu ngày công bố, sai cân đối/đơn vị bị từ chối hoặc loại quý tương ứng; TTM chỉ dùng khi đủ bốn quý liên tiếp. Lỗi cập nhật quý làm bản mới dùng FY. Không tự suy đoán báo cáo hợp nhất hay đơn vị từ giá trị.

Từ thư mục `project`:

```powershell
services/backend/.venv/Scripts/python.exe -m pip install -e 'services/backend[recommendations]'
# Kiểm tra cấu hình database đích trước; migration Neon dùng kết nối direct.
services/backend/.venv/Scripts/python.exe -m alembic -c services/backend/alembic.ini upgrade head
services/backend/.venv/Scripts/python.exe -m stock_platform.runtime.cli recommendations sync --ticker VCB
services/backend/.venv/Scripts/python.exe -m stock_platform.runtime.cli recommendations build --ticker VCB
# Toàn dataset, gồm thu dữ liệu rồi tính:
services/backend/.venv/Scripts/python.exe -m stock_platform.runtime.cli recommendations daily
```

`--full` yêu cầu bootstrap giá lại; `--limit N` giới hạn số mã, không phải nghiệm thu toàn thị trường. Chưa cấu hình nguồn quý trả `quarters_status=unavailable_using_fy`, vẫn tiếp tục phân tích FY. Nguồn đã cấu hình nhưng dữ liệu lỗi được báo `partial`, trả exit code 1; bản thành công khác vẫn được lưu. Sync giá lỗi giữ kết quả cũ và API đánh dấu stale. Mốc cũ hơn bốn ngày lịch là kiểm tra sơ bộ, chưa thay lịch nghỉ lễ.

Chuẩn bị tác vụ Windows lúc 17:30 giờ Việt Nam:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-recommendations-task.ps1
```

Runner dùng chung khóa collector với ML để không gọi SSI chồng; nếu khóa đang bận, lượt chạy không giành khóa. Log nằm trong `data/logs/recommendations-YYYYMMDD.log`. Script được cung cấp, chưa tự đăng ký tác vụ hoặc bật AI trên database dùng chung.

## AI và fallback

Chủ ứng dụng chọn một provider qua biến môi trường server. Mặc định tắt. API key không được gửi về trình duyệt hoặc ghi vào snapshot/log. Có key đơn thuần không kích hoạt gọi AI.

Trên web local, mở tab **Nhận định AI → Kết nối AI** để chọn OpenAI/Gemini, nhập tên model và key, bật AI rồi lưu. Backend ghi nguyên tử vào `services/backend/.env` và áp dụng ngay cho các lần cập nhật phân tích tiếp theo. Để trống ô key giữ nguyên key đã lưu; nút xóa key cũng tắt AI. Không lưu key vào bộ nhớ trình duyệt. Khi sửa `.env` bằng tay, cần khởi động lại backend.

`GET /api/v1/integrations/ai/status` chỉ trả trạng thái và tên model. `POST /config` và `POST /test` dưới cùng prefix chỉ cho phép development, kết nối loopback và Origin web local. Bản deploy dùng biến môi trường của máy chủ. Kiểm tra kết nối chỉ đọc metadata model, không sinh nhận định, không lưu cấu hình; metadata truy cập được chưa bảo đảm quota sinh văn bản. Lưu cấu hình không gọi nhà cung cấp và không thay đổi nhận định cũ.

```dotenv
LLM_ENABLED=0
LLM_PROVIDER=openai
OPENAI_API_KEY=
OPENAI_MODEL=gpt-6-luna
OPENAI_REASONING_EFFORT=none
GEMINI_API_KEY=
GEMINI_MODEL=
LLM_MAX_OUTPUT_TOKENS=800
LLM_TIMEOUT_SECONDS=20
```

Điền key/model đang sử dụng của provider đã chọn, đặt `LLM_ENABLED=1`, rồi chạy job cho bản phân tích mới. Bật AI cho toàn dataset có thể phát sinh một lượt gọi cho mỗi bản mới; `--ticker`/`--limit` dùng để chạy phạm vi nhỏ trước. Không tự chuyển provider, không tự retry trong lượt cập nhật.

Cấu hình OpenAI tiết kiệm mặc định: `gpt-6-luna`, `OPENAI_REASONING_EFFORT=none`, tối đa 800 token đầu ra và timeout 20 giây. Model hỗ trợ Responses API; mức suy luận `none` tránh dành ngân sách đầu ra cho reasoning ở tác vụ biên tập ngắn. Giá Standard tham khảo ngày 01/12/2026: $0.10/1 triệu token đầu vào, $0.50/1 triệu token đầu ra ([tài liệu model](https://developers.openai.com/api/docs/models/gpt-6-luna)). Nếu chọn model khác không hỗ trợ tham số reasoning, để `OPENAI_REASONING_EFFORT=` để bỏ tham số này. Request đặt `store=false` và giữ toàn bộ kiểm tra nội dung/fallback hiện có.

Điền `OPENAI_API_KEY` trong `services/backend/.env` để chạy local. Bản Vercel dùng biến môi trường riêng của project API: nhập key ở Environment Variables, sau đó redeploy; file `.env` local không tự đồng bộ lên Vercel. SDK OpenAI nằm trong dependency cơ bản để cả Docker/Vercel có thể gọi API sau khi cấu hình key. Mặc định ứng dụng mới vẫn tắt AI; cấu hình sử dụng riêng cần `LLM_ENABLED=1`. Lưu cấu hình không tự sinh lại các nhận định đã có.

Bộ tính lưu kết quả xác định trước, sau đó AI chỉ biên tập bản tóm tắt bằng chứng tiếng Việt. AI không tự tra cứu, tính giá mục tiêu hay quyết định điểm/xếp hạng. Đầu ra thiếu, bị cắt, đổi số/dấu/đơn vị/nhãn, timeout hoặc provider lỗi sẽ dùng nhận xét quy tắc của đúng bản đó. Kiểm tra số và một số mâu thuẫn không chứng minh được toàn bộ ngữ nghĩa; người đọc vẫn có bảng dữ kiện gốc để đối chiếu.

Mỗi bản phân tích mới được đánh dấu đã thử trước khi gọi AI; tiến trình bị gián đoạn không tự gọi lại và tính phí lặp cho bản đó. Hash công thức/đầu vào ngăn tạo bản trùng. Đổi model hay bật AI không tự biên tập lại bản cũ; lần phân tích có đầu vào mới sẽ dùng cấu hình mới. Hai tab đọc cùng kết quả đã lưu, không gọi AI khi mở trang, đổi tab hoặc thử giả định. Lịch sử không dựng ngược quá khứ.

Nếu bản mới nhất của một mã bị bỏ qua bước AI vì `disabled` hoặc `unconfigured`, chủ ứng dụng có thể chạy `python -m stock_platform.runtime.cli recommendations narrate --ticker VCB` để hoàn tất bước diễn giải đúng một lần sau khi đã cấu hình key. Lệnh chỉ bổ sung narrative của bản phân tích sẵn có; giữ nguyên ID, thời điểm phân tích, dữ liệu, điểm, giá mục tiêu và nhãn. Chỉ chọn bản mới nhất trong dataset active có trạng thái phân tích `ready`. Claim trạng thái `attempted` có điều kiện được commit trước khi gọi API, ngăn hai tiến trình gọi trùng. Không thử lại bản đã gọi AI, kể cả timeout, nội dung không hợp lệ hoặc tiến trình gián đoạn. Không có endpoint công khai gọi sinh nội dung. Nội dung lịch sử phân tích vẫn giữ nguyên; bước AI từng bị bỏ qua có thể được hoàn tất bằng lệnh chủ động này.

## API và kiểm tra

Báo cáo dài, biểu đồ, nút tạo theo yêu cầu và lưu phiên bản riêng được mô tả tại [research-commentary.md](research-commentary.md). Luồng này không thay đổi điểm, nhãn hoặc giá mục tiêu và không tự gọi AI khi xem web/xuất PDF.

- `GET /api/v1/stocks/{ticker}/fundamental-recommendation`: bản mới nhất, có kiểm tra stale khi đọc.
- `GET /api/v1/stocks/{ticker}/fundamental-recommendation/history?limit=20&offset=0`: lịch sử trong dataset active.
- `GET /api/v1/stocks/{ticker}/fundamental-recommendation/history/{id}`: bản lịch sử nguyên gốc; ID phải thuộc đúng mã/dataset.

Response gồm `id`, `version`, `created_at`, `session`, `financial_period`, `rating`, `base_rating`, `reason`, `scores`, `valuation`, `sources`, `checks`, `thesis`, `risks`, `narrative`. Không trả toàn bộ `inputs`, đường dẫn file local hoặc khóa provider. Chưa có kết quả trả `pending`/THEO DÕI; mã không tồn tại 404.

```powershell
services/backend/.venv/Scripts/python.exe -m pytest services/backend/tests -q
npm.cmd run typecheck
npm.cmd run build
```

Có thể dùng `NEXT_DIST_DIR=.next-research` để build kiểm tra riêng khi server cũ đang giữ `.next/standalone`; đây là thư mục build, không phải thư mục dữ liệu. Test AI dùng phản hồi mô phỏng, không gọi API trả phí. Migration 0005 đã được kiểm tra upgrade/downgrade trên SQLite riêng; chưa áp dụng lên Neon hoặc production.

### Cập nhật vận hành 01/12/2026

Đã áp dụng migration 0005 trên nhánh Neon thử nghiệm `dev-ml-recommendations` mà ứng dụng local đang dùng. Đã đối chiếu số lượng bản ghi trước/sau: 1 dataset, 1.563 mã, 8.816 BCTC năm và 3.481 tin tức giữ nguyên. Production không thay đổi. Nhánh dev này vẫn giữ TTL hiện có đến 07/12/2026.

Đã tạo kết quả đầu tiên cho VCB, FPT và VIC trên nhánh đang dùng; VCB đủ dữ liệu, FPT/VIC dùng trạng thái dữ liệu thiếu/cũ do kho giá hiện tại chưa phủ các mã này. Các mã còn lại cần chạy cập nhật theo phạm vi dữ liệu thực có. Chưa bật AI hoặc đăng ký lịch cập nhật tự động.

Job ưu tiên đọc BCTC từ bundle local đã nhập khi cả mã dataset và SHA-256 của `annuals.jsonl.gz` khớp database; thiếu hoặc không khớp thì đọc database. Điều này tránh truyền lại toàn bộ BCTC qua mạng. API đọc kết quả/lịch sử không tải cột `inputs` nội bộ. Nếu môi trường khác chưa migration, API trả 503 với hướng dẫn cụ thể thay vì lỗi SQL/“Failed to fetch”. Hai trường hợp này có kiểm thử hồi quy; tổng cộng 90 kiểm thử backend đạt.

Kiểm tra local ngày 30/11/2026: 88 kiểm thử backend đạt (số tại thời điểm viết mục này; kết quả hiện tại xem [bằng chứng kiểm thử](test-evidence.md)); Ruff, typecheck qua production build và frontend build đạt. Pipeline xử lý 1.563 mã trên database SQLite thử nghiệm không có lỗi; chỉ ba mã FPT/VCB/VIC được thu lịch sử giá SSI trong lượt nghiệm thu, các mã thiếu giá vẫn THEO DÕI và đánh dấu dữ liệu thiếu/cũ. Đây không phải xác nhận độ phủ giá toàn thị trường.

Playwright đã kiểm tra ba mã trên desktop/mobile, thanh thử P/E và đặt lại, mở lịch sử, hai tab dùng cùng nhận định, trạng thái AI bằng phản hồi mô phỏng, phần quy tắc/vị thế và ML. Không ghi nhận lỗi JavaScript hoặc tràn ngang tại 390px/1440px trong các luồng này. Chưa chạy provider AI thật, chưa đăng ký lịch Windows và chưa triển khai production.
