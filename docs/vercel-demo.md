# Vercel demo

Deployed on 01/12/2026 under the Vercel team `linh-639b`:

- Web: https://linvest-demo-web.vercel.app
- API: https://linvest-demo-api.vercel.app
- Sample recommendation: https://linvest-demo-web.vercel.app/stock/VCB?tab=recommendation

The web and API are separate Vercel projects. The API uses the existing Neon
development database with prepared financial data and recommendation snapshots.
This database branch was configured to expire on 07/12/2026; extend or replace
the branch before that date if the demo must remain available. Do not point the
demo at another database without migrating and preparing its dataset first.

## Configuration

The API function runs in `sin1` (Singapore, `services/backend/vercel.json`), next
to the Neon database in `ap-southeast-1`. Running it in the default US region added
about 200 ms per query and made the VN30 summary take over 30 seconds uncached.
Read endpoints also send `s-maxage=300, stale-while-revalidate=86400`, so the CDN
serves repeat visits without starting the function.

The web production environment has `NEXT_PUBLIC_API_BASE_URL` set to the public
API URL. API environment variables are configured on Vercel; credentials are
sensitive variables. Local `.env` files and `.vercel` metadata are excluded from
Git and deployment uploads. No secrets are needed in the web bundle.

`APP_ENV=production` disables owner-local AI/SSI credential editing. AI generation
is disabled; pages read existing narratives with the rule-based fallback. No
collectors run on Vercel itself.

## Daily data refresh

The GitHub Actions workflow `.github/workflows/daily-data.yml` runs at 16:30
Vietnam time, Monday to Friday, and can be started manually from the Actions tab.
It first runs `linvest sync-market` (heatmap: last 100 sessions of every listed
symbol) and `linvest sync-news --universe VN30 --days 30` (a news outage does not stop
the run), then `linvest recommendations daily --universe VN30 --with-peers`: closed-session
prices from SSI FastConnect for VN30 and their largest same-industry peers, then a
rebuild of the 30 valuations with `LLM_ENABLED=0`. It ends by reading the public
VN30 summary.

Repository secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
|---|---|
| `DATABASE_URL` | Neon connection string (direct endpoint) of the demo branch |
| `SSI_API_KEY` | SSI FastConnect consumer ID |
| `SSI_API_SECRET` | SSI FastConnect consumer secret |

Without these secrets the workflow logs a notice and skips the refresh. A daily
run fetches about 30 sessions per symbol; only rows inside that window are read,
and new sessions are written in one batched insert.

Market-wide rule backtests are available at `/backtest`, computed offline and
published to the existing database. The 01/12/2026 run covers 1,563 requested
symbols in 12 groups for 30/11/2023–30/11/2026; 466 meet the common-period criteria.
The remaining 1,097 have explicit data exclusion reasons. The page supports sector
filters, stock search, pagination, stock details and aggregated NAV. No ML model
is required. See [market rule backtests](market-rule-backtests.md).

PDF export is available. The web runs serverless Chromium at the private-token
endpoint `/api/pdf-renderer/render`. Both snapshots and the PDF cache are stored
in Neon (`report_snapshots`, migration 0006), so downloads survive separate
instances and redeployments. Snapshots expire after 24 hours; expired records
are removed in bounded batches when a new report is created. Maximum PDF size
is 4 MiB. The first render can take tens of seconds; repeated downloads use the
cached PDF.

The API's `PDF_RENDERER_URL` is the web origin plus `/api/pdf-renderer`. The API
and web share a server-only, sensitive `PDF_RENDERER_TOKEN`; both set
`REPORT_WEB_ORIGIN` to the public web origin. The renderer accepts only an exact
snapshot URL on that origin and blocks other browser network destinations.

## Updating the deployment

Pushing to `main` on GitHub triggers a production deployment (verified for the
web project on 02/12/2026). A manual deployment is still possible: from
`services/backend` run `vercel deploy --prod`, and from `apps/web` the same
command. Environment changes need a new deployment.

The backend `app.py` adds `src` to the import path because Vercel installs the
dependencies but does not install this package's source layout automatically.

## Verified

Public `/health`, `/ready`, VCB overview, recommendation and history return 200.
The API allows the demo web origin through CORS. Playwright verified the VCB
recommendation, financial table and mobile layout. AI status is visible but the
secret-editing form is hidden on the deployed site.

PDF content v2: new snapshots include the exact saved investment recommendation,
score groups, target prices, thesis, risks, narrative and valuation methods.
They also include OHLCV for the candle/volume/EMA29/EMA50 chart, common-date
VN-Index performance, and annual revenue/profit charts. The report form allows
1/3/6/12-month or full-history chart ranges. No scoring or AI runs during export.
Earlier snapshots and their PDFs keep their original content; create a new
report for the updated content.

PDF verification: created VCB reports through the public API and actual web form,
changed the range from 3 months (62 candles) to 6 months (125 candles), and
downloaded the file through the web button. The new PDF has 11 pages. Inspected
the cover, financial chart and candle page for Vietnamese fonts, values and
layout. The report's recommendation exactly matches the web endpoint. Mobile
width 390px has no horizontal overflow. Backend: 102 tests pass (số tại thời điểm viết mục này; kết quả hiện tại xem [bằng chứng kiểm thử](test-evidence.md)). Chart data and
renderer URL/authorization policy: 5 tests pass.

Vercel agent setup: CLI 68.0.0 authenticated as `klinq16`; official Vercel plugin
installed in user scope. Shared MCP endpoint `https://mcp.vercel.com` is configured
but its separate OAuth flow was not completed; deployment used the CLI.
