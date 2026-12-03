import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null;
}

function jsonResponse(body: JsonRecord, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers":
        "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Content-Type": "application/json",
    },
  });
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function sendTicketConfirmation(
  supabase: ReturnType<typeof createClient>,
  reference: string,
  resendApiKey: string,
  fromEmail: string,
) {
  const { data: confirmedOrder, error: confirmedOrderError } = await supabase
    .from("orders")
    .select(
      `
      email,
      full_name,
      confirmation_email_sent_at,
      event:events(title),
      tickets(serial, tier:ticket_tiers(name))
    `,
    )
    .eq("payment_reference", reference)
    .maybeSingle();

  if (confirmedOrderError) throw confirmedOrderError;
  if (!confirmedOrder) throw new Error("Paid Paystack order not found");
  if (confirmedOrder.confirmation_email_sent_at) return;
  if (
    typeof confirmedOrder.email !== "string" ||
    typeof confirmedOrder.full_name !== "string"
  ) {
    throw new Error("Paid Paystack order is missing buyer details");
  }

  const eventValue = confirmedOrder.event;
  const eventRecord = Array.isArray(eventValue) ? eventValue[0] : eventValue;
  const eventName =
    isRecord(eventRecord) && typeof eventRecord.title === "string"
      ? eventRecord.title
      : "your event";
  const tickets = Array.isArray(confirmedOrder.tickets)
    ? confirmedOrder.tickets
    : [];
  const ticketDetails = tickets
    .map((ticket: unknown) => {
      if (!isRecord(ticket) || typeof ticket.serial !== "string") return null;
      const tier = Array.isArray(ticket.tier) ? ticket.tier[0] : ticket.tier;
      const tierName =
        isRecord(tier) && typeof tier.name === "string" ? tier.name : "Ticket";
      return {
        serial: ticket.serial,
        html: `<li>${escapeHtml(tierName)}: <strong>${escapeHtml(ticket.serial)}</strong></li>`,
      };
    })
    .filter(
      (ticket): ticket is { serial: string; html: string } => ticket !== null,
    )
    .sort((left, right) => left.serial.localeCompare(right.serial));

  if (ticketDetails.length === 0) {
    throw new Error("Paid Paystack order has no tickets to email");
  }

  const emailResponse = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `paystack-ticket-${reference}`,
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [confirmedOrder.email],
      subject: `Your ticket for ${eventName.replace(/[\r\n]/g, " ")}`,
      html: `<p>Hi ${escapeHtml(confirmedOrder.full_name)},</p><p>Your payment is confirmed for <strong>${escapeHtml(eventName)}</strong>. Your ticket${ticketDetails.length === 1 ? " is" : "s are"} included in this email.</p><ul>${ticketDetails.map((ticket) => ticket.html).join("")}</ul><p>View your tickets anytime on EventsHub: <a href="https://eventhubs.name.ng/my-tickets">My Tickets</a>.</p>`,
    }),
  });
  if (!emailResponse.ok) {
    throw new Error(
      `Ticket confirmation email failed (${emailResponse.status})`,
    );
  }

  const { error: emailUpdateError } = await supabase
    .from("orders")
    .update({ confirmation_email_sent_at: new Date().toISOString() })
    .eq("payment_reference", reference)
    .is("confirmation_email_sent_at", null);

  if (emailUpdateError) throw emailUpdateError;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return jsonResponse({ received: true });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const authorization = request.headers.get("Authorization");
    const token = authorization?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return jsonResponse({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const paystackSecretKey = Deno.env.get("PAYSTACK_SECRET_KEY");
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
    if (
      !supabaseUrl ||
      !serviceRoleKey ||
      !paystackSecretKey ||
      !resendApiKey ||
      !fromEmail
    ) {
      throw new Error("Missing payment status notification configuration");
    }

    const body: unknown = await request.json();
    if (
      !isRecord(body) ||
      typeof body.orderId !== "string" ||
      typeof body.reference !== "string"
    ) {
      return jsonResponse({ error: "Invalid request" }, 400);
    }
    const { orderId, reference } = body;
    if (
      !/^[\da-f]{8}-[\da-f]{4}-[1-5][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(
        orderId,
      ) ||
      !/^EH-[\da-f-]{36}$/i.test(reference)
    ) {
      return jsonResponse({ error: "Invalid order or payment reference" }, 400);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } =
      await supabase.auth.getUser(token);
    if (authError || !authData.user)
      return jsonResponse({ error: "Unauthorized" }, 401);

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select(
        `
        id,
        buyer_id,
        total_ngn,
        email,
        full_name,
        payment_method,
        payment_status,
        payment_reference,
        payment_status_email_sent_at,
        confirmation_email_sent_at,
        event:events(title)
      `,
      )
      .eq("id", orderId)
      .maybeSingle();

    if (orderError) throw orderError;
    if (
      !order ||
      order.buyer_id !== authData.user.id ||
      order.payment_method !== "paystack" ||
      order.payment_reference !== reference
    ) {
      return jsonResponse({ error: "Paystack order not found" }, 404);
    }
    if (order.payment_status === "paid") {
      await sendTicketConfirmation(
        supabase,
        reference,
        resendApiKey,
        fromEmail,
      );
      return jsonResponse({ outcome: "success", emailSent: true });
    }
    if (order.payment_status !== "pending") {
      return jsonResponse({ outcome: "pending", emailSent: false });
    }

    const verifyResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${paystackSecretKey}` } },
    );
    const verifyResult: unknown = await verifyResponse.json();
    if (
      !verifyResponse.ok ||
      !isRecord(verifyResult) ||
      verifyResult.status !== true ||
      !isRecord(verifyResult.data)
    ) {
      throw new Error("Paystack transaction verification failed");
    }

    const transaction = verifyResult.data;
    if (
      transaction.reference !== reference ||
      transaction.currency !== "NGN" ||
      transaction.amount !== order.total_ngn * 100 ||
      typeof transaction.status !== "string"
    ) {
      throw new Error(
        "Verified Paystack transaction details do not match the order",
      );
    }
    if (transaction.status === "success") {
      if (typeof transaction.id !== "number") {
        throw new Error("Verified Paystack transaction is missing its ID");
      }

      const { error: fulfillError } = await supabase.rpc(
        "fulfill_paystack_order",
        {
          p_reference: reference,
          p_amount_kobo: transaction.amount,
          p_transaction_id: String(transaction.id),
        },
      );
      if (fulfillError) throw fulfillError;

      await sendTicketConfirmation(
        supabase,
        reference,
        resendApiKey,
        fromEmail,
      );
      return jsonResponse({ outcome: "success", emailSent: true });
    }
    if (transaction.status !== "failed" && transaction.status !== "abandoned") {
      return jsonResponse({ outcome: "pending", emailSent: false });
    }
    if (order.payment_status_email_sent_at) {
      return jsonResponse({ outcome: transaction.status, emailSent: true });
    }

    const eventValue = order.event;
    const eventRecord = Array.isArray(eventValue) ? eventValue[0] : eventValue;
    const eventName =
      isRecord(eventRecord) && typeof eventRecord.title === "string"
        ? eventRecord.title
        : "your event";
    const isAbandoned = transaction.status === "abandoned";
    const subject = `Payment not completed for ${eventName.replace(/[\r\n]/g, " ")}`;
    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `paystack-status-${reference}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [order.email],
        subject,
        html: `<p>Hi ${escapeHtml(order.full_name)},</p><p>Paystack reports that your payment for <strong>${escapeHtml(eventName)}</strong> was ${isAbandoned ? "abandoned before completion" : "not successful"}.</p><p>No ticket has been issued for this order. You can return to EventsHub and try checkout again if you still want to attend.</p><p>If your account was debited or you believe this is incorrect, please contact support and include payment reference <strong>${escapeHtml(reference)}</strong>. If Paystack later confirms a successful payment, we will send a separate ticket confirmation.</p>`,
      }),
    });
    if (!emailResponse.ok) {
      throw new Error(`Payment status email failed (${emailResponse.status})`);
    }

    const { error: updateError } = await supabase
      .from("orders")
      .update({ payment_status_email_sent_at: new Date().toISOString() })
      .eq("id", orderId)
      .is("payment_status_email_sent_at", null);
    if (updateError) throw updateError;

    return jsonResponse({ outcome: transaction.status, emailSent: true });
  } catch (error) {
    console.error("Paystack payment status notification failed", error);
    return jsonResponse({ error: "Payment status notification failed" }, 500);
  }
});
