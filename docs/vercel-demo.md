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

PDF rendering and file-backed saved report snapshots are not supported in this
deployment: the renderer is not deployed and Vercel has no persistent local
filesystem. Financial tables, recommendations, history and Excel export are
separate from the PDF renderer.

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

Vercel agent setup: CLI 68.0.0 authenticated as `klinq16`; official Vercel plugin
installed in user scope. Shared MCP endpoint `https://mcp.vercel.com` is configured
but its separate OAuth flow was not completed; deployment used the CLI.
