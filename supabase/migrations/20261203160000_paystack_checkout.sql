CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  tier_id UUID NOT NULL REFERENCES public.ticket_tiers(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_ngn INTEGER CHECK (unit_price_ngn >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, tier_id)
);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS paystack_transaction_id TEXT,
  ADD COLUMN IF NOT EXISTS confirmation_email_sent_at TIMESTAMPTZ;

ALTER TABLE public.orders ALTER COLUMN status SET DEFAULT 'pending';
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS unit_price_ngn INTEGER;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_items FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.order_items TO service_role;

CREATE TABLE IF NOT EXISTS public.organizer_balances (
  organizer_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  available_balance INTEGER NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
  pending_balance INTEGER NOT NULL DEFAULT 0 CHECK (pending_balance >= 0),
  total_paid_out INTEGER NOT NULL DEFAULT 0 CHECK (total_paid_out >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.organizer_balances
  ADD COLUMN IF NOT EXISTS available_balance INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pending_balance INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_paid_out INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.organizer_balances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organizer_balances FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.organizer_balances TO service_role;

CREATE UNIQUE INDEX IF NOT EXISTS orders_paystack_reference_uidx
  ON public.orders (payment_reference)
  WHERE payment_method = 'paystack' AND payment_reference IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS orders_paystack_transaction_uidx
  ON public.orders (paystack_transaction_id)
  WHERE paystack_transaction_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_pending_paystack_order(
  p_buyer_id UUID,
  p_event_id UUID,
  p_full_name TEXT,
  p_email TEXT,
  p_phone TEXT,
  p_reference TEXT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_status TEXT;
  v_order_id UUID;
  v_total_ngn INTEGER;
  v_input_count INTEGER;
  v_tier_count INTEGER;
  v_item RECORD;
  v_quantity_total INTEGER;
  v_quantity_sold INTEGER;
BEGIN
  IF p_buyer_id IS NULL
     OR p_event_id IS NULL
     OR length(trim(p_full_name)) < 2
     OR p_email !~* '^[^@]+@[^@]+\.[^@]+$'
     OR length(trim(p_phone)) < 5
     OR length(trim(p_reference)) < 8
     OR jsonb_typeof(p_items) <> 'array'
     OR jsonb_array_length(p_items) < 1
     OR jsonb_array_length(p_items) > 20 THEN
    RAISE EXCEPTION 'Invalid Paystack order details';
  END IF;

  SELECT status INTO v_event_status
  FROM public.events
  WHERE id = p_event_id;

  IF NOT FOUND OR v_event_status <> 'published' THEN
    RAISE EXCEPTION 'Event is not available for checkout';
  END IF;

  SELECT count(*) INTO v_input_count
  FROM jsonb_to_recordset(p_items) AS item("tierId" UUID, quantity INTEGER);

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_items) AS item("tierId" UUID, quantity INTEGER)
    WHERE item."tierId" IS NULL OR item.quantity IS NULL OR item.quantity < 1 OR item.quantity > 20
  ) OR EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_items) AS item("tierId" UUID, quantity INTEGER)
    GROUP BY item."tierId"
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Invalid ticket selection';
  END IF;

  SELECT count(*), coalesce(sum(tier.price_ngn * item.quantity), 0)::INTEGER
  INTO v_tier_count, v_total_ngn
  FROM jsonb_to_recordset(p_items) AS item("tierId" UUID, quantity INTEGER)
  JOIN public.ticket_tiers AS tier
    ON tier.id = item."tierId" AND tier.event_id = p_event_id;

  IF v_tier_count <> v_input_count OR v_total_ngn <= 0 THEN
    RAISE EXCEPTION 'Ticket selection is invalid or unavailable';
  END IF;

  FOR v_item IN
    SELECT item."tierId" AS tier_id, item.quantity
    FROM jsonb_to_recordset(p_items) AS item("tierId" UUID, quantity INTEGER)
    ORDER BY item."tierId"
  LOOP
    SELECT quantity_total, quantity_sold
    INTO v_quantity_total, v_quantity_sold
    FROM public.ticket_tiers
    WHERE id = v_item.tier_id AND event_id = p_event_id
    FOR UPDATE;

    IF NOT FOUND OR v_quantity_total - v_quantity_sold < v_item.quantity THEN
      RAISE EXCEPTION 'Not enough tickets remaining';
    END IF;
  END LOOP;

  INSERT INTO public.orders (
    buyer_id,
    event_id,
    full_name,
    email,
    phone,
    payment_method,
    total_ngn,
    status,
    payment_status,
    payment_reference
  )
  VALUES (
    p_buyer_id,
    p_event_id,
    trim(p_full_name),
    lower(trim(p_email)),
    trim(p_phone),
    'paystack',
    v_total_ngn,
    'pending',
    'pending',
    p_reference
  )
  RETURNING id INTO v_order_id;

  INSERT INTO public.order_items (order_id, tier_id, quantity, unit_price_ngn)
  SELECT v_order_id, tier.id, item.quantity, tier.price_ngn
  FROM jsonb_to_recordset(p_items) AS item("tierId" UUID, quantity INTEGER)
  JOIN public.ticket_tiers AS tier
    ON tier.id = item."tierId" AND tier.event_id = p_event_id;

  RETURN jsonb_build_object('order_id', v_order_id, 'total_ngn', v_total_ngn);
