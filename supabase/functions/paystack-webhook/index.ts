import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null;
}

function jsonResponse(body: JsonRecord, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function bytesFromHex(value: string) {
  if (!/^[\da-f]{128}$/i.test(value)) return null;
  return Uint8Array.from(value.match(/.{2}/g)!, (byte) => parseInt(byte, 16));
}

async function hasValidSignature(
  rawBody: string,
  signature: string,
  secret: string,
) {
  const signatureBytes = bytesFromHex(signature);
  if (!signatureBytes) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    "HMAC",
    key,
    signatureBytes,
    new TextEncoder().encode(rawBody),
  );
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const secretKey = Deno.env.get("PAYSTACK_SECRET_KEY");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!secretKey || !supabaseUrl || !serviceRoleKey) {
      throw new Error("Missing Paystack webhook environment configuration");
    }

    const rawBody = await request.text();
    const signature = request.headers.get("x-paystack-signature") ?? "";
    if (!(await hasValidSignature(rawBody, signature, secretKey))) {
      return jsonResponse({ error: "Invalid Paystack signature" }, 401);
    }

    const event: unknown = JSON.parse(rawBody);
    if (
      !isRecord(event) ||
      event.event !== "charge.success" ||
      !isRecord(event.data)
    ) {
      return jsonResponse({ received: true });
    }

    const reference = event.data.reference;
    if (typeof reference !== "string" || !reference) {
      return jsonResponse({ error: "Missing transaction reference" }, 400);
    }

    const verifyResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${secretKey}` } },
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
      transaction.status !== "success" ||
      transaction.reference !== reference ||
      transaction.currency !== "NGN" ||
      typeof transaction.amount !== "number" ||
      typeof transaction.id !== "number"
    ) {
      throw new Error("Verified Paystack transaction details are invalid");
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select(
        "id, total_ngn, email, full_name, payment_method, confirmation_email_sent_at",
      )
      .eq("payment_reference", reference)
      .maybeSingle();

    if (orderError) throw orderError;
    if (!order || order.payment_method !== "paystack") {
      return jsonResponse({ error: "Paystack order not found" }, 404);
    }
    if (transaction.amount !== order.total_ngn * 100) {
      throw new Error("Paystack amount does not match the stored order");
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
      .single();

    if (confirmedOrderError) throw confirmedOrderError;
    if (confirmedOrder.confirmation_email_sent_at) {
      return jsonResponse({ received: true, paid: true });
    }

    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
    if (!resendApiKey || !fromEmail) {
      throw new Error(
        "Missing RESEND_API_KEY or RESEND_FROM_EMAIL for ticket confirmation",
      );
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
          isRecord(tier) && typeof tier.name === "string"
            ? tier.name
            : "Ticket";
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
    return jsonResponse({ received: true, paid: true });
  } catch (error) {
    console.error("Paystack webhook processing failed", error);
    return jsonResponse({ error: "Webhook processing failed" }, 500);
  }
});
