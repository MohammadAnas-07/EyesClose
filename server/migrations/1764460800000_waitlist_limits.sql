-- Up Migration

-- Limits on the waitlist that hold however many server instances run: they live in the database.
-- When a limit is reached, the new row is skipped quietly (the trigger returns NULL), so the endpoint gives
-- the same calm answer as always and nobody can tell from outside that a limit was hit.
-- Everything here sits in its own schema, which no API role can see or call.
CREATE SCHEMA waitlist_private;
REVOKE ALL ON SCHEMA waitlist_private FROM PUBLIC;

-- The two limits. Change them here (in a new migration), nowhere else.
CREATE FUNCTION waitlist_private.max_rows() RETURNS integer LANGUAGE sql IMMUTABLE AS 'SELECT 5000';
CREATE FUNCTION waitlist_private.max_new_per_day() RETURNS integer LANGUAGE sql IMMUTABLE AS 'SELECT 500';

-- SECURITY DEFINER so it can count rows the writer role may not read. search_path is empty and every name is
-- qualified, so nothing can be swapped in. The advisory lock makes concurrent inserts take turns, so two at once
-- cannot both slip past a limit.
CREATE FUNCTION waitlist_private.enforce_limits() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('public.waitlist limits'));
  IF (SELECT pg_catalog.count(*) FROM public.waitlist) >= waitlist_private.max_rows() THEN
    RETURN NULL;
  END IF;
  -- One day is a calendar day in UTC.
  IF (SELECT pg_catalog.count(*) FROM public.waitlist
      WHERE created_at >= pg_catalog.date_trunc('day', pg_catalog.now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')
     >= waitlist_private.max_new_per_day() THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END
$$;

-- New functions are callable by PUBLIC by default. Take that back from everyone.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA waitlist_private FROM PUBLIC, anon, authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA waitlist_private FROM service_role;
    REVOKE ALL ON SCHEMA waitlist_private FROM service_role;
  END IF;
END
$$;

CREATE TRIGGER waitlist_limits BEFORE INSERT ON public.waitlist
  FOR EACH ROW EXECUTE FUNCTION waitlist_private.enforce_limits();

-- Down Migration

DROP TRIGGER waitlist_limits ON public.waitlist;
DROP SCHEMA waitlist_private CASCADE;
