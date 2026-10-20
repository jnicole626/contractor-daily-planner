# SoloStone private app setup

The internal dashboard is restricted to the business team with one shared business passphrase. There is no public registration or customer account area. A customer can open only the unguessable approval page linked from an estimate email; that page does not expose the internal dashboard or job APIs.

## Required server environment

Configure these values in the API host's secret/environment settings. Do not place credentials in frontend code, a checked-in `.env` file, or customer-facing messages.

| Variable | Purpose |
| --- | --- |
| `APP_PASSWORD` | Strong shared passphrase for the two business users. |
| `SESSION_SECRET` | High-entropy HMAC key used to sign eight-hour private sessions. Generate a fresh value, for example with `openssl rand -base64 48`. |
| `DATABASE_URL` | PostgreSQL connection string used by Drizzle. |
| `SMTP_HOST` | SMTP server host for outbound estimate mail. |
| `SMTP_PORT` | SMTP port, commonly 587 (STARTTLS) or 465 (TLS). |
| `SMTP_USER` | SMTP account or provider-issued SMTP username. |
| `SMTP_PASS` | SMTP password or provider-issued SMTP token; never use an ordinary Gmail password. |
| `ESTIMATE_FROM_EMAIL` | Sender address verified with the chosen mail provider. |
| `PUBLIC_APP_URL` | Public base URL where customers can open the approval page, e.g. `https://app.example.com`. |
| `APP_ORIGIN` | Optional exact origin such as `https://app.example.com` when a reverse proxy's host/protocol headers do not match the browser origin. |
| `SMTP_SECURE` | Optional `true` to use implicit TLS; port 465 enables it by default. |
| `SMTP_REQUIRE_TLS` | Optional; defaults to requiring TLS for non-implicit-TLS SMTP. Set `false` only if the mail provider explicitly requires it. |
| `BUSINESS_TIME_ZONE` | Optional IANA time zone used for team availability, same-day scheduling, and dispatch conflict checks. Defaults to `America/Chicago`; set the actual service-area zone (for example, `America/Denver`) before production use. |

If email settings are absent, estimates can still be saved as drafts, but the send action returns a clear configuration error and does not mark the estimate as sent. The approval URL is embedded in the email; the internal UI no longer asks you to copy and send a link manually.

## Database setup

After configuring PostgreSQL, apply both Drizzle migrations from the repository root:

```bash
pnpm --filter @workspace/db exec drizzle-kit migrate
```

Apply migrations to a new/test database first. Do not run migrations against production until the schema change has been reviewed and a backup is available.

## Security and operations notes

- Serve the internal app and API over HTTPS in production. The session cookie is `HttpOnly`, signed, and short-lived; unsafe authenticated requests also require a same-origin browser origin.
- Use a private deployment or access-controlled hosting in addition to the app passphrase. Do not publish internal APIs as an unauthenticated public service.
- Customers do not sign in. Their approval page is reachable only with its high-entropy token and records typed-name acceptance against the specific estimate version.
- Email delivery uses SMTP so the app can work with a business mailbox or an email provider that supplies SMTP credentials. No message is sent during development or migration.
- Dispatch applies team-member weekly availability and a 30-minute buffer before and after assigned jobs. Confirm `BUSINESS_TIME_ZONE` before relying on those checks; it affects API validation, not the viewer's browser time zone.
- Service plans are intended for recurring lawn-care and landscaping visits. Handyman and construction work can be created and quoted as individual fixed-price jobs.
