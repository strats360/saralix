# Where Saralix data is

This covers the India site (app.saralix.com). Each other site has its own database, bucket and Worker; see [MULTI_COUNTRY.md](MULTI_COUNTRY.md).

| Data | Where it's stored | Checked how |
|---|---|---|
| The database: employees, payroll, attendance, leave, everything else | Neon Postgres. The region was chosen when the Neon project was created and can't be changed later. | Every deploy prints `Database: Neon, region ...`, and `/api/health` reports `databaseRegion`. Or: Neon console → the project → Settings. |
| Files: documents, receipts, photos, payslip PDFs, kiosk photos | Cloudflare R2 bucket `saralix-files`, created on 19 Nov 2026 with the location hint "Asia-Pacific". | Every deploy prints the location Cloudflare reports, and `/api/health` reports `filesLocation`. Or: Cloudflare dashboard → R2 → the bucket → Settings. |
| Backups | Neon point-in-time history, inside the same Neon project and region. The monthly restore drill copies to a branch in the same project and reads only counts. | Neon console → the project → Branches / History. |

## Where data passes through without being stored

- **Cloudflare's network:** the app runs as a Cloudflare Worker. Requests are handled in the Cloudflare data centre nearest the person, then the database is reached through Hyperdrive. Hyperdrive's query caching is turned off, so it doesn't keep query results. Worker logs (Cloudflare observability) hold error messages and request details, not database contents.
- **Email:** emails go out through Cloudflare Email Service (or Resend, if set up instead).
- **Payments:** subscription payments go through Cashfree, in India.
- **Deploys:** GitHub Actions (on machines in the US) apply database migrations and load reference data (plans, statutory rules, feature flags). Tests run against a throwaway local database, never the live one.
- **On the device only:** receipt reading and face matching for the kiosk run in the browser. The kiosk sends face numbers and a small punch photo, which are stored like any other data above.
- **AI tools (MCP):** when a person connects an AI assistant, the answers they ask for go to that assistant's provider. Admins control this under Settings → AI tools, and it's off by default.

## Keeping it where it should be

- **Pin the database region:** add `"databaseRegion": "aws-..."` to the site in `deploy/instances.json`. A deploy then stops, with nothing changed, if the database is anywhere else.
- **A region hint isn't a guarantee:** an R2 location hint only sets where a new bucket starts. Only an R2 *jurisdiction* (currently EU, FedRAMP and US) guarantees where data stays, and there's no India one.
- **Neon has no India region:** at the time of writing its nearest region is Singapore (`aws-ap-southeast-1`). If data must stay in India, the database needs a provider with an Indian region, and a migration.
