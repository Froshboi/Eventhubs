import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const PaystackOrderSchema = z.object({
  eventId: z.string().uuid(),
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(5),
  items: z
    .array(
      z.object({
        tierId: z.string().uuid(),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1)
    .max(20),
});

export const initializePaystackOrder = createServerFn({
  method: "POST",
})
  .middleware([requireSupabaseAuth])
  .validator((data) => PaystackOrderSchema.parse(data))
  .handler(async ({ data, context }) => {
    const reference = `EH-${crypto.randomUUID()}`;
    const { supabaseAdmin } =
      await import("@/integrations/supabase/client.server");
    const { data: createdOrder, error: orderError } = await supabaseAdmin.rpc(
      "create_pending_paystack_order",
      {
        p_buyer_id: context.userId,
        p_event_id: data.eventId,
        p_full_name: data.fullName,
        p_email: data.email,
        p_phone: data.phone,
        p_reference: reference,
        p_items: data.items.map((item) => ({
          tierId: item.tierId,
          quantity: item.quantity,
        })),
      },
    );

    if (orderError) throw new Error(orderError.message);
    if (
      !createdOrder ||
      typeof createdOrder.order_id !== "string" ||
      typeof createdOrder.total_ngn !== "number"
    ) {
      throw new Error("Could not create pending ticket order");
    }

    const amountKobo = createdOrder.total_ngn * 100;
    if (!Number.isSafeInteger(amountKobo)) {
      throw new Error("Order amount is outside Paystack's supported range");
    }

    const { initializePaystackTransaction } =
      await import("@/lib/paystack.server");
    const payment = await initializePaystackTransaction({
      email: data.email,
      amountKobo,
      reference,
      metadata: {
        order_id: createdOrder.order_id,
        event_id: data.eventId,
        ticket_items: data.items.map((item) => ({
          tier_id: item.tierId,
          quantity: item.quantity,
        })),
      },
    });

    return {
      orderId: createdOrder.order_id,
      reference: payment.reference,
      accessCode: payment.accessCode,
    };
  });

const VerifyPaystackSchema = z.object({
  orderId: z.string().uuid(),
  reference: z.string().min(8),
});

export const verifyPaystackPayment = createServerFn({
  method: "POST",
})
  .middleware([requireSupabaseAuth])
  .validator((data) => VerifyPaystackSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: order, error: orderError } = await context.supabase
      .from("orders")
      .select(
        "id, payment_method, payment_reference, payment_status, total_ngn",
      )
      .eq("id", data.orderId)
      .maybeSingle();

    if (orderError) throw new Error(orderError.message);
    if (!order) throw new Error("Order not found");
    if (
      order.payment_method !== "paystack" ||
      order.payment_reference !== data.reference
    ) {
      throw new Error("Payment reference does not match this order");
    }
    if (order.payment_status === "paid") return { paid: true };

    const { verifyPaystackTransaction } = await import("@/lib/paystack.server");
    const transaction = await verifyPaystackTransaction(data.reference);
    if (transaction.reference !== data.reference) {
      throw new Error("Paystack verification returned a different reference");
    }
    if (transaction.status !== "success") return { paid: false };
    if (
      transaction.currency !== "NGN" ||
      transaction.amount !== order.total_ngn * 100
    ) {
      throw new Error("Verified Paystack amount does not match the order");
    }

    const { supabaseAdmin } =
      await import("@/integrations/supabase/client.server");
    const { error: fulfillError } = await supabaseAdmin.rpc(
      "fulfill_paystack_order",
      {
        p_reference: data.reference,
        p_amount_kobo: transaction.amount,
        p_transaction_id: String(transaction.id),
      },
    );

    if (fulfillError) throw new Error(fulfillError.message);
    return { paid: true };
  });

export const getMyTickets = createServerFn({
  method: "GET",
})
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("tickets").select(`
      id,
      serial,
      holder_name,
      checked_in_at,
      tier:ticket_tiers(name, price_ngn),
      event:events(id, slug, title, cover_url, venue, city, starts_at),
      order:orders!inner(buyer_id, created_at)
    `);

    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getOrderWithTickets = createServerFn({
  method: "GET",
})
  .middleware([requireSupabaseAuth])
  .validator((data) => z.object({ orderId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: order, error } = await context.supabase
      .from("orders")
      .select(
        `
        *,
        event:events(*),
        tickets(
          *,
          tier:ticket_tiers(name, price_ngn)
        )
      `,
      )
      .eq("id", data.orderId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!order) throw new Error("Order not found");
    return order;
  });
