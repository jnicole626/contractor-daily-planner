# SoloStone private app setup

The internal app uses one shared Supabase Auth account for the owners. Only the email configured as `ALLOWED_LOGIN_EMAIL` can open the private dashboard or call business APIs. The current allowed address is `solostoneservices@gmail.com`. There is no sign-up page in the app. Customers do not sign in; their estimate approval page is available only through an unguessable, estimate-specific link.

## Supabase Auth setup

In Supabase, enable email/password sign-in and create the one user for `solostoneservices@gmail.com` through the dashboard. Use a strong password and store it in the business password manager. Disable public sign-ups in the Supabase Auth settings after creating the account. Google Cloud and Google OAuth are not required. Both owners can use the shared mailbox and account password, but the app will not distinguish which owner performed an action.

Do not use a Supabase service-role or secret API key for sign-in. The app uses the public anon/publishable key only from its server to verify the email/password with Supabase Auth; database access is separately performed by the server through `DATABASE_URL`.

## Replit Secrets

Add these values in the Replit app's **Tools → Secrets** panel. Do not commit credentials, put them in frontend code, or send them in chat.

| Secret | Purpose |
| --- | --- |
| `ALLOWED_LOGIN_EMAIL` | Set to `solostoneservices@gmail.com`; all other addresses are rejected by the app. |
| `SUPABASE_URL` | Supabase project URL. |
| `SUPABASE_ANON_KEY` | Supabase anon key, or set `SUPABASE_PUBLISHABLE_KEY` to the project's publishable key instead. Never use a secret/service-role key here. |
| `SESSION_SECRET` | Random signing secret for the app's eight-hour private session cookie. Generate one with `openssl rand -base64 48`. |
| `DATABASE_URL` | PostgreSQL connection string used by Drizzle. |
| `SMTP_HOST` | SMTP server host for sending estimate emails. |
| `SMTP_PORT` | SMTP port, commonly 587 (STARTTLS) or 465 (TLS). |
| `SMTP_USER` | SMTP account or provider-issued SMTP username. |
| `SMTP_PASS` | SMTP password or provider-issued SMTP token; never use an ordinary Gmail password. |
| `ESTIMATE_FROM_EMAIL` | Sender address verified with the chosen mail provider. |
| `PUBLIC_APP_URL` | Public app base URL used in customer approval links. |

Optional settings are `APP_ORIGIN` (exact browser origin if proxy headers are unusual), `SMTP_SECURE`, `SMTP_REQUIRE_TLS`, and `BUSINESS_TIME_ZONE`. The timezone defaults to `America/Chicago`; set it to the actual service-area zone before dispatch is relied on.

## Database setup

Use the Supabase PostgreSQL connection string as `DATABASE_URL`. Apply the Drizzle migrations from the repository root after reviewing the target database:

```bash
pnpm --filter @workspace/db exec drizzle-kit migrate
```

Apply migrations to a new or test database first. Do not run migrations against production until the schema change has been reviewed and a backup is available.

## Security and operations notes

- Serve the internal app and API over HTTPS. The session cookie is `HttpOnly`, signed, and short-lived; unsafe authenticated requests require a same-origin browser origin.
- The server accepts only the configured allowlisted email, even if another user exists in the Supabase project. The app has no public registration form.
- Customers do not sign in. Their approval page is reachable only with its high-entropy token and records typed-name acceptance against a specific estimate version.
- Email delivery uses SMTP. If email settings are absent, estimates can still be saved as drafts, but sending reports a configuration error and does not mark the estimate as sent.
- Dispatch applies team-member weekly availability and a 30-minute buffer before and after assigned jobs.
- Service plans support recurring lawn-care and landscaping visits; handyman and construction jobs can be quoted as individual fixed-price work.
