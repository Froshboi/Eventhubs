ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_status_email_sent_at TIMESTAMPTZ;
