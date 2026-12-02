# Bằng chứng kiểm thử

Cập nhật 02/12/2026, trên commit đang ở `main`. Bốn lớp kiểm thử: test tự động, đối chiếu số liệu với nguồn, thử lỗi, và chạy thật trên dữ liệu SSI và bản demo công khai.

## 1. Test tự động

| Lệnh (thư mục) | Kết quả |
|---|---|
| `pytest -q` (`services/backend`) | **163 test, 0 fail**. Máy chỉ cài gói cơ bản: 158 passed, 5 skipped |
| `ruff check src tests --select F` | sạch |
| `alembic upgrade head` trên SQLite mới | thành công (CI) |
| `node --test --experimental-strip-types tests/*.mjs tests/*.cjs` (`apps/web`) | **25 pass, 0 fail** |
| `tsc --noEmit`, `next build` (`apps/web`) | sạch, build production thành công |

**Vì sao số "skipped" khác nhau giữa các máy.** Tổng luôn là 163 test backend. 5 test chỉ chạy khi có thư viện tùy chọn, nếu thiếu thì pytest bỏ qua thay vì báo lỗi:

| Test | Cần thư viện |
|---|---|
| `test_ai_config.py:136`, `test_fundamental.py:547` | `google-genai` (extra `recommendations`) |
| `test_ml.py:150` | `joblib` |
| `test_ml.py:332`, `test_ml.py:416` | `scikit-learn` |

Vì vậy kết quả hợp lệ có thể là 158/5 (gói cơ bản), 161/2 (có `google-genai` và `joblib`) hoặc 163/0 (đủ thư viện ML). Số passed cộng skipped luôn bằng 163 và không có test nào fail.

CI (`.github/workflows/ci.yml`) chạy các lệnh trên ở mỗi push và pull request: pytest, ruff, migration, typecheck, test web, build web, kiểm tra dịch vụ PDF.

| Nhóm (file) | Số test | Nội dung chính |
|---|---|---|
| `test_fundamental.py` | 43 | Định giá theo loại doanh nghiệp, Gordon/P/B hợp lý, phần bù ngân hàng, mức sàn Ke, nhóm so sánh hẹp nhất ≥ 3 mã, bỏ EV khi bảng cân đối thiếu, ngưỡng nhãn, giới hạn độ tin cậy khi chênh lệch trên 40%, lý do khi nhóm điểm bị loại, câu giải thích trung tính, ghi giá theo khối và lịch sử điều chỉnh giá, API chỉ đọc |
| `test_ml.py` | 22 | Pipeline nghiên cứu ML, migration lên/xuống, khóa tác vụ |
| `test_research_commentary.py` | 11 | Nhận định chỉ dùng số đã tính, kiểm tra placeholder |
| `test_news.py` | 10 | Thu tin, gộp trùng, phân loại khớp nguyên từ, mã dễ nhầm |
| `test_risk.py` | 9 | Biến động × √250, sụt giảm lớn nhất, thanh khoản, beta, phiên vượt biên độ |
| `test_reports.py` | 9 | Báo cáo, cảnh báo cho mặc định lịch sử, P/B hợp lý và chênh lệch trên 40% |
| `test_market_backtests.py` | 9 | Tổng hợp NAV, tỷ lệ thắng, phân trang, SHA cache, công bố nguyên tử |
| `test_rule_recommendations.py` | 8 | Quy tắc kỹ thuật, chống nhìn trước dữ liệu |
| `test_foundation.py` | 8 | Nhập bundle, catalog, API nền |
| `test_ssi.py` | 7 | Token, retry 429 (1–2–4 s), phân trang 89 ngày, lỗi 401/403 |
| `test_ai_config.py` | 6 | Cấu hình AI, ẩn khóa ở môi trường production |
| `test_market_dashboard.py` | 5 | Bản đồ nhiệt, phiên cũ |
| `test_universe.py` | 4 | Rổ VN30, nhóm cùng ngành, cache CDN chỉ cho endpoint đọc |
| Còn lại (`company_type`, `report_storage`, `report_content`, `peer_table`, `sectors`) | 12 | Phân loại doanh nghiệp, lưu báo cáo, nội dung PDF, thống kê ngành (trung vị bỏ ROE = 0 khi thiếu BCTC, lợi nhuận cùng mẫu, chỉ số ngành theo vốn hóa) |
| Web: `technical-chart.test.cjs` | 9 | RSI/MACD/Bollinger ở trình duyệt khớp backend tới 1e-9 |
| Web: `rating`, `report-charts`, `pdf-policy` | 8 | Đổi mã nhãn sang nhãn hiển thị, cờ chênh lệch trên 40%, biểu đồ báo cáo, chính sách URL của trình kết xuất PDF |
| Web: `ui-helpers` | 8 | Thước giá (bi quan–lạc quan, giá hợp lý, giá hiện tại cùng một trục), đếm nhãn cho chip tóm tắt VN30, giãn nhãn ba kịch bản không chồng nhau, tìm từ điển không dấu và lọc theo nhóm, độ rộng thị trường và cổ phiếu nổi bật chỉ tính mã có phiên mới nhất, nhóm định giá/lọc/sắp xếp của trang VN30, đường sụt giảm và cắt kỳ của biểu đồ backtest, mô phỏng định giá (dựng lại đúng kịch bản bi quan/lạc quan của DCF, giá gốc không đổi khi giữ nguyên giả định, ma trận và mức ảnh hưởng) |

