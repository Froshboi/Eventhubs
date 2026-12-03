import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type SupabaseClient = ReturnType<typeof createClient>;
type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null;
}

function relationRecord(value: unknown): JsonRecord | null {
  const record = Array.isArray(value) ? value[0] : value;
  return isRecord(record) ? record : null;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getTicketDetails(value: unknown) {
  const tickets = Array.isArray(value) ? value : [];
  return tickets
    .map((ticket: unknown) => {
      if (!isRecord(ticket) || typeof ticket.serial !== "string") return null;
      const tier = relationRecord(ticket.tier);
      const tierName =
        tier && typeof tier.name === "string" ? tier.name : "Ticket";
      return {
        serial: ticket.serial,
        tierName,
        html: `<li>${escapeHtml(tierName)}: <strong>${escapeHtml(ticket.serial)}</strong></li>`,
      };
    })
    .filter(
      (ticket): ticket is { serial: string; tierName: string; html: string } =>
        ticket !== null,
    )
    .sort((left, right) => left.serial.localeCompare(right.serial));
}

async function loadOrder(supabase: SupabaseClient, orderId: string) {
  const { data, error } = await supabase
    .from("orders")
    .select(
      `
      id,
      email,
      full_name,
      phone,
      total_ngn,
      payment_method,
      payment_reference,
      created_at,
      paid_at,
      confirmation_email_sent_at,
      organizer_notification_sent_at,
      event:events(id, title, organizer_id),
      tickets(serial, tier:ticket_tiers(name))
    `,
    )
    .eq("id", orderId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("Paid ticket order not found");
  return data;
}

function orderIdempotencyKey(prefix: string, order: JsonRecord) {
  const reference = order.payment_reference;
  const suffix =
    order.payment_method === "paystack" && typeof reference === "string"
      ? reference
      : order.id;
  return `${prefix}-${suffix}`;
}

export async function sendTicketConfirmation(
  supabase: SupabaseClient,
  orderId: string,
  resendApiKey: string,
  fromEmail: string,
) {
  const order = await loadOrder(supabase, orderId);
  if (order.confirmation_email_sent_at) return false;
  if (typeof order.email !== "string" || typeof order.full_name !== "string") {
    throw new Error("Paid ticket order is missing buyer details");
  }

  const event = relationRecord(order.event);
  const eventName =
    event && typeof event.title === "string" ? event.title : "your event";
  const ticketDetails = getTicketDetails(order.tickets);
  if (ticketDetails.length === 0) {
    throw new Error("Paid ticket order has no tickets to email");
  }

  const emailResponse = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": orderIdempotencyKey("paystack-ticket", order),
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [order.email],
      subject: `Your ticket for ${eventName.replace(/[\r\n]/g, " ")}`,
      html: `<p>Hi ${escapeHtml(order.full_name)},</p><p>Your payment is confirmed for <strong>${escapeHtml(eventName)}</strong>. Your ticket${ticketDetails.length === 1 ? " is" : "s are"} included in this email.</p><ul>${ticketDetails.map((ticket) => ticket.html).join("")}</ul><p>View your tickets anytime on EventsHub: <a href="https://eventhubs.name.ng/my-tickets">My Tickets</a>.</p>`,
    }),
  });
  if (!emailResponse.ok) {
    throw new Error(
      `Ticket confirmation email failed (${emailResponse.status})`,
    );
  }

  const { error } = await supabase
    .from("orders")
    .update({ confirmation_email_sent_at: new Date().toISOString() })
    .eq("id", orderId)
    .is("confirmation_email_sent_at", null);
  if (error) throw error;
  return true;
}