END;
$$;

CREATE OR REPLACE FUNCTION public.fulfill_paystack_order(
  p_reference TEXT,
  p_amount_kobo BIGINT,
  p_transaction_id TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_organizer_id UUID;
  v_platform_fee_bps INTEGER;
  v_platform_fee INTEGER;
  v_organizer_amount INTEGER;
  v_item RECORD;
  v_ticket_index INTEGER;
  v_verified_total INTEGER;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE payment_reference = p_reference
    AND payment_method = 'paystack'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Paystack order not found';
  END IF;

  IF v_order.payment_status = 'paid' THEN
    IF v_order.paystack_transaction_id IS DISTINCT FROM p_transaction_id THEN
      RAISE EXCEPTION 'Order was paid by a different transaction';
    END IF;
    RETURN FALSE;
  END IF;

  IF v_order.payment_status <> 'pending'
     OR p_amount_kobo <> v_order.total_ngn::BIGINT * 100
     OR p_transaction_id IS NULL THEN
    RAISE EXCEPTION 'Paystack transaction does not match pending order';
  END IF;

  SELECT event.organizer_id INTO v_organizer_id
  FROM public.events AS event
  WHERE event.id = v_order.event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order event not found';
  END IF;

  SELECT coalesce(sum(coalesce(item.unit_price_ngn, tier.price_ngn) * item.quantity), 0)::INTEGER
  INTO v_verified_total
  FROM public.order_items AS item
  JOIN public.ticket_tiers AS tier ON tier.id = item.tier_id
  WHERE item.order_id = v_order.id;

  IF v_verified_total <> v_order.total_ngn THEN
    RAISE EXCEPTION 'Stored order total does not match order items';
  END IF;

  FOR v_item IN
    SELECT tier_id, sum(quantity)::INTEGER AS quantity
    FROM public.order_items
    WHERE order_id = v_order.id
    GROUP BY tier_id
    ORDER BY tier_id
  LOOP
    UPDATE public.ticket_tiers
    SET quantity_sold = quantity_sold + v_item.quantity
    WHERE id = v_item.tier_id
      AND quantity_total - quantity_sold >= v_item.quantity;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Not enough tickets remaining to fulfill paid order';
    END IF;

    FOR v_ticket_index IN 1..v_item.quantity LOOP
      INSERT INTO public.tickets (
        order_id,
        event_id,
        tier_id,
        serial,
        holder_name
      )
      VALUES (
        v_order.id,
        v_order.event_id,
        v_item.tier_id,
        'EH-' || upper(substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 12)),
        v_order.full_name
      );
    END LOOP;
  END LOOP;

  SELECT coalesce(profile.platform_fee_bps, 750)
  INTO v_platform_fee_bps
  FROM public.organizer_profiles AS profile
  WHERE profile.user_id = v_organizer_id;

  v_platform_fee_bps := coalesce(v_platform_fee_bps, 750);
  v_platform_fee := round(v_order.total_ngn * v_platform_fee_bps / 10000.0)::INTEGER;
  v_organizer_amount := v_order.total_ngn - v_platform_fee;

  INSERT INTO public.organizer_balances (organizer_id, available_balance, updated_at)
  VALUES (v_organizer_id, v_organizer_amount, now())
  ON CONFLICT (organizer_id)
  DO UPDATE SET
    available_balance = public.organizer_balances.available_balance + EXCLUDED.available_balance,
    updated_at = now();

  UPDATE public.orders
  SET payment_status = 'paid',
      status = 'paid',
      paid_at = now(),
      paystack_transaction_id = p_transaction_id
  WHERE id = v_order.id;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.create_pending_paystack_order(UUID, UUID, TEXT, TEXT, TEXT, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_pending_paystack_order(UUID, UUID, TEXT, TEXT, TEXT, TEXT, JSONB)
  TO service_role;

REVOKE ALL ON FUNCTION public.fulfill_paystack_order(TEXT, BIGINT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fulfill_paystack_order(TEXT, BIGINT, TEXT)
  TO service_role;
