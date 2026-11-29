-- Up Migration

-- The waitlist: an email address, when the person agreed, and when the row was made. Nothing else.
-- This is not case data: no names, no answers, no letters, no IP address.

-- Supabase already has the anon and authenticated roles. Plain Postgres (Docker, CI) does not, so make them
-- here, so the revoke below and the tests mean the same thing everywhere.
-- waitlist_writer is the only role that may write. It cannot log in; the server logs in as a role that is
-- granted it (see docs/database.md).
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'waitlist_writer') THEN CREATE ROLE waitlist_writer NOLOGIN; END IF;
END
$$;

CREATE TABLE public.waitlist (
  email text NOT NULL UNIQUE CHECK (char_length(email) BETWEEN 3 AND 254 AND email = lower(email)),
  consent_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.waitlist ENABLE ROW LEVEL SECURITY;

-- Supabase grants every new table in public to anon, authenticated and service_role by default. Take it all back.
REVOKE ALL ON public.waitlist FROM PUBLIC, anon, authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON public.waitlist FROM service_role;
  END IF;
END
$$;

-- The server may add a row and delete a row. Deleting by address needs to read the email column, and Postgres
-- checks SELECT policies for that, so the writer gets a SELECT policy too. No UPDATE for anyone.
GRANT USAGE ON SCHEMA public TO waitlist_writer;
GRANT SELECT (email), INSERT (email, consent_at), DELETE ON public.waitlist TO waitlist_writer;
CREATE POLICY waitlist_writer_insert ON public.waitlist FOR INSERT TO waitlist_writer WITH CHECK (true);
CREATE POLICY waitlist_writer_select ON public.waitlist FOR SELECT TO waitlist_writer USING (true);
CREATE POLICY waitlist_writer_delete ON public.waitlist FOR DELETE TO waitlist_writer USING (true);

-- Down Migration

DROP TABLE public.waitlist;
