import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function makeSerial() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const rand = (n: number) =>
    Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `EH-${rand(4)}-${rand(4)}`;
}

serve(async (req: Request) => {
  try {
    const body = await req.json();
    console.log("Kora webhook:", body);

    const reference = body?.data?.reference ?? body?.reference;
    const status = body?.data?.status ?? body?.status;

    if (!reference) {
      return new Response(JSON.stringify({ error: "Missing reference" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (status && status !== "success" && status !== "successful") {
      return new Response(JSON.stringify({ ignored: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("*")
      .eq("payment_reference", reference)
      .maybeSingle();

    if (orderError || !order) {
      console.error(orderError);
      return new Response(JSON.stringify({ error: "Order not found" }), { status: 404 });
    }

    // Prevent duplicate processing — safe to check before mutating anything
    if (order.payment_status === "paid") {
      return new Response(JSON.stringify({ success: true, message: "Already processed" }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: event, error: eventError } = await supabase
      .from("events")
      .select("organizer_id")
      .eq("id", order.event_id)
      .single();

    if (eventError || !event) {
      throw new Error("Could not determine organizer");
    }

    const { data: items, error: itemsError } = await supabase
      .from("order_items")
      .select("*")
      .eq("order_id", order.id);

    if (itemsError) throw itemsError;
    if (!items?.length) throw new Error("No order items found");

    // 1. Create tickets
    const ticketRows: any[] = [];
    for (const item of items) {
      for (let i = 0; i < item.quantity; i++) {
        ticketRows.push({
          order_id: order.id,
          event_id: order.event_id,
          tier_id: item.tier_id,
          serial: makeSerial(),
          holder_name: order.full_name,
        });
      }
    }

    const { error: ticketError } = await supabase.from("tickets").insert(ticketRows);
    if (ticketError) throw ticketError;

    // 2. Increment sold quantity per tier
    for (const item of items) {
      const { error: incError } = await supabase.rpc("increment_ticket_sales", {
        p_tier_id: item.tier_id,
        p_quantity: item.quantity,
      });
      if (incError) throw incError;
    }

    // 3. Credit organizer balance
    const platformFeePercent = 0.075;
    const platformFee = Math.round(order.total_ngn * platformFeePercent);
    const organizerAmount = order.total_ngn - platformFee;

    const { error: balanceError } = await supabase.rpc("credit_organizer_balance", {
      p_organizer_id: event.organizer_id,
      p_amount: organizerAmount,
    });
    if (balanceError) throw balanceError;

    // 4. Mark order paid LAST — only after tickets + balance succeeded
    const { error: updateError } = await supabase
      .from("orders")
      .update({
        payment_status: "paid",
        status: "paid",
        paid_at: new Date().toISOString(),
      })
      .eq("id", order.id);
    if (updateError) throw updateError;

    return new Response(JSON.stringify({ success: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});