export async function sendOrganizerSaleNotification(
  supabase: SupabaseClient,
  orderId: string,
  resendApiKey: string,
  fromEmail: string,
) {
  const order = await loadOrder(supabase, orderId);
  if (order.organizer_notification_sent_at) return false;
  if (
    typeof order.email !== "string" ||
    typeof order.full_name !== "string" ||
    typeof order.phone !== "string" ||
    typeof order.total_ngn !== "number"
  ) {
    throw new Error("Paid ticket order is missing buyer or payment details");
  }

  const event = relationRecord(order.event);
  if (
    !event ||
    typeof event.id !== "string" ||
    typeof event.title !== "string"
  ) {
    throw new Error("Paid ticket order is missing event details");
  }
  if (typeof event.organizer_id !== "string") {
    throw new Error("Paid ticket order is missing its organizer");
  }

  const { data: profile, error: profileError } = await supabase
    .from("organizer_profiles")
    .select("contact_email")
    .eq("user_id", event.organizer_id)
    .maybeSingle();
  if (profileError) throw profileError;

  let organizerEmail = profile?.contact_email;
  if (typeof organizerEmail !== "string") {
    const { data: organizerAccount, error: organizerError } =
      await supabase.auth.admin.getUserById(event.organizer_id);
    if (organizerError) throw organizerError;
    organizerEmail = organizerAccount.user?.email;
  }
  if (typeof organizerEmail !== "string") {
    throw new Error("Event organizer has no contact email configured");
  }

  const ticketDetails = getTicketDetails(order.tickets);
  if (ticketDetails.length === 0) {
    throw new Error("Paid ticket order has no tickets to notify about");
  }
  const purchaseDateValue =
    typeof order.paid_at === "string" ? order.paid_at : order.created_at;
  const purchaseDate =
    typeof purchaseDateValue === "string" &&
    !Number.isNaN(new Date(purchaseDateValue).getTime())
      ? new Date(purchaseDateValue).toLocaleString("en-NG", {
          timeZone: "Africa/Lagos",
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "Not available";

  const emailResponse = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": orderIdempotencyKey("paystack-organizer-sale", order),
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [organizerEmail],
      subject: `New ticket sale: ${event.title.replace(/[\r\n]/g, " ")}`,
      html: `<p>A ticket purchase has been confirmed for <strong>${escapeHtml(event.title)}</strong>.</p><h3>Buyer details</h3><p>Name: ${escapeHtml(order.full_name)}<br>Email: <a href="mailto:${escapeHtml(order.email)}">${escapeHtml(order.email)}</a><br>Phone: ${escapeHtml(order.phone)}</p><h3>Tickets</h3><ul>${ticketDetails.map((ticket) => ticket.html).join("")}</ul><p>Quantity: ${ticketDetails.length}<br>Total paid: NGN ${order.total_ngn.toLocaleString("en-NG")}<br>Purchased: ${escapeHtml(purchaseDate)}<br>Payment reference: ${escapeHtml(typeof order.payment_reference === "string" ? order.payment_reference : order.id)}</p><p>At the door, scan each ticket QR from the organizer check-in page to see the buyer name, ticket type, and unique ticket ID.</p>`,
    }),
  });
  if (!emailResponse.ok) {
    throw new Error(
      `Organizer ticket sale email failed (${emailResponse.status})`,
    );
  }

  const { error } = await supabase
    .from("orders")
    .update({ organizer_notification_sent_at: new Date().toISOString() })
    .eq("id", orderId)
    .is("organizer_notification_sent_at", null);
  if (error) throw error;
  return true;
}

export async function sendSuccessfulPaymentEmails(
  supabase: SupabaseClient,
  orderId: string,
  resendApiKey: string,
  fromEmail: string,
): Promise<{ buyerEmailSent: boolean; organizerEmailSent: boolean }> {
  const [buyerResult, organizerResult] = await Promise.allSettled([
    sendTicketConfirmation(supabase, orderId, resendApiKey, fromEmail),
    sendOrganizerSaleNotification(supabase, orderId, resendApiKey, fromEmail),
  ]);
  const failures: string[] = [];

  if (buyerResult.status === "rejected") {
    console.error("Buyer ticket confirmation failed", buyerResult.reason);
    failures.push("buyer ticket confirmation");
  }
  if (organizerResult.status === "rejected") {
    console.error("Organizer sale notification failed", organizerResult.reason);
    failures.push("organizer sale notification");
  }
  if (failures.length > 0) {
    console.error(`Could not send ${failures.join(" and ")}`);
  }
  return {
    buyerEmailSent: buyerResult.status === "fulfilled",
    organizerEmailSent: organizerResult.status === "fulfilled",
  };
}