## 2. Đối chiếu số liệu

| Kiểm tra | Kết quả |
|---|---|
| Giá đã điều chỉnh cổ tức/chia tách | 30 mã VN30, 30/11/2023–30/11/2026, trên SSI và nguồn backtest: không có phiên giảm vượt biên độ sàn; hai nguồn khớp. 197 mã VN30 và nhóm cùng ngành: HOSE/HNX sạch; 39 mã UPCoM ít giao dịch chưa kết luận ([chi tiết](market-rule-backtests.md)) |
| VN-Index so với rổ backtest | VN-Index +51,0%; VN30 tỷ trọng bằng nhau +85,5%; rổ 562 mã tỷ trọng bằng nhau −2,4%: chênh lệch do cách tính tỷ trọng |
| Chỉ báo trình duyệt và backend | Khớp tới 1e-9 (test tự động) |
| Danh sách VN30 | Thay đổi kỳ 7/2026 (thêm MCH, TCX; loại TPB, PLX) khớp nhiều nguồn báo chí trích HOSE ngày 15/07/2026 |

## 3. Chạy thật và bản demo

| Kiểm tra | Kết quả |
|---|---|
| Phân tích VN30 trên database demo | 30/30 `ready`; phân bố nhãn: 9 / 3 / 3 / 2 / 6 / 7 (thấp rõ rệt → chưa đủ cơ sở), trùng với bản chạy trên máy |
| Hiệu chỉnh khi chạy dữ liệu thật | MBB +73,8% → +43,9%; ACB +66,7% → +35,4%; MWG +82,7% → +57,1%; VPL −90,2% → “Chưa đủ căn cứ” (bảng cân đối thiếu chỉ tiêu) |
| Lần chạy cập nhật hằng ngày trên database demo | `recommendations daily --universe VN30 --with-peers`: 7,5 phút, 0 lỗi thu thập, 0 lỗi phân tích |
| Thời gian phản hồi API (không trúng cache) | Trước khi chuyển region: VN30 36–42 s, rủi ro VCB 4,3 s, định giá VCB 3,4 s. Sau khi chạy API ở `sin1` cạnh Neon: 1,7–2,9 s, 0,6–0,9 s, 0,3 s. Trúng cache CDN: khoảng 1 s |
| Giao diện | Ảnh chụp Chrome headless: VN30 ở 390 px hiện 30 thẻ, không tràn ngang; trang VCB hiện ghi chú mức sàn chi phí vốn; khối ML ẩn trên demo |

## 4. Thử lỗi

| Tình huống | Cách xử lý (có test hoặc kiểm tra tay) |
|---|---|
| Chưa có khóa SSI, khóa sai quyền (401/403) | Thông báo nguyên nhân; trang BCTC vẫn dùng được |
| SSI giới hạn lượt gọi (429) | Thử lại sau 1, 2, 4 giây; sau đó dùng dữ liệu đã lưu kèm nhãn “dữ liệu cũ” |
| API chậm hoặc treo | Sau 8 giây hiện dòng “máy chủ đang khởi động”; sau 30 giây dừng chờ, báo lỗi và có nút **Thử lại** |
| Mã không tồn tại, không có giá, BCTC rỗng, phiên thiếu | Thông báo riêng từng trường hợp, không để trang trống |
| Độ tin cậy định giá thấp | Hiện “Chưa đủ căn cứ” thay vì con số chênh lệch nổi bật |
| Chênh lệch trên 40% | Độ tin cậy tối đa TRUNG BÌNH, dấu `*` và ghi chú rằng con số phản ánh giả định; báo cáo PDF có cảnh báo riêng |
| Workflow chưa có secret | Ghi thông báo và bỏ qua, không báo lỗi |
