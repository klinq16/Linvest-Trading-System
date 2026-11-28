# Invest System — Tổng hợp tính năng, tech stack và đề xuất xây dựng

Ngày khảo sát: **29/11/2026**, múi giờ Asia/Saigon. Đối tượng: mã nguồn `../invest-system` tại commit `b84273c` và website [Invest System](https://invest-system-silk.vercel.app). Đây là tài liệu phân tích và định hướng xây dựng, không phải báo cáo kiểm toán tài chính hoặc xác nhận hiệu quả đầu tư.

## 1. Kết luận và phương pháp

Invest System là website nghiên cứu cổ phiếu Việt Nam theo chuỗi **vĩ mô → ngành → doanh nghiệp → định giá → khuyến nghị → báo cáo**. Giá trị chính nằm ở việc kết nối dữ liệu, phép tính có thể giải thích và nguồn gốc từng chỉ tiêu; giao diện là lớp trình bày của hệ thống này.

Để xây website tương tự, phương án mặc định là giữ **Next.js + React + TypeScript cho web, FastAPI + Python cho phân tích, Parquet/JSON cho snapshot và Vercel Blob cho phân phối dữ liệu**. MVP nên ưu tiên tra cứu thị trường, ngành và cổ phiếu có nguồn rõ ràng; bổ sung xếp hạng, mô phỏng định giá và báo cáo ở giai đoạn tiếp theo. AI và backtest không phải điều kiện để website hoạt động.

Đã đọc và áp dụng [skill REA](../rea/.agents/skills/reverse-engineer-anything/SKILL.md) từ [repository morluto/rea](https://github.com/morluto/rea), bản local `21cfc809b`. Skill hướng dẫn dùng công cụ đọc repository thông thường khi có đầy đủ source; không cần chạy engine phân tích binary hoặc cài REA MCP. Playwright MCP được dùng để quan sát website, không tạo AgentEnv hay REA Evidence bundle.

Quy ước bằng chứng trong tài liệu:

- **[S] Source:** được xác nhận qua mã nguồn/cấu hình; không mặc nhiên chứng minh đã hoạt động trên production.
- **[R] Runtime:** đã quan sát trên website trong phiên khảo sát; chỉ có giá trị tại thời điểm và mẫu được xem.
- **[ĐX] Đề xuất:** lựa chọn dành cho website mới, không phải tính năng hiện có.
- **Chưa kiểm chứng:** phần chưa chạy, chưa thao tác hoặc chưa có dữ liệu đủ để kết luận.

Mã nguồn local và production chưa được chứng minh cùng commit. Các con số dưới đây là ảnh chụp khảo sát, không phải dữ liệu được xác thực độc lập với nhà cung cấp. Các liên kết mã nguồn là đường dẫn tương đối từ file này.

## 2. Người dùng và luồng sử dụng

Đối tượng suy ra từ giao diện: nhà đầu tư cá nhân, người nghiên cứu doanh nghiệp và người cần xuất báo cáo phân tích bằng tiếng Việt. Website được tổ chức như công cụ nghiên cứu công khai; trong các trang và API đã khảo sát không thấy luồng đăng nhập, mua gói, quản trị người dùng hay đặt lệnh giao dịch.

| Luồng | Các bước | Kết quả |
|---|---|---|
| Nghiên cứu từ trên xuống | Tổng quan → ngành ưu tiên → ngành chi tiết → cổ phiếu | Hiểu bối cảnh và vị thế doanh nghiệp |
| Tìm mã cụ thể | Tìm mã/tên công ty → hồ sơ → BCTC/chỉ số/định giá | Kiểm tra luận điểm và nguồn số liệu |
| Sàng lọc | Cơ hội → lọc sàn, ngành, thanh khoản, độ tin cậy → hồ sơ | Danh sách ứng viên và lý do xếp hạng |
| So sánh | Nhập nhiều mã → bảng chỉ số → đường giá chuẩn hóa | Đối chiếu tối đa 8 doanh nghiệp |
| Xuất nghiên cứu | Hồ sơ → báo cáo → chọn mục, số năm, mẫu → in/tải PDF | Báo cáo có biểu đồ, số liệu và phụ lục |
| Kiểm tra dữ liệu | Nguồn → trạng thái nguồn, độ phủ; hồ sơ → nhật ký nguồn | Nhận biết số liệu cũ, thiếu hoặc không hợp lệ |

## 3. Danh mục tính năng

### 3.1. Các trang chính

Tất cả nhóm trang trong bảng đã được mở bằng Playwright và quan sát nội dung sau khi tải. Bộ lọc, tải file và các nhánh lỗi được mô tả chủ yếu theo source; không khẳng định đã kiểm thử hết thao tác.

| Trang | Nội dung và hành vi hiện có | Đầu vào/đầu ra đáng chú ý | Bằng chứng |
|---|---|---|---|
| `/` — Tổng quan | VN-Index, biểu đồ, độ rộng, vốn hóa, độ phủ ngành/BCTC, vĩ mô Việt Nam; nhóm ngành ưu tiên/thận trọng; preview cơ hội; treemap và bảng ngành | Treemap chọn 1 ngày, 1 tháng, 3 tháng, YTD, 1 năm; drill-down ngành tới mã, breadcrumb | [S: trang chủ](../invest-system/app/page.tsx), [S: Charts](../invest-system/components/Charts.tsx); [R: trang chủ](https://invest-system-silk.vercel.app/) |
| `/co-hoi` — Cơ hội | Xếp hạng theo điểm tổng hợp, hòa điểm xét upside rồi thanh khoản; nhóm đủ điều kiện và theo dõi; lý do chưa đủ điều kiện | Tìm mã/tên, sàn, ngành, GTGD TB20, rating, confidence, upside và vốn hóa tối thiểu; xóa lọc, CSV | [S: trang cơ hội](../invest-system/app/co-hoi/page.tsx), [S: builder](../invest-system/scripts/build_opportunities.py); [R: cơ hội](https://invest-system-silk.vercel.app/co-hoi) |
| `/thi-truong` — Toàn thị trường | Danh mục mã, tên, ngành, giá, vốn hóa, P/E, P/B, ROE, hiệu suất và kỳ BCTC | Tìm kiếm, sàn, thanh khoản; sắp theo vốn hóa/thanh khoản/YTD/1N/ROE/P/E; phân trang 100 mã; CSV toàn bộ kết quả lọc yêu cầu tối đa 2.000 dòng | [S: trang thị trường](../invest-system/app/thi-truong/page.tsx); [R: thị trường](https://invest-system-silk.vercel.app/thi-truong) |
| `/nganh` — Danh sách ngành | Cây ICB cấp 1–4; số mã, thanh khoản, vốn hóa, hiệu suất, P/E/P/B trung vị, P/E gộp, ROE và điểm ngành; giải thích phương pháp | Chọn cấp ICB, sàn hoặc HOSE+HNX, ngành cha; ngưỡng số mã, vốn hóa và mã đủ thanh khoản | [S: danh sách ngành](../invest-system/app/nganh/page.tsx); [R: ngành](https://invest-system-silk.vercel.app/nganh) |
| `/nganh/[slug]` — Chi tiết ngành | Breadcrumb; KPI; chỉ số ngành gia quyền vốn hóa so VN-Index; histogram P/E, P/B; scatter P/B–ROE; ngành con và bảng thành viên | Lọc thành viên theo sàn/đủ thanh khoản; CSV; chuyển sang mã hoặc ngành con | [S: chi tiết ngành](../invest-system/app/nganh/[slug]/page.tsx); [R: mẫu CNTT](https://invest-system-silk.vercel.app/nganh/1-cong-nghe-thong-tin) |
| `/stock/[ticker]` — Hồ sơ | Giá, loại doanh nghiệp, ICB, nguồn và ngày dữ liệu; rating, mục tiêu; 10 tab chi tiết bên dưới | `?tab=...` mở trực tiếp tab; phím 1–9 đổi 9 tab đầu; liên kết báo cáo | [S: hồ sơ](../invest-system/app/stock/[ticker]/page.tsx); [R: FPT](https://invest-system-silk.vercel.app/stock/FPT) |
| `/so-sanh` — So sánh | Bảng chỉ số cơ bản, định giá, tăng trưởng, hiệu suất, rating và điểm từng nhóm; biểu đồ giá 1 năm gốc 100 | Thêm/xóa mã, khử trùng, tối đa 8; URL `?ma=FPT,CMG`; lỗi riêng từng mã; CSV qua bảng chung | [S: so sánh](../invest-system/app/so-sanh/page.tsx); [R: FPT/CMG](https://invest-system-silk.vercel.app/so-sanh?ma=FPT,CMG) |
| `/vi-mo` — Vĩ mô | GDP, CPI, tín dụng, lãi suất, tỷ giá, trái phiếu; lịch sử World Bank; bối cảnh FRED và nhận định theo quy tắc | Chọn tác động lên phi tài chính/ngân hàng/chứng khoán/bảo hiểm/BĐS; điểm trong nước, quốc tế và tổng hợp | [S: vĩ mô](../invest-system/app/vi-mo/page.tsx), [S: MacroPanel](../invest-system/components/MacroPanel.tsx); [R: vĩ mô](https://invest-system-silk.vercel.app/vi-mo) |
| `/backtest` — Đánh giá chiến lược | Đường vốn, benchmark, CAGR, Sharpe, drawdown, turnover, PSR/DSR, IC, độ nhạy và lát walk-forward; hiển thị hạn chế | Đọc JSON đã tính sẵn; không có nút chạy backtest tương tác hoặc API chạy theo yêu cầu | [S: backtest](../invest-system/app/backtest/page.tsx); [R: backtest](https://invest-system-silk.vercel.app/backtest) |
| `/report/[ticker]` — Báo cáo | Trang báo cáo in được, mẫu đầy đủ/tóm tắt; doanh nghiệp, định giá, kỹ thuật, vĩ mô, ngành, tin và phụ lục | Chọn mục, 3/5/7 năm; `sections`, `years`, `template` trong URL; in trình duyệt và tải PDF server | [S: báo cáo](../invest-system/app/report/[ticker]/page.tsx), [S: PDF](../invest-system/app/api/pdf/route.ts); [R: mẫu FPT](https://invest-system-silk.vercel.app/report/FPT?sections=company,valuation&years=3) |
| `/nguon` — Nguồn | Kiểm tra kết nối nguồn từ server, độ trễ, trạng thái; nguồn tin và audit; độ phủ BCTC theo sàn; mã thiếu, mã hủy niêm yết và quy ước dữ liệu | Phân biệt nguồn live, cache/đóng gói và nguồn chỉ dùng local; kiểm tra có thể mất thời gian gọi mạng | [S: nguồn](../invest-system/app/nguon/page.tsx); [R: nguồn](https://invest-system-silk.vercel.app/nguon) |

### 3.2. Mười tab trong hồ sơ cổ phiếu

Nguồn cho toàn bộ bảng: [trang hồ sơ](../invest-system/app/stock/[ticker]/page.tsx), [service phân tích](../invest-system/src/invest_system/web/service.py), [Sensitivity](../invest-system/components/Sensitivity.tsx). Phần tổng quan FPT đã quan sát runtime; các tab còn lại được xác nhận bằng source, chưa kiểm thử từng tương tác.

| Tab | Tính năng |
|---|---|
| Tổng quan | Giá mục tiêu bear/base/bull, upside, điểm /100, vốn hóa, P/E FY và TTM, P/B, ROE, tăng trưởng LNST; luận điểm, rủi ro; 7 nhóm điểm và trọng số thực dùng; độ tin cậy định giá |
| Vĩ mô | Tái sử dụng MacroPanel theo loại doanh nghiệp |
| Ngành | Peer ICB4; nếu dưới 5 mã đủ thanh khoản thì lùi ICB3 → ICB2 → ICB1; phân vị doanh nghiệp; histogram P/E, scatter P/B–ROE và bảng peer |
| BCTC | Kết quả kinh doanh, cân đối kế toán, lưu chuyển tiền tệ **năm**; chọn 3/5/8/10 năm; giá trị, common-size hoặc YoY; xuất CSV; nhãn và mã chỉ tiêu gốc |
| Chỉ số tài chính | Nhóm chỉ số theo năm và công thức khi rê chuột; xử lý theo loại doanh nghiệp |
| Định giá | Giá trị từng phương pháp, ba kịch bản, trọng số, giả định và lý do loại; slider P/E, P/B, Ke, g tùy phương pháp; đặt lại giả định |
| Kỹ thuật | Nến ngày, volume; kết quả MACD + RSI thích ứng + Ichimoku; vùng mua, cắt lỗ, mục tiêu, R/R và lý do; cần ít nhất 120 phiên cho phân tích |
| Tin tức | Tin gán mã từ CafeF/RSS; nguồn, ngày, liên kết, lý do gán; nhãn cảm xúc, số tin tích cực/tiêu cực; tin vĩ mô liên quan |
| Tài liệu BCTN | Danh sách PDF theo năm, tên file, dung lượng; liên kết Zenodo và mẫu URL CafeF CDN; liên kết suy ra có thể không còn tồn tại |
| Dữ liệu & nguồn | Kiểm tra PASS/WARN/FAIL, độ phủ, nhật ký source/as_of/fetched_at, ánh xạ chỉ tiêu chuẩn với item_code và ghi chú |

Slider định giá tính ngay trong browser. Nó **giữ nguyên DCF, EV/EBITDA và trọng số từ server**, không chạy lại toàn bộ mô hình hoặc cập nhật khuyến nghị chính thức. BCTC quý được dùng để xây TTM; không nên mô tả tab BCTC hiện tại như trình xem toàn bộ báo cáo quý.

### 3.3. Tính năng dùng chung và thiết kế UI

- [S/R] Header cố định, thanh chỉ số thị trường, điều hướng theo chủ đề; giao diện tiếng Việt, font Be Vietnam Pro đóng gói local; card KPI, bảng nhiều cột và biểu đồ. Layout có breakpoint responsive, chưa kiểm thử riêng trên mobile. Nguồn: [layout](../invest-system/app/layout.tsx), [CSS](../invest-system/app/globals.css), [LiveRibbon](../invest-system/components/LiveRibbon.tsx).
- [S] Light/dark lưu trong localStorage. Theme và tùy chỉnh trình duyệt không phải tài khoản đồng bộ nhiều thiết bị. Nguồn: [ThemeToggle](../invest-system/components/ThemeToggle.tsx).
- [S/R] Tìm kiếm theo mã/tên, xử lý tiếng Việt không dấu, lọc sàn; thanh lệnh nhận `FPT`, `FPT FA`, `FPT VAL`, `FPT GP`, `FPT NEWS`, `FPT PDF`, `CMP FPT CMG`, `SECT Ngân hàng`, `TOP`, `MAP`, `MACRO`, `BT`, `SRC`, `?`. Có gợi ý, hoàn thành lệnh và lịch sử local. Nguồn: [Search](../invest-system/components/Search.tsx), [parser](../invest-system/lib/terminal/commands.ts).
- [S] `/` hoặc Ctrl+K mở tìm kiếm; `g` rồi ký tự chuyển trang; `?` mở trợ giúp; tránh bắt phím khi người dùng nhập liệu. Một số từ lệnh cũng là mã cổ phiếu thật; parser có quy tắc giải nghĩa riêng. Nguồn: [Shortcuts](../invest-system/components/Shortcuts.tsx), [parser](../invest-system/lib/terminal/commands.ts).
- [S/R] Bảng chung hỗ trợ Shift+click sắp nhiều cột, lọc cột, ẩn/hiện và thứ tự cột, resize, mật độ, lưu cấu hình và CSV. Ảo hóa khi số dòng sau giới hạn hiển thị lớn hơn 500. Toolbar tùy cấu hình, không phải mọi bảng đều hiện toàn bộ nút. Nguồn: [DataTable](../invest-system/components/DataTable.tsx).
- [S] Hai phạm vi CSV khác nhau: nút toolbar xuất dữ liệu theo bảng client; nút “Tải CSV (đã lọc)” của toàn thị trường gọi lại API lấy tập kết quả lớn hơn trang đang xem. Cần giữ phân biệt này khi tái xây dựng. Nguồn: [DataTable](../invest-system/components/DataTable.tsx), [thị trường](../invest-system/app/thi-truong/page.tsx).

## 4. Logic phân tích cần giữ khi xây tương tự

### 4.1. Điểm tổng hợp và khuyến nghị [S]

| Nhóm | Trọng số cấu hình |
|---|---:|
| Vĩ mô | 10% |
| Ngành | 15% |
| Chất lượng | 20% |
| Tăng trưởng | 10% |
| Định giá | 25% |
| Kỹ thuật | 10% |
| Tin tức | 10% |

Nhóm thiếu dữ liệu bị loại và trọng số còn lại được chuẩn hóa. Cần ít nhất 3 nhóm hợp lệ để tính tổng. Hồ sơ và so sánh gọi `analysis?news=false`; vì vậy không nên mặc định luôn có đủ 7 điểm. Mở tab tin lấy kết quả riêng, không tự chứng minh điểm tổng trên header được tính lại với tin tức.

Rating cơ sở theo upside: MUA từ 20%; KHẢ QUAN từ 10%; NẮM GIỮ từ −5%; KÉM KHẢ QUAN từ −15%; thấp hơn là BÁN. Điểm ≥70 nâng một bậc nếu còn bậc cao hơn; điểm <40 hạ một bậc nếu còn bậc thấp hơn. Độ tin cậy định giá THẤP đưa về THEO DÕI. Đây là quy tắc phần mềm hiện tại, không phải kết luận về hiệu quả đầu tư.

Nguồn: [settings](../invest-system/config/settings.yaml), [composite](../invest-system/src/invest_system/analysis/composite.py), [service](../invest-system/src/invest_system/web/service.py).

### 4.2. Định giá theo loại doanh nghiệp [S]

| Loại | Trọng số phương pháp cấu hình ban đầu |
|---|---|
| Phi tài chính | P/E 35%, P/B 15%, EV/EBITDA 15%, DCF FCFF 35% |
| Ngân hàng | Justified P/B Gordon 50%, P/B 30%, P/E 20% |
| Chứng khoán, bảo hiểm, bất động sản | P/B 60%, P/E 40% |

Chỉ dùng phương pháp có đủ đầu vào và giá trị hợp lệ; chuẩn hóa trọng số trên phần dùng được, kèm lý do bỏ. Khi có ít nhất 3 phương pháp, có bước loại giá trị cơ sở lệch quá 2,5 lần trung vị. Có xử lý riêng tập đoàn đa ngành; SOTP nằm ngoài phạm vi mô hình này.

Confidence không phải xác suất sinh lời: ≤1 phương pháp, độ phân tán >2,5 lần hoặc upside ngoài [−50%, +100%] làm confidence THẤP; 2 phương pháp còn hợp lệ là TRUNG BÌNH; nhiều hơn là CAO. Không thể chỉ nhìn upside cao để coi định giá đáng tin.

Nguồn: [valuation](../invest-system/src/invest_system/analysis/valuation.py), [settings](../invest-system/config/settings.yaml).

### 4.3. Ngành, cơ hội và TTM [S/R]

- Thống kê trung vị/phân vị ngành dùng nhóm đủ thanh khoản, GTGD TB20 từ **1 tỷ**; loại P/E ≤0 hoặc >100, P/B ≤0 hoặc >20. Hiệu suất ngành gia quyền vốn hóa; P/E gộp là tổng vốn hóa / tổng LNST tương ứng, khác với trung vị P/E. Điểm ngành kết hợp momentum 40%, ROE 30%, tác động vĩ mô 30%. Nguồn: [sector](../invest-system/src/invest_system/analysis/sector.py), [trang ngành](../invest-system/app/nganh/page.tsx).
- Điều kiện builder cơ hội chặt hơn phần mô tả ngắn trên UI: có BCTC, không có kiểm tra FAIL, confidence CAO/TRUNG BÌNH, GTGD TB20 ≥ **5 tỷ**, **rating MUA**, điểm là số và **0 < upside ≤150%**. Các mã còn lại có lý do theo dõi. Ngưỡng confidence có thể loại thêm mã trước khi đạt trần upside này. Nguồn: [build_opportunities](../invest-system/scripts/build_opportunities.py).
- TTM chỉ hiển thị khi có provenance nguồn `VCI raw`, đúng 4 quý liên tiếp, nhãn kỳ cuối khớp, lợi nhuận dương/hợp lệ. P/E TTM = vốn hóa / LNST cổ đông công ty mẹ 4 quý; mã lỗ hoặc thiếu kỳ không được giả lập số. Nguồn: [universe loader](../invest-system/src/invest_system/web/universe.py), [TTM builder](../invest-system/scripts/build_ttm_quarterly.py).
- Tin tức dùng luật gán doanh nghiệp và từ điển tài chính tiếng Việt; trọng số cảm xúc giảm theo thời gian. Không nên gọi đây là mô hình ML dự đoán giá. Nguồn: [news matching](../invest-system/src/invest_system/news_matching.py), [sentiment](../invest-system/src/invest_system/analysis/sentiment.py).

## 5. Tech stack thực tế

### 5.1. Web và backend

Phiên bản JS dưới đây lấy từ **package-lock.json local**; `package.json` khai báo các dependency tương ứng bằng khoảng `^`. Không phải xác nhận phiên bản đang chạy trên production hoặc khuyến nghị nâng cấp.

| Lớp | Công nghệ / phiên bản local | Vai trò |
|---|---|---|
| Web framework | Next.js 16.4.0, App Router | Routing, React web, rewrite API, Node route PDF |
| UI | React / React DOM 19.3.0 | Các trang tương tác; nhiều page là client component |
| Ngôn ngữ | TypeScript 7.0.2 | Frontend, tiện ích, parser lệnh; vẫn có nhiều `any` |
| Styling | Tailwind CSS 4.3.3, PostCSS 8.5.29 | Utility CSS và CSS tùy chỉnh |
| Bảng | TanStack React Table 8.21.3 | Sort, filter, cấu hình cột |
| Virtualization | TanStack React Virtual 3.14.14 | Render bảng dài |
| Biểu đồ | Recharts 3.10.1 | Line, scatter, histogram, score bar, treemap |
| Nến | Lightweight Charts 5.2.1 | OHLCV và tương tác biểu đồ giá |
| PDF web | puppeteer-core 25.11.0 + @sparticuz/chromium 153.0.0 | Mở trang report bằng headless browser và in A4 |
| HTTP client web | Native fetch, hook `useApi`/`useLive` tự viết | Tải JSON, loading/error, polling; không thấy React Query/SWR trong manifest |
| Python | Yêu cầu ≥3.10; workflow dùng 3.12 | Phân tích, API và pipeline |
| API | FastAPI ≥0.115, Pydantic ≥2.7 | Endpoint JSON, validate tham số, OpenAPI |
| Xử lý bảng | pandas ≥2.2, NumPy ≥1.26, PyArrow ≥16 | Tính chỉ số, ghép dữ liệu, đọc/ghi Parquet |
| HTTP/config | requests, httpx, tenacity, PyYAML, python-dotenv | Gọi nguồn, retry, cấu hình |
| AI tùy chọn | OpenAI SDK ≥1.66.0, google-genai ≥1.0.0 | Biên tập nhận định dựa trên dữ kiện đã tính |

Nguồn: [package.json](../invest-system/package.json), [package-lock](../invest-system/package-lock.json), [pyproject](../invest-system/pyproject.toml), [requirements web](../invest-system/requirements.txt), [API hooks](../invest-system/lib/api.ts).

Python khai báo **cận dưới**, chưa có lockfile Python tương đương được xác nhận trong khảo sát; không thể suy ra exact version cài thực tế từ các dòng `>=`.

### 5.2. Lưu trữ, nguồn và công cụ local

| Thành phần | Vai trò / giới hạn | Nguồn |
|---|---|---|
| Parquet + JSON | Universe, ICB, TTM, giá và kết quả dựng sẵn; backtest JSON được import trực tiếp vào frontend | [loader](../invest-system/src/invest_system/web/universe.py), [backtest page](../invest-system/app/backtest/page.tsx) |
| SQLite | Cache metadata và dữ liệu hỗ trợ local; không phải hệ thống tài khoản hay database giao dịch | [cache](../invest-system/src/invest_system/data/cache.py) |
| Vercel Blob | Phân phối snapshot; loader ưu tiên Blob khi cấu hình, có bản đóng gói làm fallback trong các nhánh hỗ trợ | [loader](../invest-system/src/invest_system/web/universe.py) |
| Vietcap/VCI | Giá, danh mục, số cổ phiếu; BCTC quý raw và nguồn bổ sung | [data modules](../invest-system/src/invest_system/data), [service](../invest-system/src/invest_system/web/service.py) |
| arminer / vn-annual-report-miner | Nguồn BCTC năm; ánh xạ chỉ tiêu và dữ liệu tham chiếu | [arminer adapter](../invest-system/src/invest_system/data/arminer_bctc.py) |
| vnstock | ICB và các tác vụ thu thập BCTC; phụ thuộc cài đặt/quyền truy cập nguồn; không phải mọi request web đều gọi vnstock | [requirements local](../invest-system/requirements-local.txt), [workflow BCTC](../invest-system/.github/workflows/refresh-bctc.yml) |
| CSV/YAML vĩ mô + World Bank + FRED | Số trong nước có nguồn/ngày công bố; chuỗi lịch sử và bối cảnh quốc tế | [macro CSV](../invest-system/config/macro_vn.csv), [macro](../invest-system/src/invest_system/data/macro.py), [FRED](../invest-system/src/invest_system/data/fred.py) |
| CafeF, VnExpress RSS; Zenodo | Tin tức và chỉ mục tài liệu BCTN | [news/documents service](../invest-system/src/invest_system/web/service.py) |
| DNSE | Adapter dữ liệu local tùy chọn; không thấy luồng đặt lệnh ở web đã khảo sát | [DNSE](../invest-system/src/invest_system/data/dnse.py), [nguồn page](../invest-system/app/nguon/page.tsx) |
| Streamlit + CLI | Giao diện Python và command line dùng chung khối phân tích, nằm ngoài frontend Next.js | [app.py](../invest-system/app.py), [cli.py](../invest-system/cli.py) |
| Jinja2, Matplotlib, WeasyPrint; PDF parsers, SciPy | Công cụ báo cáo, chart, xử lý PDF và phân tích local; không phải toàn bộ đều nằm trong requirements backend web | [requirements local](../invest-system/requirements-local.txt), [report](../invest-system/src/invest_system/report) |
| pytest, Ruff, Node test; e2e Python | Công cụ/test source có sẵn; khảo sát này chưa chạy toàn bộ suite | [tests](../invest-system/tests), [pyproject](../invest-system/pyproject.toml) |

## 6. Kiến trúc và đường đi dữ liệu

```mermaid
flowchart TD
    Browser[Trình duyệt] --> Web[Next.js / React]
    Web -->|/api/py/*| API[FastAPI]
    API --> Service[Service orchestration]
    Service --> Analysis[Phân tích theo quy tắc]
    Service --> Snapshot[Snapshot reader]
    Snapshot --> Blob[Vercel Blob]
    Snapshot --> Bundled[Parquet / JSON đóng gói]
    Service --> Sources[Nguồn live và cache]
    Pipeline[Pipeline Python ngoài request web] --> Files[Snapshot + metadata]
    Files --> Blob
    Files --> Bundled
    Analysis -. Khi bật AI .-> LLM[OpenAI hoặc Gemini: biên tập văn bản]
    Web --> PDF[Node /api/pdf]
    PDF --> Report[Chromium mở /report/ticker]
    Report --> API
```

### 6.1. Phân phối dữ liệu và cập nhật [S]

1. Pipeline riêng thu thập giá, báo cáo tài chính và danh mục; chuẩn hóa, tính TTM, universe và ranking. Không dựng toàn thị trường từ đầu trong request người dùng.
2. Web API đọc snapshot đã chuẩn bị, kết hợp giá/tin/vĩ mô theo nhu cầu và chạy phân tích từng mã.
3. Loader universe có TTL bộ nhớ **600 giây**; một số caller trong service đi qua `_uni()` có `lru_cache(maxsize=1)` không có TTL. Vì vậy không thể cam kết mọi request nhận universe mới sau đúng 10 phút. Đây là điểm cần rà soát trước khi tái sử dụng cơ chế refresh.
4. Giá live có cache backend và fallback stale/snapshot; frontend polling **15 giây khi mở cửa**, **5 phút khi đóng cửa**, backoff khi lỗi, dừng khi tab ẩn. Đây là polling HTTP, không phải stream tick-by-tick qua WebSocket.
5. API thành công có CDN cache: symbols 3.600 giây, `/live` 10 giây, các API khác thường 300 giây; có stale-while-revalidate. `/health` và `/sources` không được middleware này gán cache header. Browser `fetch no-store` không đồng nghĩa bỏ mọi lớp cache phía server.

Nguồn: [universe loader](../invest-system/src/invest_system/web/universe.py), [service](../invest-system/src/invest_system/web/service.py), [useLive](../invest-system/lib/useLive.ts), [API middleware](../invest-system/api/index.py).

### 6.2. Triển khai và tự động hóa [S]

- Vercel cấu hình Next.js, Python function, region `sin1`; API Python tối đa 60 giây, PDF Node cũng khai báo 60 giây. Serverless dùng `/tmp` cho cache/artifact ghi tạm, không xem đó là lưu trữ bền vững.
- Development rewrite `/api/py/*` tới `FASTAPI_DEV_URL`, mặc định `http://127.0.0.1:8000`. README local nói chưa có override, nhưng `next.config.mjs` hiện có; khi tái sử dụng phải theo code.
- Workflow BCTC có cron `23 20 * * 0` UTC, tương đương thứ Hai **03:23 giờ Việt Nam**; ranking `45 22 * * 0`, tương đương thứ Hai **05:45**. Có workflow_dispatch, checkpoint/resume và commit dữ liệu. Cấu hình lịch không chứng minh job đã chạy thành công; hai lịch riêng cũng không tạo dependency hoàn thành giữa các job.
- PDF server mở report cùng origin, chờ `window.__REPORT_READY__`, in A4; lỗi trả 503 để UI chuyển về browser print. Chưa thực sự tải/in PDF trong khảo sát.

Nguồn: [Vercel](../invest-system/vercel.json), [Next config](../invest-system/next.config.mjs), [API](../invest-system/api/index.py), [workflow BCTC](../invest-system/.github/workflows/refresh-bctc.yml), [workflow ranking](../invest-system/.github/workflows/build-opportunities.yml), [PDF route](../invest-system/app/api/pdf/route.ts).

### 6.3. AI tùy chọn [S]

Mặc định `LLM_ENABLED=0`; chỉ khi bật rõ ràng và có key của provider được chọn mới gọi OpenAI Responses API hoặc Gemini. AI viết lại phần nhận định từ đầu vào đã tính, không quyết định điểm/rating. Có kiểm tra số và fallback văn bản theo quy tắc nếu lỗi hoặc không đạt kiểm tra. Đây không phải chatbot nghiên cứu tự tra cứu web. Không thử bật AI trong phiên khảo sát; chưa biết trạng thái cấu hình production.

Nguồn: [narrative LLM](../invest-system/src/invest_system/narrative/llm.py), [settings](../invest-system/config/settings.yaml), [service](../invest-system/src/invest_system/web/service.py).

## 7. Bản đồ API và dữ liệu giao tiếp

Tất cả endpoint FastAPI dưới đây là **GET**, prefix `/api/py`. Bảng gom đủ các route khai báo trong [api/index.py](../invest-system/api/index.py). Schema chi tiết do code/OpenAPI quyết định; các tên output là nhóm trường phục vụ UI, không phải hợp đồng response mới.

| Endpoint sau prefix | Tham số chính | Dữ liệu / mục đích |
|---|---|---|
| `/health` | — | Trạng thái, số mã, ngày snapshot, origin và region |
| `/sources`, `/bctc-coverage` | — | Kiểm tra nguồn, độ trễ; độ phủ tài chính |
| `/search`, `/symbols` | `q`, `limit`, `exchange` tùy route | Tìm kiếm và danh mục mã; symbols không nhận q/limit |
| `/market`, `/market/live` | — | Tổng quan và bảng chỉ số cập nhật |
| `/macro` | `company_type`, `world_bank` | Điểm, bảng vĩ mô, nhận định và lịch sử |
| `/sectors` | `level` 1–4, `exchange` | Các ngành, coverage, benchmark, method |
| `/sectors/{slug}` | slug | Thống kê, thành viên, cây ngành và chuỗi hiệu suất |
| `/market-map` | `period`: change_1d/ret_1m/ret_3m/ret_ytd/ret_1y | Cấu trúc dữ liệu treemap |
| `/universe` | exchange, icb, sort, order, min_value, page, page_size, q | `items`, `total`, phân trang và provenance |
| `/opportunities` | exchange, min_value, eligible_only, limit 1–2000, q, industry, rating, confidence, min_upside, min_market_cap | Ranking, readiness, số phân tích/lỗi, ngày dựng và lý do theo dõi |
| `/stock/{ticker}/profile` | ticker | Hồ sơ doanh nghiệp |
| `/stock/{ticker}/price` | days 5–1500 | Bars OHLCV và provenance |
| `/stock/{ticker}/live` | ticker | Giá, thay đổi, volume, phiên, dấu stale/lỗi khi có |
| `/stock/{ticker}/financials` | statement=is/bs/cf theo UI; years 1–17 | Kỳ năm, rows, values/common_size/yoy, note, provenance |
| `/stock/{ticker}/ratios` | years 1–15 | Nhóm chỉ số, công thức, dữ liệu theo năm |
| `/stock/{ticker}/valuation` | ticker | Phần định giá/khuyến nghị/sector từ analysis không tin |
| `/stock/{ticker}/technical` | ticker | Phần kỹ thuật từ analysis không tin |
| `/stock/{ticker}/news`, `/documents` | ticker | Tin/cảm xúc hoặc chỉ mục BCTN |
| `/stock/{ticker}/analysis` | years 2–10, news boolean | Đối tượng tổng hợp: metrics, valuation, recommendation, technical, checks, sources… |

Ngoài FastAPI: `GET /api/pdf?ticker=FPT&sections=...&years=...&template=...` trả file PDF hoặc JSON lỗi; `/api/py/docs` và `/api/py/openapi.json` phục vụ tài liệu API. Không có endpoint compare riêng: browser ghép analysis và price của từng mã. Backtest page đọc file JSON, không gọi endpoint backtest.

Provenance ở frontend khai báo `source`, tùy chọn `as_of`, `fetched_at`, `note`, `origin`, `built_at`, `as_of_fin`. Không phải mọi metric đều có đủ trường; cần giữ kỳ tài chính, ngày giá và ngày tạo snapshot riêng biệt. API dùng nhiều dict và frontend `any`, nên việc thêm schema response có kiểu là cải tiến cho bản mới, không phải hiện trạng đã hoàn thiện.

Nguồn: [Prov và hooks](../invest-system/lib/api.ts), [service](../invest-system/src/invest_system/web/service.py), [comparison](../invest-system/app/so-sanh/page.tsx).

## 8. Kết quả đối chiếu website và giới hạn

### 8.1. Nhật ký runtime rút gọn [R]

| Nhóm kiểm tra | Quan sát trong phiên |
|---|---|
| Trang chủ, toàn thị trường, ngành | Universe hiển thị **1.522 mã**, ngày snapshot **09/10/2026**; VN-Index có ngày **27/11/2026**; vĩ mô trong nước ghi cập nhật **07/10/2026** |
| Cơ hội | Snapshot **23/11/2026 10:11**, đã phân tích 1.522/1.522 mã; mặc định hiển thị **38 mã** đạt bộ lọc |
| Hồ sơ FPT | Tải được 10 nhãn tab, giá gần nhất và tổng quan; BCTC FY2025, P/E TTM Q2/2026; confidence TRUNG BÌNH; không dùng các số này như báo giá hiện tại |
| Ngành CNTT | Tải được 27 thành viên, histogram, scatter, chỉ số ngành và bảng; số trong bảng dựa snapshot nên khác giá gần nhất ở hồ sơ |
| So sánh FPT/CMG | Hai dòng dữ liệu, P/E FY/TTM, nhóm điểm và biểu đồ giá; URL đồng bộ mã |
| Vĩ mô | Tải được điểm trong nước/quốc tế, chọn loại doanh nghiệp, nguồn từng dòng và lịch sử |
| Báo cáo FPT | Đã tải nội dung doanh nghiệp và định giá với `sections=company,valuation&years=3`; chưa nhấn tải PDF hoặc mở hộp thoại in |
| Nguồn | Trang hiển thị Vietcap, World Bank và các nguồn tin truy cập được trong lần kiểm tra; DNSE được gắn trạng thái chỉ dùng local. Đây là kết quả app tự kiểm tra, không phải xác minh độc lập nguyên nhân mạng |
| Backtest | Nội dung kết luận không có bằng chứng lợi thế có ý nghĩa thống kê và cảnh báo chưa point-in-time nghiêm ngặt được hiển thị |

Có một lần browser báo execution context bị hủy khi chuyển từ report sang nguồn; đọc lại xác nhận report đã render và sau đó mở nguồn thành công. Không coi lỗi điều hướng của phiên công cụ là lỗi ứng dụng. Các trạng thái loading ban đầu đã được đọc lại trước khi kết luận.

### 8.2. Điểm cần lưu ý khi tái xây dựng

1. **Nhiều mốc thời gian cùng tồn tại.** Giá, vốn hóa, peer, BCTC, TTM, vĩ mô và ranking có thể khác ngày. Chưa thể khẳng định chỉ nhìn UI là mọi phép tính đều dùng cùng một vintage. Cần thể hiện basis từng số và phát hiện snapshot không đồng bộ.
2. **Cache có nhiều lớp.** TTL loader không bảo đảm làm mới service đã memoize; Blob có thể trả byte lỗi/parquet hỏng, không phải mọi lỗi parse đều được fallback tự động. Không mô tả fallback như bảo đảm hoạt động trong mọi tình huống.
3. **Độ phủ BCTC có nhiều nghĩa.** BCTC năm arminer, BCTC bổ sung và BCTC quý để dựng TTM khác nhau; không dùng một tỷ lệ phủ chung cho tất cả tính năng. Một số nhãn UI còn ghi riêng arminer dù hệ thống có nguồn bổ sung.
4. **Backtest mang tính thăm dò.** Source giữ giá trị BCTC mới nhất, có thể hồi tố; universe hiện tại gây survivorship bias, một số phân loại/đầu vào dùng giá trị hiện tại. Lọc ngày công bố không khôi phục số liệu của quá khứ. Trang đang công bố Sharpe chiến lược 0,57 so VN-Index 0,68; không được biến thành lịch sử đầu tư đã xác thực.
5. **Tín hiệu có thể khác giữa màn hình.** Ranking là snapshot, hồ sơ phân tích tại request, báo cáo có số năm và lựa chọn tin riêng. Điểm khác nhau không tự chứng minh có lỗi; cần kiểm tra đầu vào và thời điểm.
6. **Các phần chưa kiểm chứng:** tải CSV thực tế, file PDF server, mobile/dark mode, mọi slider/tab/bộ lọc, mọi mã hoặc ngành, hiệu năng tải cao, toàn bộ unit/e2e, workflow đã chạy thành công và cấu hình secret production. Không thực hiện đăng nhập, upload Blob, refresh dữ liệu hoặc deployment.

Nguồn hỗ trợ: [README và giới hạn backtest](../invest-system/README.md), [backtest design](../invest-system/docs/phase2/backtest-design.md), [backtest page](../invest-system/app/backtest/page.tsx), [loader](../invest-system/src/invest_system/web/universe.py), [service](../invest-system/src/invest_system/web/service.py).

## 9. Đề xuất xây website mới [ĐX]

### 9.1. Stack và nguyên tắc mặc định

| Quyết định | Lựa chọn đề xuất | Lý do |
|---|---|---|
| Frontend | Giữ Next.js App Router, React, TypeScript, Tailwind | Tái sử dụng mô hình routing/component hiện có; làm mới nhận diện và bố cục khi cần |
| Bảng và chart | TanStack Table/Virtual, Recharts, Lightweight Charts | Khớp dạng dữ liệu và tương tác đã có |
| API/phân tích | Giữ FastAPI/Python, pandas/NumPy/PyArrow | Tránh chuyển lại toàn bộ phép tính tài chính sang JS |
| Dữ liệu MVP | Pipeline riêng → snapshot Parquet/JSON có metadata → Blob, có bản đóng gói | Web đọc dữ liệu chuẩn bị sẵn; dễ quản lý nguồn và thời điểm |
| Lưu người dùng | Chưa thêm database tài khoản trong MVP | MVP là website nghiên cứu công khai; chỉ thêm khi có tính năng cần đồng bộ |
| Hosting | Giữ Vercel web/API/Blob; pipeline chạy ngoài request | Phù hợp cấu trúc hiện tại; đo lại cold start và thời gian phân tích trước khi phát hành |
| PDF | HTML in được trước; thêm Puppeteer server ở giai đoạn sau | Có đầu ra hữu ích sớm và giảm phần vận hành ban đầu |
| AI | Tắt mặc định; bổ sung như lớp biên tập tùy chọn | Sản phẩm cốt lõi phải chạy được khi không có LLM |
| Version | Khóa phiên bản đã thử nghiệm khi bắt đầu triển khai | Bảng version ở mục 5 phản ánh repo tham khảo, chưa thay thế kiểm tra tương thích của dự án mới |

Không đề xuất migration database hoặc thay public API trong công việc viết tài liệu này. Khi triển khai mới, dùng lại nhóm URL/API ở mục 7; bổ sung response schema có kiểu cho các đối tượng được chia sẻ thay vì để frontend tự đoán dict.

### 9.2. Lộ trình và điều kiện hoàn thành

| Giai đoạn | Phạm vi | Điều kiện hoàn thành |
|---|---|---|
| Nền dữ liệu | Adapter nguồn, chuẩn hóa mã/đơn vị/kỳ, snapshot, metadata, validation | Có snapshot dựng lại được; thiếu dữ liệu có lý do; phân biệt FY/TTM/ngày giá; phát hiện file lỗi và bộ snapshot không đồng bộ |
| MVP nghiên cứu | `/`, `/thi-truong`, `/nganh`, `/nganh/[slug]`, `/stock/[ticker]`, `/nguon`; hồ sơ gồm tổng quan, ngành, BCTC, ratios, nguồn; biểu đồ giá cơ bản | Tìm được mã theo tên không dấu; duyệt ngành tới mã; bảng lọc/sort/phân trang, CSV đúng phạm vi; desktop/mobile dùng được; mỗi khối có ngày và nguồn |
| Phân tích nâng cao | Định giá 3 kịch bản, confidence, điểm/rating, `/co-hoi`, `/so-sanh`, `/vi-mo`, kỹ thuật và tin tức | Phép tính có test; phân biệt hai ngưỡng thanh khoản; ghi rõ why eligible/why watch; compare tối đa 8 mã; slider không làm thay đổi rating server |
| Báo cáo | `/report/[ticker]`, HTML print, mẫu ngắn/đầy đủ; PDF server sau khi đo runtime | Số liệu khớp bộ đầu vào đã chọn; không mất nguồn; lỗi PDF có đường in thay thế |
| Mở rộng | Backtest chỉ khi có lịch sử đủ điều kiện; AI khi cần; lịch refresh và theo dõi chất lượng | Công bố giới hạn backtest; AI không thêm số/rating; refresh có dependency thực, checkpoint, metadata và khả năng quay lại snapshot trước |

Tài khoản, watchlist đồng bộ, danh mục cá nhân, cảnh báo giá, trả phí, chatbot và đặt lệnh **không thuộc MVP đề xuất**; chưa có bằng chứng các luồng đó hiện diện trong website tham khảo đã khảo sát.

### 9.3. Các cải tiến nên ưu tiên

- Tạo nhãn riêng cho **ngày giá, kỳ BCTC, kỳ TTM, thời điểm build và nguồn**, giữ cả basis trong CSV/PDF; không gộp tất cả thành “cập nhật hôm nay”.
- Sửa cơ chế invalidation của cache universe; gắn snapshot version để frontend và API không ghép dữ liệu không tương thích.
- Đồng bộ mô tả điều kiện eligibility với builder: UI cần nêu cả rating MUA, điểm hợp lệ và biên upside chính xác; đây là chênh lệch tài liệu/logic đã thấy trong source.
- Tách rõ sort/filter trên dữ liệu đang tải với sort/filter toàn bộ tập kết quả; phân biệt CSV trang hiện tại và CSV toàn bộ kết quả.
- Có response types cho analysis, price bars, financials, opportunities và provenance; loading/error/empty/stale là các trạng thái riêng.
- Ghi nhận lần build thành công, tuổi dữ liệu, độ phủ, số validation FAIL, lỗi nguồn và độ trễ; không chỉ theo dõi HTTP 200.

## 10. Checklist nghiệm thu cho bản dựng tương tự [ĐX]

| Nhóm | Tình huống cần kiểm tra |
|---|---|
| Tìm kiếm/điều hướng | Tên có dấu/không dấu; mã thật và từ lệnh trùng nhau; URL deep-link tab; phím tắt không chặn nhập liệu |
| Bảng | Sort số có null, đa cột, lọc rỗng, ẩn cột, phân trang; CSV tiếng Việt và đơn vị gốc; không chỉ xuất nhầm trang đầu |
| Dữ liệu | Mã không tồn tại; có giá nhưng không BCTC; nguồn lỗi; Blob thiếu/hỏng; snapshot cũ; schema sai; các mốc dữ liệu không đồng bộ |
| TTM | Đủ 4 quý liên tiếp; thiếu quý; nhãn kỳ sai; nguồn không hợp lệ; lợi nhuận âm/0; chỉ hiện P/E khi đủ điều kiện |
| Điểm/định giá | Thiếu nhóm thì chuẩn hóa lại, dưới 3 nhóm không có tổng; phương pháp thiếu/ngoại lai bị loại; confidence thấp về theo dõi; kiểm tra ranh giới rating |
| Ranking | Phân biệt 1 tỷ ngành với 5 tỷ cơ hội; yêu cầu MUA; có FAIL, confidence thấp, thiếu điểm, upside 0 hoặc vượt 150% đều xử lý đúng; ranking và lý do nhất quán |
| So sánh | Khử trùng, tối đa 8 mã; lỗi một mã không xóa kết quả mã khác; URL chia sẻ được; đường giá chuẩn hóa theo dữ liệu có sẵn |
| Kỹ thuật/tin | Dưới 120 phiên không dựng tín hiệu giả; nguồn tin rỗng/lỗi có nhãn; không gán sai mã trùng từ thông dụng |
| Report/PDF | Chọn sections/years/template; chờ dữ liệu render; số liệu và nguồn khớp; PDF lỗi vẫn in được; không yêu cầu bật AI |
| Polling/cache | Tab ẩn dừng gọi; đóng cửa giảm tần suất; lỗi có backoff; refresh snapshot thực sự tới consumer; stale hiện rõ |
| AI/backtest | Mock provider để kiểm tra lỗi/số lạ và fallback; không gọi dịch vụ tính phí trong test mặc định; backtest giữ cảnh báo vintage và survivorship |
| Trình bày | Mobile, bảng ngang, light/dark, bàn phím, loading/empty/error/stale; chart có nhãn nguồn và đơn vị |

Các test trên là tiêu chí cho **bản dựng tương lai**, không phải kết quả test đã chạy trong khảo sát. Tài liệu hiện tại chỉ thêm một file tổng hợp vào `project`, không thay source, API, dữ liệu hoặc production của Invest System.
