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

PDF verification: created a VCB report through the public API and downloaded it
through the real web button. Chromium produced an 8-page, 419,569-byte PDF in
about 17 seconds on the first request. Inspected the first page for Vietnamese
fonts, chart, branding and footer; subsequent downloads use the saved PDF.
Backend: 99 tests pass. Renderer URL/authorization policy: 2 tests pass.

Vercel agent setup: CLI 68.0.0 authenticated as `klinq16`; official Vercel plugin
installed in user scope. Shared MCP endpoint `https://mcp.vercel.com` is configured
but its separate OAuth flow was not completed; deployment used the CLI.
