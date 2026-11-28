# Linvest — Kế hoạch triển khai

**KNOWLEDGE & LOGIC INVEST**

**Ngày:** 29/11/2026.\
**Căn cứ:** [PRODUCT_SPEC.md](PRODUCT_SPEC.md), phiên bản 0.2.\
**Trạng thái:** kế hoạch xây dựng; chưa tạo ứng dụng hoặc hạ tầng cloud.

## 1. Cách tổ chức và triển khai được chọn

Xây một **monorepo trong `project/`**: frontend Next.js, backend Python dùng chung cho API/worker, và dịch vụ Node nhỏ phục vụ PDF. Từng phần có dependency, test và Docker image riêng; cùng repository để thay đổi API và giao diện trong một lần review.

Mục tiêu là có thể đọc repository theo nghiệp vụ, chạy local bằng lệnh đã ghi trong README, và triển khai lại trên máy chủ mới mà không phụ thuộc thư mục/môi trường của tác giả.

| Thành phần | Lựa chọn cho bản đầu |
|---|---|
| Web | Next.js App Router, React, TypeScript, Tailwind; npm lockfile |
| Backend | FastAPI/Pydantic; Python 3.12; dependency trong pyproject và uv.lock |
| Database | PostgreSQL trên Neon; SQLAlchemy/psycopg, migration Alembic |
| Giá realtime | Một worker SSI → Redis latest-state/pubsub → API SSE → browser |
| Tác vụ dài | Hàng đợi có trạng thái trong PostgreSQL; worker riêng dùng chung code backend |
| Lịch chạy | Một scheduler riêng đưa job vào hàng đợi; không gắn cron vào mỗi API instance |
| Excel | Backend tạo `.xlsx` bằng openpyxl từ database mới |
| PDF | Node/Puppeteer/Chromium trong container nội bộ, render trang report của web |
| Local | Docker Compose cho hạ tầng; hỗ trợ chạy web/backend ngoài container để debug |
| Production | Web trên Vercel; API và các worker trên một máy chủ Linux chạy Docker Compose; Neon là database ngoài máy chủ |

