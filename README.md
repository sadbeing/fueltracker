# Fuel log

Next.js + Postgres. Local dev needs no setup (embedded PGlite in `.data/`): `npm run dev`.

## Env vars (see .env.local for generated dev values)
- `DATABASE_URL` – any Postgres (Neon etc.). Tables are created on first request. Unset = local PGlite.
- `AUTH_SECRET` – random 32+ bytes. `CRON_SECRET` – random string (Vercel sends it to the cron route).
- `VAPID_PUBLIC` / `VAPID_PRIVATE` / `VAPID_SUBJECT` – push keys: `node -e "console.log(require('web-push').generateVAPIDKeys())"`

## Deploy
Create the Vercel project on the target account, add a Postgres from Marketplace (sets `DATABASE_URL`), add the vars above, deploy.
`vercel.json` runs `/api/cron` daily (02:30 UTC): refreshes fuel price, sends oil + monthly-km reminders.
