# Linvest — Đặc tả sản phẩm

**KNOWLEDGE & LOGIC INVEST**

**Phiên bản:** 0.2 — bổ sung thiết kế frontend, Neon và yêu cầu triển khai.\
**Ngày:** 29/11/2026, múi giờ Asia/Saigon.\
**Trạng thái:** đã khảo sát nguồn, chưa triển khai app, database hoặc tích hợp key SSI/LLM.

Kế hoạch tổ chức thư mục, thứ tự xây dựng và deploy nằm tại [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## 1. Sản phẩm muốn xây

Một website độc lập giúp người dùng nhập mã cổ phiếu để xem thông tin doanh nghiệp, số liệu tài chính, chỉ báo kỹ thuật, so sánh ngành, tin tức, chạy backtest và xuất báo cáo. Dữ liệu và các phép tính phải dùng được ngay, không cần LLM.

Khi muốn có **nhận định đầu tư tổng hợp**, người dùng chủ động nhập API key LLM và yêu cầu phân tích. AI dùng bộ dữ kiện đã chuẩn bị để diễn giải luận điểm, rủi ro và nhận định mua/giữ/bán. Không nhập key vẫn sử dụng được các chức năng nghiên cứu, backtest và xuất dữ liệu.

Sản phẩm lấy cảm hứng từ Invest System, nhưng **không fork ứng dụng đó làm nền**. BCTC, kết quả tỷ số và danh mục công thức lấy từ `vn-annual-report-miner` được đưa sang kho dữ liệu riêng. Website không yêu cầu người dùng mở, cài đặt hoặc chạy dự án cũ.

### 1.1. Các lựa chọn đã chốt với chủ sản phẩm

| Nội dung | Quyết định |
|---|---|
| Sản phẩm | App mới, giao diện và backend riêng |
| Dữ liệu tài chính | Import dữ liệu và kết quả xử lý từ arminer vào kho riêng |
| Dữ liệu giá | Ưu tiên SSI, realtime trong phiên |
| Database triển khai | Kho PostgreSQL trên Neon, app mới truy cập qua backend |
| Thiết kế frontend | Dùng skill `frontend-design`; kiểm tra code bằng `web-design-guidelines` |
| Tin bổ sung | Tin liên quan từng mã trong 30 ngày gần nhất, xem không cần LLM |
| Yêu cầu triển khai | Sản phẩm có build production, cấu hình môi trường, migration và quy trình deploy tái lập được |
| Mục tiêu nghiên cứu | Trung hạn 3–12 tháng; kỹ thuật hỗ trợ tín hiệu ngắn hạn |
| Backtest bản đầu | Từng mã, chiến lược có sẵn; benchmark mua và giữ cùng mã và VN-Index |
| LLM | Tùy chọn, người dùng tự nhập key; không bắt buộc để tra cứu |
| Kết quả bàn giao hiện tại | Tài liệu đặc tả, chưa xây hoặc deploy sản phẩm |

### 1.2. Trải nghiệm cốt lõi

1. Người dùng mở trang chủ, xem VN-Index, tổng quan thị trường và nhóm ngành.
2. Nhập mã hoặc tên doanh nghiệp để mở hồ sơ.
3. Chuyển giữa tổng quan, thông tin, cơ bản, kỹ thuật, so sánh ngành và tin tức; dữ liệu tải tự động.
4. Bấm **Xuất Excel** hoặc **Xuất PDF** mà không cần API key LLM.
5. Nếu muốn, bấm **Nhận định AI**, chọn nhà cung cấp và nhập key cho yêu cầu phân tích.
6. Có thể chạy backtest kỹ thuật riêng, không phụ thuộc vào kết quả AI.

## 2. Kết quả khảo sát nguồn hiện có

### 2.1. Những gì có thể lấy từ arminer

Đã kiểm tra source và đọc trực tiếp các file Parquet local; không chỉ dựa vào README. Không chạy pipeline tải dữ liệu, scraper hoặc xuất workbook trong lần khảo sát này.

| Thành phần | Kết quả xác nhận | Cách sử dụng cho sản phẩm mới |
|---|---|---|
| BCTC dạng bảng | Có ba loại báo cáo: cân đối kế toán, kết quả kinh doanh, lưu chuyển tiền tệ | Import số liệu gốc, giữ mã chỉ tiêu và nguồn |
| Phạm vi sàn | Có chín file Parquet: ba loại báo cáo × HSX/HNX/UPCOM | Chuẩn hóa tên HSX thành HOSE ở danh mục ứng dụng, giữ tên sàn gốc trong provenance |
| Kỳ tài chính | Schema có `year`; không có `quarter`, `published_at` hoặc ngày công bố | Bản đầu công bố rõ là BCTC năm; chưa tự tạo TTM |
| Độ mới | Năm lớn nhất trong chín file được kiểm tra là 2025 | Hiển thị FY2025 hoặc năm mới nhất thực có của từng mã |
| Tỷ số | `FINANCIAL_RATIOS` có **116 mục**, chia 10 nhóm | Xuất/import kết quả có kiểm tra, đưa công thức và đơn vị vào catalog |
| Excel | Code hiện tại tạo `.xlsx`; wrapper `.xlsm` nhận tham số cũ nhưng bỏ qua | Thiết kế đầu ra `.xlsx` không yêu cầu macro |
| ICB | Có module phân loại ngành và danh mục doanh nghiệp | Dùng làm nguồn bổ sung; đối chiếu mã ICB SSI trước khi ghép |
| BCTN PDF | Có catalog tra cứu tài liệu local/Zenodo | Cung cấp liên kết tài liệu gốc nếu có |
| Tin tức | Có scraper, aggregator, bộ trích nội dung và thời gian bài báo | Tham khảo nguồn/cách thu thập; xây luồng ingest riêng cho app |

Nguồn: [financial data adapter](../vn-annual-report-miner/src/arminer/data/financial.py), [catalog tỷ số và Excel](../vn-annual-report-miner/src/arminer/export/financial_excel.py), [API Studio](../vn-annual-report-miner/src/arminer/ui/server.py), [ICB](../vn-annual-report-miner/src/arminer/data/industry.py), [catalog BCTN](../vn-annual-report-miner/src/arminer/data/catalog.py), [news scraper](../vn-annual-report-miner/src/arminer/data/news_scraper.py).

### 2.2. Độ phủ thực tế của dữ liệu local

Phép đo dưới đây đếm mã có **ít nhất một giá trị khác null và khác 0 trong từng loại báo cáo**. Đây chỉ là kiểm tra tồn tại dữ liệu; không chứng minh toàn bộ báo cáo đầy đủ, chính xác, hợp nhất hoặc còn niêm yết. Số lượng giữa các sàn có thể bao gồm mã từng chuyển sàn; không cộng thẳng thành universe hiện tại.

| Sàn trong dữ liệu | Mã xuất hiện trong mỗi file của sàn | Có số khác 0 trong cả ba loại, bất kỳ năm nào | Có số khác 0 trong cả ba loại ở FY2025 |
|---|---:|---:|---:|
| HSX | 413 | 406 | 405 |
| HNX | 310 | 308 | 304 |
| UPCOM | 841 | 789 | 566 |

Trên toàn bộ chín file, có **1.515 mã phân biệt** có ít nhất một giá trị khác 0 ở bất kỳ báo cáo/năm nào. Phạm vi năm của các file trải từ 2004 đến 2025, nhưng không phải mỗi mã đều có đủ khoảng này.

Schema quan sát được: `ticker`, `year`, `exchange`, `statement`, `item_code`, `item_name`, `value`, `source_file`, `source_sheet`. Dữ liệu gốc tại [bctc_data](../vn-annual-report-miner/src/arminer/data/bctc_data).

**Hệ quả thiết kế:** không dùng câu “có hết BCTC mọi mã” làm cam kết sản phẩm. Sau import phải có bảng độ phủ theo mã, năm và loại báo cáo; mã thiếu BCTC vẫn được xem giá và kỹ thuật nếu có dữ liệu thị trường.

### 2.3. Tỷ số không nên nhập một cách mù quáng

Mã nguồn đang tính ROA = LNST / tổng tài sản và ROE = LNST / vốn chủ sở hữu; không tự mặc định là mẫu số bình quân đầu/cuối kỳ. Ngoài ra, một số phép tính có coalesce tên chỉ tiêu hoặc thay thiếu bằng 0; phải kiểm tra tính phù hợp theo báo cáo và loại doanh nghiệp trước khi dùng để xếp hạng.

Định hướng bản đầu: giữ **định nghĩa từ nguồn** trên màn hình và Excel, lưu phiên bản công thức; chỉ số không áp dụng hoặc thiếu đầu vào hiển thị lý do. Nếu sau này bổ sung ROA/ROE dùng số bình quân, tạo phiên bản/chỉ số riêng, không âm thầm thay số đã nhập.

Nguồn: [FINANCIAL_RATIOS và compute_financial_ratios](../vn-annual-report-miner/src/arminer/export/financial_excel.py).

### 2.4. Chọn API SSI nào

Tài liệu đã đọc là FastConnect **v3** tại [SSI Developer Portal](https://developers.ssi.com.vn/docs/api-reference). Chưa kiểm thử key của chủ sản phẩm, chưa xác nhận key thuộc phiên bản này hoặc có toàn bộ scope cần thiết. Có key không tự chứng minh mọi endpoint đều được phép gọi.

| API / nhóm | Quyết định sử dụng | Mục đích và giới hạn cần nhớ |
|---|---|---|
| `POST /api/v3/auth/token` và auth refresh | Cần | Backend lấy/làm mới token; dữ liệu chỉ đọc không cần OTP theo tài liệu; không cần quyền đặt lệnh. [Auth](https://developers.ssi.com.vn/docs/api-reference/auth-token) |
| `GET /api/v3/data/securitiesByBoard` | Cần | Danh mục mã, tên, sàn, listedShare và ICB; mỗi request chỉ chọn một trong symbol/board/index. [Danh mục](https://developers.ssi.com.vn/docs/api-reference/data-securitiesByBoard) |
| `GET /api/v3/data/indexList` | Cần | Danh mục chỉ số và mã dùng cho VN-Index/các benchmark. [Index list](https://developers.ssi.com.vn/docs/api-reference/data-indexList) |
| `GET /api/v3/data/indexSummary` | Cần | Giá trị chỉ số, thay đổi, độ rộng, khối lượng/giá trị giao dịch; chọn đúng board hoặc index. [Index summary](https://developers.ssi.com.vn/docs/api-reference/data-indexSummary) |
| `GET /api/v3/data/securitiesSummary` | Cần | Tổng hợp từng ngày của mã hoặc rổ chỉ số, có giao dịch và khối ngoại; không coi đây là endpoint realtime. [Summary](https://developers.ssi.com.vn/docs/api-reference/data-securitiesSummary) |
| `GET /api/v3/data/ohlc` | Cần | Nến lịch sử, đối soát và cập nhật; tài liệu ghi daily từ khi mã giao dịch, intraday một năm gần nhất; có phân trang. [OHLCV](https://developers.ssi.com.vn/docs/api-reference/data-ohlc) |
| `GET /api/v3/data/file` và download | Ưu tiên cho backfill nếu có scope | Tải lịch sử Parquet; daily một file/mã, không truyền fromDate/toDate; link gắn với token, thời hạn ngắn và cơ chế tải một lần. [Market file](https://developers.ssi.com.vn/docs/api-reference/data-marketFile), [Download](https://developers.ssi.com.vn/docs/api-reference/data-marketFileDownload) |
| `GET /api/v3/data/corporateActions` | Cần cho đối soát lịch sử | Sự kiện quyền; chia khoảng truy vấn tối đa năm ngày và phân trang; giữ riêng sự kiện đã/ chưa có ngày không hưởng quyền. [Corporate actions](https://developers.ssi.com.vn/docs/api-reference/data-corporateActions) |
| Market WebSocket | Cần cho realtime | Subscribe `trade.index.VNINDEX`, `indexsummary.VNINDEX`, trade/market cho phạm vi mã theo quyền; reconnect, heartbeat, subscribe lại. `trade.vn30` là rổ cổ phiếu, không phải chính giá trị chỉ số VN30. [Market stream](https://developers.ssi.com.vn/docs/api-reference/subscribeUnsubscribeMarketData) |
| Trading, tài khoản, FCO | Không thuộc sản phẩm này | Không cần đặt/sửa/hủy lệnh, số dư hoặc danh mục tài khoản để cung cấp tính năng nghiên cứu |

Chưa thấy API BCTC trong nhóm Market Data đã khảo sát; vì vậy không chọn SSI làm nguồn tài chính mặc định. Cũng chưa có xác nhận rõ về adjusted price/total return, lịch sử số cổ phiếu, quyền hiển thị dữ liệu cho người dùng sản phẩm và độ sâu dữ liệu thực tế của key. Các mục này cần kiểm tra khi tích hợp, không suy ra từ ví dụ response.

## 3. Tính năng sản phẩm

### 3.1. Trang chủ — dashboard thị trường

Đề xuất route `/`, dùng được không đăng nhập và không LLM:

- VN-Index hiện tại, tăng/giảm, trạng thái phiên, thời điểm tick gần nhất; biểu đồ trong phiên và lịch sử ngày.
- Độ rộng tăng/giảm/đứng giá, thanh khoản, giá trị giao dịch; chỉ hiện từng khối khi nguồn có dữ liệu.
- Biểu đồ hiệu suất ngành và treemap; lựa chọn 1 ngày, 1 tháng, 3 tháng, YTD và 1 năm.
- Bảng ngành và cổ phiếu dẫn đầu theo tiêu chí minh bạch như hiệu suất hoặc thanh khoản; chưa gọi đó là danh sách khuyến nghị AI.
- Ô tìm mã/tên doanh nghiệp dẫn thẳng tới hồ sơ.

Hiệu suất và chỉ số ngành do hệ thống tự tính phải ghi “ngành do hệ thống tổng hợp”, không gắn thành chỉ số chính thức SSI. Bản đầu dùng trung vị hiệu suất thành viên cho so sánh ngành; treemap dùng vốn hóa làm diện tích khi có số cổ phiếu hợp lệ, nếu thiếu dùng chế độ diện tích bằng nhau có nhãn rõ.

### 3.2. Hồ sơ cổ phiếu

Đề xuất route `/stock/[ticker]` với các tab sau:

| Tab | Nội dung | Cần LLM? |
|---|---|---|
| Tổng quan | Giá, thay đổi, volume, sàn, ngành, vốn hóa có basis; KPI tài chính, biểu đồ doanh thu/lợi nhuận, tín hiệu kỹ thuật ngắn gọn, nguồn và kỳ | Không |
| Thông tin | Tên doanh nghiệp, thông tin niêm yết, số cổ phiếu, ICB, liên kết tài liệu BCTN nếu có; không tạo hồ sơ mô tả giả khi nguồn thiếu | Không |
| Phân tích cơ bản | Ba BCTC năm, chọn năm, giá trị/YoY/common-size khi đủ đầu vào; nhóm tỷ số và biểu đồ; công thức, đơn vị, ghi chú chất lượng | Không |
| Phân tích kỹ thuật | Nến, volume, chỉ báo, tín hiệu vào/ra theo quy tắc và thời điểm nến đã đóng | Không |
| So sánh ngành | Cùng chỉ tiêu và kỳ so với trung bình, trung vị, phân vị peer; biểu đồ/bảng và số mẫu | Không |
| Tin tức | Tin gần đây, nguồn, ngày, liên kết, doanh nghiệp liên quan; không cần AI mới xem được tin | Không |
| Nhận định AI | Bằng chứng tài chính + kỹ thuật + ngành + tin tức; luận điểm, rủi ro, nhận định trung hạn và bối cảnh kỹ thuật ngắn hạn | Có, chỉ khi yêu cầu |
| Dữ liệu & nguồn | Ngày giá, FY, ngày nhập, nguồn, mapping và lý do thiếu/loại chỉ tiêu | Không |

Nhập mã là thao tác lấy dữ liệu có sẵn và chạy phép tính bằng code. Không tự gọi LLM, không đặt quota AI lên việc tra cứu thông thường. Không tạo “giá mục tiêu” nếu chưa có phương pháp định giá và đầu vào được kiểm chứng; con số AI tự đề xuất không được coi là kết quả mô hình tài chính.

### 3.3. BCTC, tỷ số và Excel

- Người dùng chọn mã và khoảng năm, bấm **Xuất Excel** để tải `.xlsx` gồm thông tin mã, ba BCTC, tỷ số, công thức/đơn vị và nguồn dữ liệu.
- Export đọc từ database mới, không mở Studio cũ hoặc scrape PDF trong request.
- Giữ nguyên các trường gốc để truy vết; không lấy giá trị thiếu thành 0. Chỉ số không áp dụng theo loại doanh nghiệp có trạng thái riêng.
- Trước hết hiển thị nhóm phổ biến: sinh lời, tăng trưởng, đòn bẩy, thanh khoản, hiệu quả hoạt động, chất lượng dòng tiền; ngân hàng/chứng khoán có bộ riêng.
- Catalog 116 mục là danh mục khả năng, không phải cam kết mỗi doanh nghiệp có đủ 116 giá trị.
- P/E, P/B và vốn hóa cần kết hợp giá/số cổ phiếu với EPS hoặc vốn chủ sở hữu đúng basis. Khi chưa xác minh đủ basis thì để thiếu, không lấy số cổ phiếu hiện tại để mặc định tái tạo mọi chỉ số lịch sử.
- Bản đầu là dữ liệu năm. BCTC quý/TTM chỉ bổ sung khi có nguồn riêng và kiểm tra đủ kỳ, không cộng hoặc nội suy từ BCTC năm.

### 3.4. Kỹ thuật và so sánh ngành

Bộ chỉ báo đề xuất ban đầu: SMA20/50/200, EMA12/26, RSI14, MACD12/26/9, Bollinger20/2, ATR14 và khối lượng trung bình 20 phiên. Tất cả có tên, tham số và công thức/ý nghĩa; chỉ tính sau đủ warm-up. Bản đầu ưu tiên tín hiệu trên nến ngày đã đóng; giá realtime không âm thầm thay tín hiệu backtest của nến đóng.

So sánh ngành dùng peer cùng ICB chi tiết nhất có ít nhất năm mã khác đủ dữ liệu cùng kỳ, loại chính mã đang xem; nếu thiếu thì lùi cấp ngành và ghi rõ. Hiển thị cả **trung bình** và **trung vị**, số mẫu và số mã bị loại. Không trộn tỷ số ngân hàng với phi tài chính hoặc trộn năm/định nghĩa khác nhau để tạo một trung bình chung. Nếu vẫn thiếu mẫu, hiển thị thiếu dữ liệu so sánh.

Các quy tắc này là đề xuất cho app mới, không phải xác nhận logic arminer hiện tại đáp ứng sẵn toàn bộ.

### 3.5. Tin tức nổi bật

**Yêu cầu:** khi mở một mã, người dùng xem được mục “Tin tức 30 ngày” như thông tin bổ sung, không cần API key LLM. Đây là dữ liệu bài báo, không phải nội dung AI tự viết hoặc lịch sử 30 ngày tính từ lúc app bắt đầu thu thập.

Nguồn đầu tiên đề xuất: CafeF, VnExpress Kinh doanh và website/IR doanh nghiệp, mở rộng sau theo chất lượng thu thập. Pipeline thu tin vào Neon, khử trùng URL/nội dung, gán mã và giữ thời điểm công bố/thu thập riêng. Dùng danh tính doanh nghiệp và ngữ cảnh để tránh nhầm mã cổ phiếu với từ thông dụng.

- **Cửa sổ:** ngày công bố nằm trong `[as_of − 30 ngày, as_of]`; lưu timestamp chuẩn và hiển thị Asia/Saigon. Không dùng ngày thu thập thay cho ngày bài báo.
- **Nạp ban đầu:** trước khi phát hành, backfill 30 ngày cho danh mục hỗ trợ từ các nguồn truy cập được. Mã chưa có dữ liệu được đưa vào job backfill nền khi người dùng mở; không để request xem trang chờ scrape toàn bộ.
- **Làm mới:** scheduler chạy mỗi 30 phút, chia batch và giới hạn theo nguồn; đây là mục tiêu lịch chạy, không phải bảo đảm mỗi nguồn luôn có bài mới trong 30 phút.
- **Hiển thị:** mặc định mới nhất trước, 10 bài/trang, nút xem thêm; có nguồn, ngày, tiêu đề, liên kết và đoạn mô tả khi nguồn cho phép. Có nhãn chủ đề/sự kiện nếu phân loại được bằng dữ kiện.
- **Độ phủ:** lưu lần cập nhật, nguồn đã kiểm tra và trạng thái `pending/partial/ready/failed` của từng đợt thu thập. `ready` chỉ nghĩa đợt xử lý hoàn tất theo phạm vi đã khai báo, không chứng minh đã tìm được mọi tin trên internet.
- **Thiếu dữ liệu:** phân biệt “Không tìm thấy tin trong các nguồn đã kiểm tra”, “Đang bổ sung tin” và “Nguồn tạm thời lỗi”; không báo “không có tin” khi chưa thu thập xong.
- **Ngày không rõ:** bài không xác minh được ngày không được đưa vào danh sách đã xác nhận trong 30 ngày; có thể nằm trong nhóm riêng “Chưa xác định ngày”. Không bịa giờ cho bài chỉ có ngày.
- **Phân phối:** hiển thị tiêu đề, thông tin tóm tắt hợp lệ và liên kết nguồn; không mặc định sao chép toàn văn để phân phối. Không xóa kho cũ chỉ vì UI đang lọc 30 ngày.

Không dùng một điểm sentiment từ từ khóa như bằng chứng độc lập để quyết định mua/bán. AI chỉ nhận các tin đã gán mã và kèm ngày trong gói phân tích.

### 3.6. Nhận định AI theo yêu cầu

1. Người dùng bấm **Tạo nhận định AI**, chọn provider được hỗ trợ, đọc phạm vi dữ liệu sẽ gửi và nhập key.
2. Backend chốt gói dữ kiện có phiên bản: số tài chính, công thức/kỳ, tín hiệu kỹ thuật, peer, tin đã chọn và các thiếu sót.
3. LLM trả nhận định trung hạn, thời điểm kỹ thuật, luận điểm, rủi ro, điều kiện làm thay đổi đánh giá và nhãn mua/giữ/bán/theo dõi khi bằng chứng đủ.
4. Kết quả ghi rõ do AI tạo, provider/model, thời điểm và phiên bản dữ liệu. Đây không phải hành động đặt lệnh hoặc nhận định được backtest xác thực.

AI không tự sửa số gốc, tự tra cứu nguồn khác hoặc tạo số tài chính/giá mục tiêu không có đầu vào. Backend kiểm tra cấu trúc, dẫn chứng và số liệu; không đạt thì báo nhận định chưa hợp lệ, không xuất bản như kết luận đáng tin. Kiểm tra tự động không bảo đảm AI luôn đúng.

Không có key, key lỗi, hết hạn hoặc hết quota: hồ sơ, Excel, PDF cơ bản và backtest vẫn hoạt động. Bản đầu dùng key cho lần yêu cầu, không lưu database, localStorage, log hoặc đưa vào job lưu bền. Nếu cần gọi lại, yêu cầu người dùng nhập lại. Đề xuất hỗ trợ OpenAI và Gemini qua adapter, chọn một provider cho mỗi lần phân tích; không tự chuyển sang provider khác hoặc dùng key SSI thay thế.

### 3.7. Báo cáo PDF

Đề xuất route `/report/[ticker]`, hai đầu ra:

- **Báo cáo dữ liệu/phân tích tính toán:** tổng quan, BCTC, tỷ số, ngành, kỹ thuật, tin và nguồn; không cần LLM.
- **Báo cáo có AI:** thêm nhận định đã tạo trong phiên, kèm thời điểm và gói dữ kiện tương ứng. Không tự gọi AI lần nữa khi xuất PDF.

Cho chọn nội dung, số năm và mẫu đầy đủ/tóm tắt. Phân biệt ngày xuất báo cáo với ngày dữ liệu. Có HTML in được trước, sau đó render PDF phía server bằng Chromium. Khi render lỗi, vẫn cho mở bản in trình duyệt. Snapshot dùng cho report được cố định để bảng, biểu đồ và văn bản không đổi giá giữa lúc render.

## 4. Backtest bản đầu

### 4.1. Phạm vi

Backtest từng mã dựa trên **quy tắc kỹ thuật**, không chạy lại nhận định LLM trong quá khứ. Giao diện cho chọn mã, khoảng thời gian, chiến lược, vốn ban đầu và giả định chi phí; trả trạng thái tiến trình nếu mất thời gian.

Hai preset đề xuất để bắt đầu:

| Preset | Quy tắc vào/ra ban đầu | Mục đích |
|---|---|---|
| SMA20/50 | Vào khi SMA20 cắt lên SMA50; ra khi cắt xuống | Kiểm tra chiến lược theo xu hướng |
| RSI14 | Vào khi RSI cắt lên 30; ra khi cắt xuống 70 | Kiểm tra chiến lược hồi phục sau quá bán |

Chỉ long, không margin, không short. Mỗi preset có mã và phiên bản; hiển thị đầy đủ quy tắc trước khi chạy. Bộ tham số mặc định là điểm khởi đầu nghiên cứu, không phải tuyên bố đã được tối ưu.

### 4.2. Giả định và điều kiện chạy

- Tín hiệu dùng nến đóng ngày t, khớp sớm nhất ở open phiên t+1 khi đủ điều kiện giao dịch. Không khớp bằng chính close đã dùng để tạo tín hiệu.
- Tách warm-up với giai đoạn đo kết quả. Không bù nến thiếu thành phiên giao dịch hoặc khớp ở giá 0.
- Vốn mặc định đề xuất 100 triệu VND; mua theo lô chẵn, giữ tiền dư; không vượt tiền mặt.
- Phí mua/bán, thuế bán, trượt giá và độ trễ cổ phiếu về được lưu trong cấu hình chạy và hiển thị trước khi chạy. Bản đầu yêu cầu xác nhận giá trị chi phí; không giấu giả định bằng 0. Các thông số thực tế phải được kiểm tra khi triển khai, không lấy số ví dụ làm quy định hiện hành.
- Kiểm tra giá điều chỉnh/sự kiện quyền trước khi tính performance. Nếu chưa đủ để tái lập điều chỉnh, không gọi đó là backtest total return đã xác minh; có thể hiển thị mô phỏng giá có nhãn giới hạn rõ hoặc chặn kết quả dễ gây sai lệch.
- Không dùng số cổ phiếu hay ICB hiện tại để mặc định tái tạo quá khứ. Không chạy chiến lược cơ bản/AI với BCTC năm hiện tại thiếu ngày công bố và vintage.

### 4.3. Kết quả và benchmark

Hiển thị đường vốn, drawdown, danh sách lệnh, số giao dịch, tổng lợi suất, CAGR, biến động, Sharpe, tỷ lệ thắng, exposure và chi phí. Metric không xác định phải có lý do; không hiển thị Sharpe khi không có đủ biến động/dữ liệu.

Benchmark gồm mua và giữ **cùng mã** và **VN-Index**, cùng cửa sổ đánh giá hợp lệ. Nếu các chuỗi khác basis cổ tức/điều chỉnh phải ghi ngay trên đồ thị và bảng. Mua và giữ cùng mã áp dụng chi phí và giả định đầu/cuối tương ứng; VN-Index là chuỗi tham chiếu, không giả lập thành tài sản mua trực tiếp.

Mỗi run giữ tham số, phiên bản chiến lược, phiên bản bộ dữ liệu và thời điểm chạy. Bản đầu không tối ưu tham số tự động hoặc công bố lợi thế đầu tư chỉ từ một kết quả đẹp.

## 5. Kiến trúc và tech stack đề xuất

Đây là lựa chọn cho sản phẩm mới, chưa phải thành phần đã cài hoặc deploy.

| Lớp | Đề xuất | Vai trò |
|---|---|---|
| Frontend | Next.js App Router, React, TypeScript, Tailwind; `frontend-design` cho thiết kế, `web-design-guidelines` cho review | Dashboard, hồ sơ, bảng dữ liệu và báo cáo; skill là quy trình làm việc, không phải dependency runtime |
| Bảng/biểu đồ | TanStack Table/Virtual, Recharts, Lightweight Charts | Bảng dài, chart thị trường/tài chính và nến |
| API | FastAPI, Pydantic | Hợp đồng dữ liệu có kiểu và điều phối |
| Tính toán | Python, pandas, NumPy; chỉ báo có kiểm thử | Chuẩn hóa, chỉ báo và backtest |
| Database riêng | Lakebase Postgres trên Neon; SQLAlchemy + psycopg, Alembic cho migration | Mã, BCTC, tỷ số, tin, lịch sử giá, job và kết quả |
| Bản nhập/snapshot | Parquet/JSON trên lưu trữ bền vững | Lưu nguyên liệu, checksum và snapshot tái lập; không dùng filesystem tạm làm kho duy nhất |
| Realtime | Worker SSI chạy liên tục → backend → SSE tới browser | Giữ key phía server, chia sẻ một luồng upstream theo quyền, đánh dấu stale |
| Nối các tiến trình live | Redis latest-state/pubsub giữa worker SSI và API | Cache live có thể dựng lại; không thay database/hàng đợi PostgreSQL, không lưu từng tick lâu dài |
| Job dài | Worker riêng, hàng đợi/trạng thái trong PostgreSQL cho bản đầu | Import, backtest, export; không giữ request web chờ hàng loạt |
| Excel | openpyxl trong backend mới | Tạo workbook từ dữ liệu database riêng |
| PDF | HTML print + Puppeteer/Chromium | PDF dữ liệu hoặc dữ liệu kèm nhận định AI |
| AI | Adapter OpenAI/Gemini, chỉ kích hoạt theo yêu cầu | Nhận định tùy chọn bằng key người dùng |

Kiến trúc triển khai chọn **Next.js trên Vercel + API/worker container chạy dài + database Neon**. Backend Python giữ vai trò tính toán và nhận stream SSI; không chuyển backend sang Node chỉ để dùng thêm dịch vụ Neon. Nhà cung cấp chạy container và ngân sách chưa chọn; cấu hình Docker phải cho phép triển khai trên máy chủ/dịch vụ hỗ trợ container và tiến trình nền. Chưa có hạ tầng nào được provision trong công việc cập nhật tài liệu.

```mermaid
flowchart TD
    Old[arminer: dữ liệu gốc + kết quả tỷ số + catalog] --> Import[Import / kiểm tra / chuẩn hóa]
    Import --> Raw[Parquet nguồn + manifest]
    Import --> DB[(Postgres trên Neon)]
    SSI[SSI REST] --> Ingest[Backfill / đối soát cuối ngày]
    Ingest --> DB
    Stream[SSI market stream] --> Worker[Worker chạy liên tục]
    Worker --> Live[Trạng thái thị trường mới nhất]
    Worker --> DB
    News[Nguồn tin / IR] --> NewsJob[Ingest tin định kỳ]
    NewsJob --> DB
    DB --> API[FastAPI]
    Live --> API
    API --> UI[Website mới]
    API --> Calc[Chỉ báo / so sánh / backtest]
    Calc --> DB
    UI -->|Người dùng chủ động yêu cầu + key| AI[Nhận định LLM]
    API -->|Gói dữ kiện đã chốt| AI
    API --> Excel[Excel]
    API --> Report[HTML / PDF]
```

Trong triển khai thực tế, request LLM đi qua backend; đường UI tới AI trong sơ đồ biểu thị thao tác yêu cầu, không phải browser gọi provider bằng key công khai.

### 5.1. Neon cho database

Neon phù hợp với kho quan hệ của sản phẩm; backend Python kết nối bằng PostgreSQL tiêu chuẩn. Dùng connection string có TLS từ Neon và giữ ở server, không đưa `DATABASE_URL` vào biến `NEXT_PUBLIC_*`. Tham khảo [kết nối SQLAlchemy](https://neon.com/docs/guides/sqlalchemy).

- `DATABASE_URL`: pooled connection cho API và giao dịch ngắn. `DIRECT_DATABASE_URL`: direct connection cho migration, backup và tác vụ cần một session ổn định. Không dùng session-level lock hoặc LISTEN/NOTIFY trên transaction pool. [Pooling](https://neon.com/docs/connect/connection-pooling).
- Phát triển và thử migration/import trên branch riêng; production có branch riêng. Kiểm tra migration và phát hành schema bằng migration đã version hóa, không coi branch dữ liệu là cách tự merge dữ liệu vào production. [Branching](https://neon.com/docs/introduction/branching).
- Ingest BCTC theo batch, có staging/version; index theo mã/kỳ/metric. Tin tức index theo mã và ngày công bố; chỉ lấy cột cần thiết, phân trang ở server.
- Lưu nến ngày đã đóng và dữ liệu tổng hợp cần thiết. Bản đầu không ghi mọi tick SSI vào Neon; giá live được worker gom/cập nhật có giới hạn để tránh biến stream thành ghi database mỗi tick.
- Neon Realtime không thay nguồn SSI market stream. Bản đầu giữ SSI → worker → SSE; database phục vụ lịch sử, tin và số liệu tài chính.
- Chọn region gần backend; đo dung lượng import, độ trễ và tải thực trước khi chọn gói. Chưa cam kết gói miễn phí đủ cho kho dữ liệu hoặc lượng người dùng dự kiến.

### 5.2. Yêu cầu dự án triển khai được

“Deploy được” là tiêu chí bàn giao app, không chỉ là có giao diện chạy trên máy phát triển:

| Thành phần | Yêu cầu triển khai |
|---|---|
| Web | Build Next.js production thành công; cấu hình API/SSE origin; deploy Vercel với biến môi trường tương ứng |
| API | Docker image chạy FastAPI ở production, có health/readiness endpoint; HTTPS qua hạ tầng hosting; CORS chỉ cho origin ứng dụng đã cấu hình |
| Worker | Entry point riêng cho SSI stream và job/scheduler; tự khởi động lại, heartbeat, checkpoint; không phụ thuộc terminal trên máy cá nhân |
| Database | Migration Alembic và lệnh import arminer idempotent; thử trên branch Neon trước khi chạy production |
| PDF | Đóng gói Chromium/font tiếng Việt và dịch vụ render trong container phù hợp; không phụ thuộc Chrome cài tay trên máy tác giả |
| File | Raw Parquet, manifest và file export có lưu trữ bền vững/TTL rõ ràng; đường dẫn temp chỉ dùng trong lúc xử lý |
| Cấu hình | `.env.example` không có secret; mô tả `DATABASE_URL`, `DIRECT_DATABASE_URL`, origin, SSI credentials và đường dẫn dữ liệu; key LLM vẫn do người dùng nhập theo yêu cầu |
| Tài liệu vận hành | Hướng dẫn từ clone → cấu hình → migration → import → build → deploy → smoke test; cách backup/restore và rollback app/data |
| Kiểm tra phát hành | CI chạy build/check cần thiết; smoke test trên môi trường triển khai thật cho tra cứu, tin 30 ngày, stream, Excel/PDF và backtest |

Không yêu cầu toàn bộ backend chạy trên Vercel. Không dùng dev server, dữ liệu chỉ tồn tại trên máy cá nhân hoặc tác vụ cron phải bấm tay làm cấu hình production.

### 5.3. Thiết kế và kiểm tra frontend

Quy trình đã chọn: **`frontend-design` thiết kế → triển khai UI → `web-design-guidelines` review code → Playwright kiểm tra tương tác và ảnh chụp**. Hai skill không thay Next.js/Tailwind. Chưa có code frontend trong `project` nên hiện chưa có kết quả audit UI.

Skill thiết kế lấy từ [Anthropic frontend-design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md), đã cài local. Skill review dùng bản guideline đi kèm `web-design-guidelines`, không tự thay bằng quy tắc từ một trang khác.

Định hướng ban đầu: dashboard nghiên cứu bằng tiếng Việt, ưu tiên đọc số liệu và đối chiếu bằng chứng. Trang đầu mở bằng thị trường/biểu đồ có ích thay vì hero quảng cáo lớn. Trước khi viết UI, chốt token màu, font có đủ tiếng Việt, thang chữ, khoảng cách, mật độ bảng và wireframe desktop/mobile theo `frontend-design`; kiểm tra thiết kế với nội dung thật của sản phẩm.

Tiêu chí review tối thiểu:

- Điều hướng/link/button đúng semantic; form có label; icon button có tên truy cập; mọi chức năng chính dùng được bằng bàn phím, focus luôn thấy và không bị header che.
- Số dùng tabular numerals, định dạng bằng `Intl.NumberFormat`; thời gian bằng `Intl.DateTimeFormat` với múi giờ phù hợp. Màu tăng/giảm đi cùng dấu/nhãn, không truyền ý nghĩa chỉ bằng màu.
- Biểu đồ có tên, đơn vị, kỳ, nguồn và cách xem số liệu tương đương dạng bảng; bảng có header rõ và scroll ngang trong vùng bảng trên mobile.
- Danh sách dài dùng phân trang/ảo hóa thích hợp; không render cả kho dữ liệu vào DOM. Tab, bộ lọc và phân trang có deep-link qua URL; API key tuyệt đối không nằm trong URL.
- Loading/empty/error/stale có thông điệp và hành động rõ; cập nhật bất đồng bộ quan trọng có thông báo phù hợp cho công cụ hỗ trợ, không đọc liên tục mọi tick giá.
- Tôn trọng reduced motion, không nhấp nháy theo mọi tick; modal giữ/hoàn trả focus và đóng được; không khóa zoom hoặc chặn paste key.
- Ảnh có kích thước và alt phù hợp; tránh layout shift; xử lý tên doanh nghiệp/tiêu đề tin dài, chế độ sáng/tối và native form controls.

Khi có code, review theo file/dòng như skill yêu cầu và sửa các lỗi trước nghiệm thu; không đánh dấu đạt chỉ vì đã ghi checklist vào tài liệu.

## 6. Nhập dữ liệu và hợp đồng giao tiếp

### 6.1. Luồng nhập độc lập

1. Arminer là **nguồn upstream phục vụ chuẩn bị dữ liệu**, không phải dịch vụ bắt buộc chạy cùng website.
2. Xuất/copy bộ BCTC năm, kết quả tỷ số và catalog công thức sang gói nhập có manifest, checksum, thời điểm và phiên bản.
3. Import vào staging; kiểm tra mã/sàn, kỳ, đơn vị, trùng dòng, mapping và độ phủ; dòng xung đột được giữ để xử lý thay vì chọn tùy tiện.
4. Xuất báo cáo kiểm tra; chỉ chuyển phiên bản đạt yêu cầu thành bộ đang phục vụ. Có thể quay lại phiên bản trước.
5. SSI bổ sung danh mục/giá/số cổ phiếu/sự kiện quyền; ingest tin riêng. Không thay số BCTC khi cập nhật giá.
6. Theo dõi lần nhập thành công, tuổi dữ liệu và lý do nguồn thiếu. Không quảng bá cập nhật BCTC mới nếu chưa có bộ nguồn mới.

Chỉ lấy **dữ liệu và sản phẩm xuất** của dự án cũ cho runtime mới. Không gắn nguyên Studio, module tự cấu hình môi trường hoặc scraper nặng vào request frontend. Bridge xuất dữ liệu nếu cần là công cụ chuẩn bị riêng, không phải dependency của website đang chạy.

### 6.2. Nhóm dữ liệu tối thiểu

| Nhóm | Thông tin phải giữ |
|---|---|
| Mã chứng khoán | Mã chuẩn, tên, loại chứng khoán, sàn, trạng thái niêm yết, ngành và nguồn mapping |
| Tài chính | Mã, FY/kỳ, loại báo cáo, item_code/tên gốc, giá trị, đơn vị/basis, nguồn và phiên bản nhập |
| Tỷ số | Metric ID, giá trị, kỳ, công thức/phiên bản, đầu vào, trạng thái áp dụng và lý do thiếu |
| Giá | Mã/chỉ số, timeframe, timestamp, OHLCV, nguồn, trạng thái nến đóng và basis điều chỉnh |
| Tin | URL, nguồn, tiêu đề, thời điểm công bố/thu thập, độ chính xác ngày, mã liên quan, trạng thái gán/khử trùng và coverage/job 30 ngày |
| Run/export | Job ID, cấu hình, dữ liệu/thuật toán phiên bản, trạng thái, kết quả hoặc lỗi |
| Nhận định AI | Gói dữ kiện trong phiên, provider/model, thời điểm, kết quả kiểm tra; không gồm key |

`published_at` của BCTC chưa có từ nguồn local thì phải để unknown, không dùng `imported_at` thay thế. Ngày thu thập, ngày giao dịch, kỳ báo cáo và ngày tạo PDF có ý nghĩa khác nhau.

### 6.3. Giao diện API dự kiến

Prefix đề xuất `/api/v1`; đây là interface cho bản mới, không phải API arminer hay SSI đã có.

| Nhóm | Giao diện dự kiến |
|---|---|
| Danh mục | `GET /symbols`, `GET /stocks/{ticker}/profile` |
| Thị trường | `GET /market/overview`, `GET /indices/{code}/prices`, `GET /market/stream` (SSE) |
| Ngành | `GET /sectors`, `GET /sectors/{id}`, `GET /stocks/{ticker}/peers` |
| Tài chính | `GET /stocks/{ticker}/financials`, `/ratios`, `/overview` |
| Giá/kỹ thuật/tin | `GET /stocks/{ticker}/prices`, `/technical`, `/news` |
| Backtest | `GET /strategies`, `POST /backtests`, `GET /backtests/{id}` |
| AI | `POST /stocks/{ticker}/ai-analysis`; chỉ gọi khi người dùng yêu cầu, key không đi trong URL |
| Export | `POST /exports` với mã, kỳ, định dạng và snapshot; `GET /exports/{id}` trả trạng thái/file |
| Chất lượng | `GET /data/status`, `/data/coverage` |

Response phân biệt loading ở client, empty, missing, stale, failed; số thiếu không được đổi thành 0. Các endpoint số liệu dùng cùng metric catalog và snapshot basis để web, Excel, PDF nhất quán.

API tin tức mặc định `GET /api/v1/stocks/{ticker}/news?days=30&page=1&page_size=10`, trả `items`, cửa sổ `from/to/as_of`, tổng số đã biết, `last_updated` và trạng thái coverage/đợt thu thập. Browser chỉ đọc cache/database; backfill thiếu chạy bằng job server đã khử trùng, không tạo thêm job giống nhau mỗi lần reload. Kết quả rỗng không che giấu trạng thái chưa thu thập xong.

Key SSI chỉ cấu hình ở backend. Trước khi mở sản phẩm cho người dùng, xác nhận quyền hiển thị/phân phối tương ứng gói SSI; tài liệu API không thay thế điều kiện sử dụng của key. Bản đầu không có tài khoản ứng dụng; các kết quả AI/backtest/export không được đặt vào danh sách công khai. Job riêng dùng token truy cập ngẫu nhiên và thời hạn; nếu cần lịch sử nhiều thiết bị thì bổ sung tài khoản ở giai đoạn sau.

## 7. Lộ trình triển khai đề xuất

| Giai đoạn | Làm gì | Điều kiện hoàn thành |
|---|---|---|
| 1. Nền dữ liệu | Import arminer, catalog chỉ số, chuẩn hóa, database Neon; thử SSI read-only và kiểm tra price basis | Có báo cáo coverage, đối soát mẫu, version/rollback; migration/import thử trên branch riêng; xác nhận scope SSI |
| 2. Sản phẩm tra cứu | Thiết kế frontend theo skill, trang chủ, realtime, ngành, hồ sơ, BCTC/ratios, chart, nguồn, tin 30 ngày và Excel | Nhập mã xem được dữ liệu không LLM; tin có coverage/ngày; realtime có stale; Excel khớp web; review guideline và build production đạt |
| 3. Phân tích định lượng | Bộ kỹ thuật, peer, mở rộng chất lượng tin, backtest từng mã và benchmark | Chỉ báo/quy tắc có test; không nhìn trước dữ liệu; công bố chi phí và basis lịch sử |
| 4. Báo cáo và AI | PDF đầy đủ, AI BYOK theo yêu cầu, thêm phần AI vào báo cáo đã chốt dữ kiện | Không key vẫn xuất PDF; key không lưu; không gọi AI ngầm; lỗi AI không ảnh hưởng tính năng khác |

Giai đoạn 2 là bản dùng thử dữ liệu; chỉ gọi là hoàn tất phạm vi sản phẩm đã nêu khi có cả giai đoạn 3 và 4. Không dùng cách chia giai đoạn để bỏ các tính năng đã yêu cầu.

Mỗi giai đoạn phải có đường deploy tái lập; trước khi bàn giao sản phẩm hoàn chỉnh, chạy smoke test trên URL triển khai thật với database Neon và worker đang hoạt động.

Chưa đưa vào bản đầu: giao dịch tự động, kết nối tài khoản chứng khoán, short/margin, tối ưu chiến lược tự động, backtest danh mục theo BCTC, watchlist đồng bộ, thanh toán và quản trị người dùng. Không tự thêm LLM làm dependency cho công thức tài chính hoặc hiển thị số liệu.

## 8. Kiểm tra và tiêu chí nghiệm thu

| Nhóm | Tình huống cần kiểm tra |
|---|---|
| Import arminer | Mẫu phi tài chính, ngân hàng, chứng khoán, UPCOM; FY thiếu; trùng/xung đột item; chuẩn hóa HSX/HOSE; không làm mất giá trị 0 hợp lệ |
| Tỷ số | Đối chiếu kết quả xuất arminer; ROA/ROE đúng mẫu số công bố; không áp chỉ số phi tài chính cho ngân hàng; thiếu đầu vào không thành 0 |
| SSI | Key đúng phiên bản/scope; refresh token; phân trang lịch sử; 204/429/timeout; file link hết hạn; reconnect và subscribe lại; timestamp/đơn vị chính xác |
| Realtime | Mất stream có stale; không đổi nến đóng; không mở một kết nối SSI cho từng browser; không nhân đôi volume khi nhận lại message |
| Hồ sơ/ngành | Tên không dấu; mã không tồn tại; mã chỉ có giá; peer cùng kỳ/basis, loại chính mã; thiếu năm mã phải fallback hoặc báo thiếu |
| Excel/PDF | Từng mã/kỳ; tiếng Việt; đơn vị, công thức, nguồn; số khớp màn hình/snapshot; PDF không có AI vẫn hữu ích; render lỗi có bản in |
| Backtest | Warm-up; tín hiệu t không khớp trước t+1; giao dịch bị hạn chế; dữ liệu lỗi/giá 0; chi phí/tiền dư/lô; sự kiện quyền; benchmark cùng cửa sổ; run tái lập được |
| Tin tức | Biên đúng 30 ngày, ngày tương lai/không rõ; tin trùng, mã trùng từ thông dụng; backfill pending/partial/failed; xem thêm; refresh không tạo job trùng; nguồn lỗi không làm hỏng hồ sơ |
| AI | Chưa bấm thì không gọi; không key vẫn tra cứu/export; key lỗi/quota; số và dẫn chứng không hợp lệ; dữ liệu thiếu; không tự gọi lại khi xuất PDF; không lưu/log key |
| Quyền riêng tư | Job ID không cho xem kết quả người khác; token tải có hạn; URL/log không chứa key; nội dung AI được gửi kèm PDF chỉ khi người dùng chọn |
| Vận hành | Build production, container restart, secret/env, migration trên branch Neon, import lại không trùng; refresh, coverage, job treo, backup/restore; smoke test URL deploy thật |
| UI | Thiết kế bằng frontend-design; audit code bằng web-design-guidelines; Playwright desktop/mobile, bảng ngang, loading/empty/error/stale, keyboard/focus, reduced motion, màu và chú giải |

Các kiểm tra trong bảng là yêu cầu cho lần xây app, **chưa được thực thi trong công việc viết file**. Việc khảo sát hiện tại đã kiểm tra source, catalog tỷ số, schema/độ phủ Parquet và tài liệu SSI; chưa chứng minh chất lượng mọi con số hoặc quyền truy cập của key thực tế.

## 9. Những điểm chưa được nguồn hiện tại giải quyết

- Dữ liệu tài chính mới hơn FY2025, báo cáo quý, ngày công bố thực và lịch sử chỉnh sửa BCTC.
- Basis điều chỉnh lịch sử giá SSI, sự kiện quyền đủ chi tiết để tái lập và dữ liệu benchmark tương thích.
- Độ sâu metadata SSI, đủ ICB bốn cấp và khác biệt mapping so arminer; không suy diễn từ một `icbCode` đơn lẻ thành cả cây ngành.
- Chất lượng các công thức/mapping tỷ số trên từng loại doanh nghiệp; cần đối soát trước khi tổng hợp.
- Quyền key SSI, hạn mức/chi phí dịch vụ, điều kiện hiển thị cho người dùng; nơi chạy backend container, gói Neon, dung lượng và ngân sách triển khai. Database đã chọn Neon nhưng chưa tạo project/branch hoặc nhập dữ liệu.
- AI có thể tạo nhận định thiếu chính xác dù đã kiểm tra số; không có backtest nào trong bản đầu xác nhận nhãn mua/bán do LLM tạo.

Tài liệu này là đặc tả riêng cho sản phẩm mới. Tài liệu [khảo sát Invest System](INVEST_SYSTEM_FEATURES_AND_TECH_STACK.md) tiếp tục giữ vai trò tham khảo dự án gốc; không coi toàn bộ tính năng hoặc quyết định trong đó là yêu cầu mặc định của sản phẩm này.
