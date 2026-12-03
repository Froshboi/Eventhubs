CREATE OR REPLACE FUNCTION public.delete_organizer_event(
  p_event_id UUID,
  p_organizer_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_organizer_id UUID;
BEGIN
  SELECT organizer_id
  INTO v_organizer_id
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND OR v_organizer_id IS DISTINCT FROM p_organizer_id THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  UPDATE public.events
  SET status = 'draft', updated_at = now()
  WHERE id = p_event_id;

  IF EXISTS (SELECT 1 FROM public.orders WHERE event_id = p_event_id)
     OR EXISTS (SELECT 1 FROM public.tickets WHERE event_id = p_event_id)
     OR EXISTS (
       SELECT 1
       FROM public.ticket_tiers
       WHERE event_id = p_event_id AND quantity_sold > 0
     )
     OR EXISTS (SELECT 1 FROM public.ticket_refund_requests WHERE event_id = p_event_id) THEN
    RETURN FALSE;
  END IF;

  DELETE FROM public.events WHERE id = p_event_id;
  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_organizer_event(UUID, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_organizer_event(UUID, UUID)
  TO service_role;

CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.draft_past_events()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_drafted_count INTEGER;
BEGIN
  UPDATE public.events
  SET status = 'draft', updated_at = now()
  WHERE status IN ('published', 'ended')
    AND (
      (COALESCE(ends_at, starts_at) AT TIME ZONE 'Africa/Lagos')::DATE
      < (now() AT TIME ZONE 'Africa/Lagos')::DATE
    );

  GET DIAGNOSTICS v_drafted_count = ROW_COUNT;
  RETURN v_drafted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.draft_past_events()
  FROM PUBLIC, anon, authenticated;

SELECT public.draft_past_events();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM cron.job
    WHERE jobname = 'draft-past-events-daily'
  ) THEN
    PERFORM cron.schedule(
      'draft-past-events-daily',
      '15 0 * * *',
      'SELECT public.draft_past_events();'
    );
  END IF;
END;
$$;
