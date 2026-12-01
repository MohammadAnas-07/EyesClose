# Database

Last updated 2026-11-29.

## The rule

**No personal case data is ever stored.** That means no form answers, no names of the person who died, no
relation, no bank or SIM details, no letters, no death certificates, no Aadhaar or PAN, no account numbers.
The database never sees any of it, because the browser never sends it.

## What is stored

| Table | Fields | Why | Personal data? |
| --- | --- | --- | --- |
| `waitlist` (built) | `email` (lowercased, unique, at most 254 characters), `consent_at`, `created_at` | Know how many people joined. We may email them once when new letters or guides are added. No email has been sent, and no email sender is set up. | Yes (email). Consent first, nothing else stored, deletable. |
| `feedback` (planned) | message, consent given at, created at | Learn what to fix. | Possibly, if someone types it. Tell users not to. Deletable. |
| `event_counts` (planned) | event name, day, count | Counts like `letter_generated`. | No. No user id, IP or cookie. |

`consent_at` is the server's time when the request with the ticked box arrives. No IP address, name, answers or
letter content is stored, and no row is kept after someone leaves.

Addresses are stored as typed and are **not verified**. No email is sent. If sending is added later, it comes in
its own chunk with a confirmation step, and it can email the addresses already on the list.

Deletion: `/leave` deletes the row (`DELETE`, not a flag). It gives the same answer whether or not the address
was on the list.

## Who can do what

Row Level Security is on. There are no policies for `anon` or `authenticated`, and all their grants are revoked
(Supabase grants them everything on new `public` tables by default; the migration takes that back, and from
`service_role` too, because nothing uses the Supabase API).

- `waitlist_writer` (cannot log in): may insert `email` and `consent_at`, read `email` (Postgres needs that to
  delete by address) and delete. It cannot update, and cannot read `consent_at` or `created_at`.
- The server logs in as a role that is a member of `waitlist_writer` (production: `waitlist_app`, see below).
- `server/src/db.test.ts` checks all of this against a real Postgres.

## Limits in the database

A `BEFORE INSERT` trigger (`waitlist_private.enforce_limits`) skips a new row quietly when the table already
holds `waitlist_private.max_rows()` rows (5,000) or when `waitlist_private.max_new_per_day()` rows (500) were
added since midnight UTC. The endpoint still gives its usual answer, so nobody can tell a limit was hit. These
hold however many server instances run; the in-memory limits in `server/src/waitlist.ts` are only a cheap first
filter inside one instance. The functions live in the `waitlist_private` schema, which no API role can see or
call. Change a limit with a new migration. If the cap is reached, people who try to join are not added and are
not told; check the row count in Supabase now and then.

The migrations table lives in its own `migrations` schema, so Supabase's default grants on `public` never reach it.

## Where it runs

- Local and CI: Postgres 17. Locally in Docker (`docker-compose.yml`), in CI as a GitHub Actions service.
  The same migration file runs in both.
- Production (decided 2026-11-27): Supabase, Mumbai region (ap-south-1), used only as plain Postgres.
  The server functions run in Vercel's Mumbai region (`bom1`, set in `vercel.json`).

## Local database (Docker)

Docker is needed only for the database tests and for trying the waitlist form locally. Nothing else needs it.

```sh
npm run db:up        # start Postgres (docker compose up -d db)
npm run db:migrate   # apply migrations (needs DATABASE_URL, see .env.example)
npm run test         # the database tests run when DATABASE_URL is set, and are skipped when it is not
npm run db:down      # stop it (the data stays in the eyesclose-db volume)
```

`docker compose down -v` also deletes the local data. The database tests run the migration themselves and remove
their own rows afterwards. In CI, `REQUIRE_DB=1` makes them fail instead of skip if the database is missing.

## Setting up Supabase (production)

1. In Supabase, create a project. Choose the region **South Asia (Mumbai)**. Save the database password in a
   password manager.
2. From your computer, apply the migration once, using the **Session pooler** connection string from
   **Connect** (it works over IPv4):
   `DATABASE_URL='<session pooler string>' npm run db:migrate`
3. In the **SQL Editor**, make the login role the server uses. Use a long random password:
   `create role waitlist_app login password '<long random password>' in role waitlist_writer;`
4. In **Project Settings > Database**, turn on **Enforce SSL**, and download the CA certificate from
   **SSL Configuration**.
5. Optional, recommended: in **Project Settings > Data API**, turn the Data API off. Nothing uses it.

Then add the environment variables to Vercel (next section).

## Vercel environment variables

In **Settings > Environment Variables**. Values go only there, never in the repo or `vercel.json`.

| Name | Value |
| --- | --- |
| `DATABASE_URL` | The **Transaction pooler** connection string, with user `waitlist_app.<project ref>` and its password. No `sslmode` or other `ssl` settings in it: the server refuses them, because they would replace the certificate check. |
| `DATABASE_CA_CERT` | The whole text of the CA certificate from step 4, including the BEGIN and END lines. |

On Vercel the server refuses to connect without `DATABASE_CA_CERT`, so the connection is always checked.
Set them for **Production**. For **Preview**, use a second Supabase project or leave them unset (the form then
shows its calm error message), so test sign-ups never reach the real list.

## Migrations

- Tool: node-pg-migrate, plain SQL files in `server/migrations/` (only migration files may live there).
- Run: `npm run db:migrate` (needs `DATABASE_URL`, see `.env.example`). Undo the last one: `npm run db:migrate -- down`.
- Every migration PR must say what is stored and why, and confirm it is not case data.