Redis là bổ sung kỹ thuật để nối **hai tiến trình độc lập** nhận và phát giá. Nó chỉ giữ trạng thái live có thể dựng lại, không thay Neon, không làm hàng đợi backtest và không lưu key LLM. Khi subscriber mất kết nối, lấy lại latest-state rồi tiếp tục stream; không hứa phát lại từng tick bị mất. Đây phù hợp với đặc tính Pub/Sub không bảo đảm replay của Redis. [Redis Pub/Sub](https://redis.io/docs/latest/develop/pubsub/).

Production ban đầu là một máy chủ để dễ vận hành, chưa Kubernetes, chưa nhiều microservice theo từng loại phân tích. Compose có cấu hình production riêng, không mount source code để chạy dev server. [Docker Compose production](https://docs.docker.com/compose/how-tos/production/).

## 2. Cây thư mục đích

Chỉ tạo thư mục khi bắt đầu có code sử dụng; cây dưới là cấu trúc đích, không phải yêu cầu tạo hàng loạt thư mục rỗng.

```text
project/
├── README.md                         # Bắt đầu ở đây: chạy, kiểm tra, deploy
├── PRODUCT_SPEC.md                   # Sản phẩm cần làm gì
├── IMPLEMENTATION_PLAN.md            # Làm theo thứ tự nào, tổ chức ra sao
├── INVEST_SYSTEM_FEATURES_AND_TECH_STACK.md
├── .gitignore
├── .dockerignore
├── .github/workflows/                # CI nếu project là root repository
├── apps/
│   ├── web/
│   │   ├── package.json
│   │   ├── package-lock.json
│   │   ├── .env.example
│   │   ├── Dockerfile
│   │   ├── public/
│   │   ├── src/
│   │   │   ├── app/                  # Route, layout và page composition
│   │   │   ├── features/
│   │   │   │   ├── market/
│   │   │   │   ├── stocks/
│   │   │   │   ├── financials/
│   │   │   │   ├── technicals/
│   │   │   │   ├── sectors/
│   │   │   │   ├── news/
│   │   │   │   ├── backtests/
│   │   │   │   ├── ai-analysis/
│   │   │   │   └── reports/
│   │   │   ├── components/ui/        # Thành phần dùng chung, không chứa nghiệp vụ
│   │   │   ├── lib/api/              # HTTP client, DTO sinh từ OpenAPI
│   │   │   ├── lib/format/           # Số, tiền, kỳ và thời gian
│   │   │   └── styles/               # Token và CSS toàn cục
│   │   └── tests/                    # Test logic/interaction riêng của web
│   └── pdf-renderer/
│       ├── package.json
│       ├── package-lock.json
│       ├── Dockerfile
│       ├── src/                      # Nhận job render, quản lý Chromium
│       └── tests/
├── services/
│   └── backend/
│       ├── pyproject.toml
│       ├── uv.lock
│       ├── .env.example
│       ├── Dockerfile
│       ├── alembic.ini
│       ├── migrations/
│       ├── src/stock_platform/
│       │   ├── api/                  # Router HTTP/SSE, dependency và lỗi HTTP
│       │   ├── modules/
│       │   │   ├── market/
│       │   │   ├── financials/
│       │   │   ├── sectors/
│       │   │   ├── technicals/
│       │   │   ├── news/
│       │   │   ├── backtests/
│       │   │   ├── ai_analysis/
│       │   │   └── reports/
│       │   ├── integrations/         # SSI, nguồn tin, LLM và PDF client
│       │   ├── persistence/          # Models, DB session và migration wiring
│       │   ├── runtime/              # Entrypoint API, jobs, SSI, scheduler, CLI
│       │   └── core/                 # Settings, clock, logging; giữ nhỏ
│       └── tests/
│           ├── unit/
│           ├── integration/
│           └── fixtures/             # Mẫu nhỏ không có secret
├── tools/
│   └── arminer-export/               # Bridge chuẩn bị dữ liệu; ngoài runtime app
├── tests/e2e/                        # Playwright kiểm tra luồng sản phẩm
├── infra/
│   ├── compose.yaml                  # Local: web/API/worker/Redis/Postgres/PDF
│   ├── compose.production.yaml       # Production: image đã build, dùng Neon
│   └── proxy/                        # HTTPS, route API/SSE, tắt buffering SSE
├── scripts/
│   ├── dev.ps1                       # Lệnh điều phối cho Windows
│   ├── dev.sh                        # Lệnh tương ứng cho Linux/macOS
│   └── smoke/                        # Kiểm tra URL triển khai thật
├── data/                             # Git-ignore; chỉ thư mục local làm việc
│   ├── incoming/
│   ├── manifests/
│   └── artifacts/
└── docs/
    ├── architecture.md
    ├── design.md                     # Token, wireframe, nguyên tắc UI
    ├── data-import.md
    ├── deployment.md
    └── operations.md
```

`project/` là root ứng dụng/repository khi phát hành. Nếu repository Git thực tế đặt ở thư mục cha, workflow phải nằm tại Git root và dùng working-directory/path filter `project/...`; không đặt workflow vào thư mục lồng rồi tưởng CI sẽ tự nhận. Khi khởi tạo cần kiểm tra Git root trước, không tự tạo nested repository hoặc sửa repo tham khảo.

### Quy tắc giúp dễ bảo trì

- `app/` chứa route và ghép màn hình; logic bảng, chart và state nằm trong feature tương ứng. Không viết một page hàng nghìn dòng.
- Component chỉ đưa vào `components/ui/` khi thật sự dùng lại; component riêng BCTC nằm trong `features/financials/`.
- API route gọi use case trong module; không chứa công thức tài chính, câu SQL dài hoặc HTTP request tới SSI ngay trong router.
- Mỗi module sở hữu logic và hợp đồng của mình. Tạo `service.py`, `schemas.py`, `repository.py`, `calculations.py` khi có trách nhiệm thực tế; không ép mọi module có cùng bộ file trống.
- Adapter nguồn giữ URL, timeout, retry và chuyển đổi payload. Module nghiệp vụ nhận dữ liệu chuẩn hóa, không phụ thuộc format SSI/CafeF.
- API, worker và scheduler dùng **một package Python**; khác entrypoint chứ không copy code sang ba dự án.
- Chỉ backend sở hữu schema DB. Frontend dùng API, không truy cập Neon trực tiếp hoặc tự tính lại công thức tài chính.
- DTO TypeScript sinh từ OpenAPI của FastAPI; kiểm tra thay đổi hợp đồng trong CI, tránh hai bộ type sửa tay khác nhau.
- Bridge arminer được chạy riêng để tạo gói nhập; production không đọc `../../vn-annual-report-miner` và không import nguyên Studio.
- `scripts/` chỉ điều phối các lệnh có tên; không biến thành nơi chứa nghiệp vụ hay các file `fix_final_v2.py` không rõ chủ sở hữu.
- Dữ liệu thật, file xuất, secret, log và dependency cache không commit vào Git. Tài liệu có một nơi chịu trách nhiệm: spec cho yêu cầu, plan cho công việc, runbook cho vận hành.

## 3. Các tiến trình và dữ liệu giao tiếp

| Tiến trình | Công việc | Điều không giao cho tiến trình này |
|---|---|---|
| `api` | HTTP, kiểm tra đầu vào, đọc Neon, SSE, yêu cầu AI có key trong phiên | Backfill hàng loạt hoặc backtest nặng trong event loop |
| `market-stream` | Kết nối SSI, heartbeat/reconnect, chuẩn hóa live quote, cập nhật Redis và gom dữ liệu cần lưu | Một kết nối SSI riêng cho từng người xem |
| `jobs` | Import, backfill, tính sẵn, tin tức, backtest, Excel và yêu cầu render PDF | Lưu key LLM người dùng vào queue |
| `scheduler` | Đưa job đến hạn vào hàng đợi, chống trùng theo mã nguồn/cửa sổ | Chạy scheduler trong mọi replica API |
| `pdf-renderer` | Mở report snapshot bằng Chromium, chờ sẵn sàng và tạo PDF | Tính lại chỉ số hoặc tự gọi AI |
| `redis` | Latest quote có timestamp và pub/sub giữa stream worker với API | Nguồn lưu trữ tài chính hoặc lịch sử giá duy nhất |

Một Python image chạy bốn entrypoint API/market-stream/jobs/scheduler. PDF dùng Node image riêng. Bản đầu có một stream worker và một scheduler; API có thể tăng replica sau mà không nhân đôi ingestion.

**Hàng đợi PostgreSQL:** job có trạng thái queued/running/succeeded/failed/cancelled, idempotency key, heartbeat, lease và số lần thử. Worker nhận job trong transaction ngắn rồi đóng transaction trước khi xử lý; lease hết hạn có thể được nhận lại. Tác vụ ghi phải idempotent vì retry không bảo đảm chỉ chạy một lần. Không dùng session-level lock qua pooled connection.

**Live:** khi mở SSE, API lấy latest-state và subscribe cập nhật; khử trùng theo phiên bản/thời điểm sự kiện để tránh snapshot ghi đè tick mới hơn. Dùng heartbeat stream; khi reconnect gửi lại latest-state, ghi rõ stale nếu upstream chưa cập nhật. Neon giữ nến/lịch sử và snapshot cần thiết, không nhận mọi tick theo từng subscriber.

**Export:** worker tạo file ở vùng artifact có TTL; metadata và quyền truy cập nằm trong DB. PDF renderer chỉ cho phép URL report thuộc origin cấu hình, truy cập snapshot bằng token đọc có hạn; không nhận URL tùy ý do browser gửi. File xong mới publish link tải. HTML report và bản in vẫn dùng được khi render PDF lỗi.

## 4. Thứ tự thực hiện

### Giai đoạn 0 — Chốt nguồn và tạo nền dự án

- Kiểm tra Git root, quyền sử dụng nguồn, định dạng key SSI và các scope read-only cần thiết. Không yêu cầu gửi key vào chat; dùng secret môi trường.
- Xác nhận mẫu SSI cho mã cổ phiếu, VN-Index, lịch sử ngày, sự kiện quyền và reconnect. Ghi rõ adjusted price và dữ liệu chưa xác minh.
- Tạo skeleton web/backend, entrypoint, lockfile, Docker, Compose và `.env.example` không chứa credential.
- Tạo Neon dev branch khi có tài khoản được kết nối; local dùng Postgres qua Compose để không phụ thuộc cloud cho mọi test. Production có branch/secret riêng.
- Khóa phiên bản thực tế sau khi build scaffold thành công; không copy nguyên manifest của Invest System.

**Hoàn thành khi:** web/API chạy local, health check đạt, image build được, test tối thiểu qua CI; ghi nhận được phần nguồn đang thiếu. Nếu SSI chưa cấu hình, giao diện báo chưa cấu hình hoặc dùng snapshot thật có nhãn, không giả thành giá live.

### Giai đoạn 1 — Database và nhập dữ liệu arminer

- Tạo migration cho symbols/industries, dataset versions, financial facts, ratio catalog/values, price bars, corporate actions, news/mapping, jobs và artifacts.
- Khóa duy nhất bao phủ mã, kỳ, basis/loại báo cáo, metric và phiên bản nguồn; không ghi đè âm thầm dữ liệu xung đột.
- Bridge xuất raw financials, kết quả tỷ số, catalog công thức và manifest từ arminer; không tính lại bằng công thức khác chỉ để khớp giao diện.
- Import theo batch vào staging, đối soát, phát hành active dataset version trong transaction; hỗ trợ dry-run, resume, chạy lại không trùng và quay lại phiên bản trước.
- Đối chiếu mẫu gồm phi tài chính, ngân hàng, chứng khoán và UPCOM. Kiểm tra null, zero, mẫu số ROA/ROE, dòng tiền, loại báo cáo và đơn vị.
- Tạo API đọc hồ sơ, financials, ratios và coverage; có provenance, lý do thiếu và filter theo kỳ.

**Hoàn thành khi:** app đọc kho riêng, import không cần Studio chạy; không quảng bá đủ BCTC cho mọi mã; các giá trị mẫu khớp gói xuất và truy được nguồn.

### Giai đoạn 2 — Thiết kế và dựng UI nghiên cứu

- Dùng `frontend-design` lập token màu, font tiếng Việt, thang chữ, khoảng cách và wireframe desktop/mobile trong `docs/design.md` trước khi dựng màn hình.
- Thiết kế trang đầu quanh VN-Index và so sánh ngành; hồ sơ ưu tiên đọc số, BCTC, chart và nguồn, không dùng hero quảng cáo che dữ liệu.
- Xây component nền: layout/navigation, search, tabs, stat, bảng, bộ lọc, chart wrapper và loading/empty/error/stale.
- Xây `/`, `/thi-truong`, `/nganh`, `/nganh/[slug]`, `/stock/[ticker]`, `/nguon`; URL lưu tab/filter/page có thể chia sẻ.
- Gắn dữ liệu thật đã import; chưa có API thì fixture nhỏ có nhãn trong development, không dùng số minh họa như dữ liệu production.
- Review code bằng `web-design-guidelines`; dùng Playwright kiểm tra bàn phím, focus, mobile, nội dung dài, bảng ngang và ảnh chụp.

**Hoàn thành khi:** tìm mã xem được BCTC/tỷ số không LLM; nguồn/kỳ nhìn rõ; không có lỗi tương tác chính qua keyboard/mobile; build web production thành công.

### Giai đoạn 3 — SSI, ngành và realtime

- Backfill giá ngày và VN-Index, cập nhật danh mục/số cổ phiếu; lưu basis lịch sử. Đồng bộ metadata theo job riêng, không theo từng tick.
- Implement stream worker và Redis relay; mã subscribe theo quyền/phạm vi hỗ trợ, không đòi toàn thị trường nếu key không đủ.
- Hoàn thiện dashboard độ rộng, chart chỉ số, treemap và bảng thị trường; kiểm tra timestamp và giá snapshot so với live.
- Tạo peer comparison cùng kỳ/công thức, loại chính mã; ít hơn năm peer đủ dữ liệu thì lùi ngành hoặc báo thiếu. Hiện trung bình, trung vị, phân vị và số mẫu.
- Đối soát nến đóng bằng REST cuối phiên; không cộng volume lặp khi nhận lại sự kiện.

**Hoàn thành khi:** mở hai browser không tạo hai ingestion pipeline; mất upstream hiển thị stale, reconnect tự phục hồi; dữ liệu không ghi từng tick vào Neon.

### Giai đoạn 4 — Tin tức trong 30 ngày

- Adapter nguồn CafeF, VnExpress Kinh doanh và IR theo phạm vi nguồn thực sự truy cập được; giữ URL, tiêu đề, thời gian, mức chính xác ngày và lý do gán mã.
- Backfill cửa sổ 30 ngày ban đầu, chạy scheduler mỗi 30 phút; ưu tiên ticker đang được truy cập và chia batch theo nguồn.
- Khử trùng URL/nội dung, không gán mã từ substring đơn thuần. Unknown date không nằm trong tập xác nhận thuộc 30 ngày.
- API phân trang 10 tin, cửa sổ as_of, cập nhật cuối và coverage; UI phân biệt pending, partial, hoàn tất đợt kiểm tra và lỗi.
- Tin vẫn xem được không AI; nguồn lỗi không làm mất financials hoặc khóa hồ sơ.

**Hoàn thành khi:** xem mã có tin từ trước ngày app ra mắt trong khả năng nguồn; kiểm tra biên 30 ngày, dữ liệu rỗng, nguồn lỗi và job không bị nhân đôi khi reload. Không cam kết tìm đủ mọi bài trên internet.

### Giai đoạn 5 — Kỹ thuật và backtest

- Implement SMA/EMA, RSI, MACD, Bollinger, ATR và volume average trong module kỹ thuật thuần Python; test với chuỗi nhỏ có kết quả biết trước và dữ liệu tham chiếu.
- Chỉ báo không đủ warm-up để null có lý do; tín hiệu dùng nến đóng, phân biệt chart live.
- Implement preset SMA20/50 và RSI14 như spec; tham số/quy tắc có phiên bản, chỉ long và một vị thế cho mỗi run từng mã.
- Job backtest kiểm soát tín hiệu t, khớp sớm nhất t+1; tiền mặt, lô, phí, trượt giá, hạn chế giao dịch và dữ liệu lỗi theo cấu hình đã xác nhận.
- Benchmark mua/giữ cùng mã và VN-Index dùng cùng cửa sổ hợp lệ; thống nhất hoặc công bố khác biệt basis cổ tức/adjustment.
- Xây `/backtest` với chọn tham số, trạng thái run, đường vốn, drawdown, metrics và giao dịch.

**Hoàn thành khi:** run lặp lại cùng input/version cho cùng kết quả; không nhìn trước dữ liệu; thiếu cơ sở adjustment không được trình bày như total return đã xác minh. Không backtest lại nhận định LLM hoặc BCTC thiếu publication vintage.

### Giai đoạn 6 — Excel, báo cáo và AI tùy chọn

- Xuất Excel từng mã, kỳ, ba BCTC, tỷ số/công thức và source từ dữ liệu ứng dụng mới.
- Dựng trang report dùng snapshot cố định, mẫu đầy đủ/tóm tắt; chart/table/PDF đều cùng basis.
- Tạo renderer container có Chromium và font Việt; test file thực tế, timeout và fallback browser print.
- Implement BYOK OpenAI/Gemini qua adapter; người dùng chủ động gọi, key ở request qua TLS, chỉ trong bộ nhớ xử lý, không vào URL/log/database/queue.
- AI dùng payload đã chốt: số liệu, ngành, kỹ thuật, tin, thiếu dữ liệu. Kiểm tra số/dẫn chứng; kết quả lỗi không thay số gốc hoặc ảnh hưởng các chức năng khác.
- Kết quả AI trả về phiên trình duyệt, chỉ giữ trong memory. Nếu người dùng xuất kèm AI, backend nhận kết quả, kiểm tra và tạo report snapshot TTL; không gửi key vào export job hoặc gọi LLM lần nữa.

**Hoàn thành khi:** không key vẫn xem và xuất dữ liệu/PDF; AI key lỗi có thông báo rõ; PDF tiếng Việt và số liệu đối chiếu đúng; tác vụ render không thể mở URL ngoài allowlist.

### Giai đoạn 7 — Phát hành và vận hành

- Tách local/staging/production env; staging dùng Neon branch riêng, bật ingest có kiểm soát để tránh thu trùng nguồn với production.
- Chuẩn bị một Linux host chạy Compose production và reverse proxy HTTPS; Vercel root là `apps/web`. SSE gọi origin API trực tiếp, không đi vòng qua function có timeout không phù hợp.
- Web gọi API theo origin cấu hình; API xác thực origin/CORS, rate limit tác vụ công khai, job riêng cần capability token có hạn. Container Redis/PDF không mở cổng công khai.
- Build image từ lockfile và tag theo commit; migration chạy một lần ở release step, không tự chạy từ mọi API replica.
- Triển khai backend trước với API tương thích, smoke test, rồi phát hành web. Backup trước thay đổi schema/import lớn; rollback app theo image tag và active dataset version. Không tự động downgrade migration phá dữ liệu.
- Theo dõi API lỗi/độ trễ, SSI heartbeat/last tick, job tuổi/lease, tin coverage, dataset freshness và artifact cleanup. Chỉ log metadata cần chẩn đoán, không log request chứa key.

**Hoàn thành khi:** người dùng truy cập URL thật, dữ liệu lấy từ Neon, stream và scheduler chạy sau khi đóng terminal tác giả; Excel/PDF/backtest hoạt động; có runbook và thử khôi phục dữ liệu.

## 5. Deploy, môi trường và lệnh vận hành

### Các cấu hình phải có

| Nhóm | Cấu hình |
|---|---|
| Web | API/SSE public origin; site origin; không có secret database/SSI |
| Database | `DATABASE_URL` pooled, `DIRECT_DATABASE_URL` cho migration/backup; TLS |
| Live | `REDIS_URL`, SSI API version/base URL, credentials, phạm vi subscribe |
| Runtime | `APP_ENV`, allowed origins, log level, artifact path/TTL, report origin, internal renderer credential |
| Dữ liệu | Import directory/manifest, nguồn tin bật, lịch và batch size |
| AI | Provider/model cấu hình được; key của người dùng chỉ truyền theo yêu cầu, không nằm trong env dùng chung |

Production lưu env ngoài Git, tách role API/worker/migration theo quyền cần dùng. Chọn Neon region gần backend; pool size có giới hạn theo số process. Kiểm thử migration/import trên dev branch; không ghi thẳng production để thử schema.

### Lệnh bàn giao dự kiến

README phải cung cấp lệnh thực tế cho từng thao tác, qua CLI của package backend và npm scripts; không phụ thuộc shell alias của một máy:

| Thao tác | Kết quả yêu cầu |
|---|---|
| Bootstrap | Cài dependency theo lockfile; kiểm tra config cần thiết |
| Dev up/down | Khởi động/dừng local stack; không xóa volume dữ liệu nếu không yêu cầu |
| DB migrate | Áp dụng migration đã commit cho đúng database/branch |
| Data inspect/import | Dry-run, kiểm tra manifest, import có resume và báo cáo coverage |
| Worker run | Chọn rõ jobs/market-stream/scheduler; cùng config đã validate |
| Check | Typecheck/lint/test phù hợp; backend unit/integration, web build |
| Smoke | Kiểm tra endpoint và luồng cơ bản trên base URL được truyền rõ |
| Release | Pull image tag, migration một lần, restart dịch vụ cần thiết, kiểm tra readiness |
| Restore | Khôi phục DB/artifact hoặc quay lại active dataset theo runbook |

Development có Compose chạy Postgres local; production override không chạy Postgres local và dùng Neon. Artifact volume trên production host là lưu trữ bản đầu, có backup ngoài host; metadata vẫn ở Neon. Khi chuyển nhiều host, thay artifact adapter bằng object storage, không sửa module tài chính.

## 6. Kiểm tra theo tầng

| Tầng | Kiểm tra cần có |
|---|---|
| Tính toán | Công thức tỷ số được công bố, chỉ báo, peer, ranh giới tín hiệu và backtest không nhìn trước |
| Repository/DB | Migration trên database mới, unique key, import lại, conflict, active dataset và job lease/retry |
| Adapter | SSI payload mẫu, pagination/token/reconnect, tin gán sai/ngày lỗi, LLM timeout/số sai; dùng fixture để CI không cần key thật |
| Contract | OpenAPI và generated TypeScript không lệch; error/missing/stale có kiểu rõ |
| Web/e2e | Tìm mã → BCTC → ngành/tin → export; backtest; AI tùy chọn; mobile và keyboard |
| Deployment | Image build, production start, health/readiness, migration branch riêng, stream thật khi có key, file tải thật |

Không viết test chỉ để kiểm tra thư mục tồn tại hoặc lặp nguyên implementation. Mỗi giai đoạn thêm test cho phép tính, hợp đồng hoặc lỗi thực tế của phần vừa làm; build và smoke test theo đúng cấu hình sẽ deploy.

## 7. Nguyên tắc bàn giao từng giai đoạn

- Bàn giao một lát sản phẩm chạy được từ API đến web, kèm test và cách deploy; không làm toàn bộ UI trước rồi mới tìm cách cấp dữ liệu.
- Nêu rõ nguồn đang thật/live/snapshot/chưa cấu hình và phần đã/chưa kiểm chứng. Secret hoặc dữ liệu thiếu không được thay bằng số giả không nhãn.
- Trước khi nói “deploy được”, phải build/start image và kiểm tra cấu hình production; trước khi nói “đã deploy”, phải có URL và kết quả smoke test thực tế.
- Cập nhật spec khi thay hành vi sản phẩm; cập nhật runbook khi thay lệnh vận hành. Plan này không thay thế log kết quả triển khai.
- Điểm bắt đầu là **giai đoạn 0 và 1**, để có nền chạy được và dữ liệu riêng. Thiết kế UI có thể chuẩn bị song song về mặt công việc, nhưng không bỏ qua việc xác minh nguồn/contract.

## 8. Các điều kiện bên ngoài cần khi đến bước triển khai

| Điều kiện | Ảnh hưởng nếu chưa có |
|---|---|
| Tài khoản/quyền Neon | Vẫn xây và kiểm tra bằng Postgres local; chưa tạo được kho cloud thật |
| Key SSI và quyền dữ liệu của sản phẩm | Vẫn import tài chính; chưa xác nhận giá realtime, lịch sử/adjustment và coverage thật |
| Linux host/domain hoặc dịch vụ container tương đương | Build được image local nhưng chưa gọi là đã phát hành production |
| Quyền cấu hình Vercel | Vẫn build/run web bằng container; chưa có deployment Vercel |
| Ngân sách vận hành | Chọn gói sau khi đo dữ liệu và tải, không mặc định mọi thứ chạy miễn phí |

Những điều kiện này chỉ cần khi công việc đến bước tương ứng, không phải yêu cầu dừng chuẩn bị code hoặc kế hoạch. Việc cài đặt tài nguyên cloud, deploy và thay dữ liệu production được thực hiện trong giai đoạn triển khai có phạm vi rõ ràng; tài liệu hiện tại chưa thực hiện các hành động đó.
