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

The web production environment has `NEXT_PUBLIC_API_BASE_URL` set to the public
API URL. API environment variables are configured on Vercel; credentials are
sensitive variables. Local `.env` files and `.vercel` metadata are excluded from
Git and deployment uploads. No secrets are needed in the web bundle.

`APP_ENV=production` disables owner-local AI/SSI credential editing. AI generation
is disabled; pages read existing narratives with the rule-based fallback. No
scheduled collectors or analysis jobs run on Vercel in this demo.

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

Vercel CLI is authenticated and each local project directory is linked. From
`services/backend` run `vercel deploy --prod`; from `apps/web` run the same
command to update the frontend. Environment changes need a new deployment.
Automatic Git deployments have not been connected.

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
width 390px has no horizontal overflow. Backend: 102 tests pass. Chart data and
renderer URL/authorization policy: 5 tests pass.

Vercel agent setup: CLI 68.0.0 authenticated as `klinq16`; official Vercel plugin
installed in user scope. Shared MCP endpoint `https://mcp.vercel.com` is configured
but its separate OAuth flow was not completed; deployment used the CLI.
