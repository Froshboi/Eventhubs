ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS organizer_notification_sent_at TIMESTAMPTZ;
