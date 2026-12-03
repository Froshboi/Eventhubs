import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import QRCode from "https://esm.sh/qrcode@1.5.4";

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

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

type TicketDetail = {
  serial: string;
  tierName: string;
  holderName: string;
  html: string;
};

function getTicketDetails(value: unknown, buyerName: string): TicketDetail[] {
  const tickets = Array.isArray(value) ? value : [];
  return tickets
    .map((ticket: unknown) => {
      if (!isRecord(ticket) || typeof ticket.serial !== "string") return null;
      const tier = relationRecord(ticket.tier);
      const tierName =
        tier && typeof tier.name === "string" ? tier.name : "Ticket";
      const holderName =
        typeof ticket.holder_name === "string" && ticket.holder_name.trim()
          ? ticket.holder_name
          : buyerName;
      return {
        serial: ticket.serial,
        tierName,
        holderName,
        html: `<li>${escapeHtml(tierName)}: <strong>${escapeHtml(ticket.serial)}</strong></li>`,
      };
    })
    .filter((ticket): ticket is TicketDetail => ticket !== null)
    .sort((left, right) => left.serial.localeCompare(right.serial));
}

function formatEventDate(value: unknown) {
  if (typeof value !== "string" || Number.isNaN(new Date(value).getTime())) {
    return "Date to be announced";
  }
  return new Date(value).toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    dateStyle: "full",
    timeStyle: "short",
  });
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, offset + chunkSize),
    );
  }
  return btoa(binary);
}

function wrapText(value: string, maxLength: number) {
  const lines: string[] = [];
  let line = "";

  for (const word of value.trim().split(/\s+/)) {
    if (word.length > maxLength) {
      if (line) lines.push(line);
      line = "";
      for (let offset = 0; offset < word.length; offset += maxLength) {
        lines.push(word.slice(offset, offset + maxLength));
      }
      continue;
    }

    const nextLine = line ? `${line} ${word}` : word;
    if (nextLine.length > maxLength) {
      lines.push(line);
      line = word;
    } else {
      line = nextLine;
    }
  }

  if (line) lines.push(line);
  return lines.length > 0 ? lines : ["EventsHub event"];
}

function createTicketSvg(event: JsonRecord, ticket: TicketDetail): string {
  const eventTitle =
    typeof event.title === "string" ? event.title : "EventsHub event";
  const titleLines = wrapText(eventTitle, 36);
  const category =
    typeof event.category === "string" ? event.category : "Event";
  const venueParts = [event.venue, event.city].filter(
    (part): part is string =>
      typeof part === "string" && part.trim().length > 0,
  );
  const venue = venueParts.join(", ") || "Venue to be announced";
  const qr = QRCode.create(
    `https://eventhubs.name.ng/scan/${encodeURIComponent(ticket.serial)}`,
    { errorCorrectionLevel: "M" },
  );
  const quietZone = 4;
  const qrSize = qr.modules.size;
  const qrPath: string[] = [];

  for (let row = 0; row < qrSize; row += 1) {
    for (let column = 0; column < qrSize; column += 1) {
      if (qr.modules.data[row * qrSize + column]) {
        qrPath.push(`M${column + quietZone} ${row + quietZone}h1v1h-1z`);
      }
    }
  }

  const dateY = 183 + (titleLines.length - 1) * 39;
  const venueY = dateY + 33;
  const dividerY = venueY + 23;
  const ticketTop = dividerY + 25;
  const ticketHeight = dividerY + 231;
  const titleSvg = titleLines
    .map(
      (line, index) =>
        `<text x="38" y="${145 + index * 39}" fill="#25232d" font-family="Arial,sans-serif" font-size="32" font-weight="700">${escapeXml(line)}</text>`,
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="780" height="${ticketHeight}" viewBox="0 0 780 ${ticketHeight}"><rect width="780" height="${ticketHeight}" rx="26" fill="#f3eedc"/><path d="M26 0h728a26 26 0 0 1 26 26v14H0V26A26 26 0 0 1 26 0Z" fill="#e7b733"/><text x="38" y="29" fill="#25232d" font-family="Arial,sans-serif" font-size="16" font-weight="700" letter-spacing="2">EVENTSHUB · OFFICIAL TICKET</text><text x="38" y="91" fill="#76602c" font-family="Arial,sans-serif" font-size="16" font-weight="700" letter-spacing="1">${escapeXml(`${category} · ${ticket.tierName}`)}</text>${titleSvg}<text x="38" y="${dateY}" fill="#5a5748" font-family="Arial,sans-serif" font-size="18">${escapeXml(formatEventDate(event.starts_at))}</text><text x="38" y="${venueY}" fill="#5a5748" font-family="Arial,sans-serif" font-size="18">${escapeXml(venue)}</text><path d="M0 ${dividerY}H780" stroke="#cfc7a8" stroke-width="2" stroke-dasharray="8 8"/><circle cx="0" cy="${dividerY}" r="13" fill="#25232d"/><circle cx="780" cy="${dividerY}" r="13" fill="#25232d"/><rect x="38" y="${ticketTop}" width="190" height="190" rx="16" fill="#fff"/><path d="${qrPath.join("")}" transform="translate(59 ${ticketTop + 21}) scale(4)" fill="#17161b"/><text x="263" y="${ticketTop + 36}" fill="#76602c" font-family="Arial,sans-serif" font-size="14" font-weight="700" letter-spacing="2">ADMIT ONE</text><text x="263" y="${ticketTop + 81}" fill="#25232d" font-family="Arial,sans-serif" font-size="26" font-weight="700">${escapeXml(ticket.holderName.slice(0, 34))}</text><text x="263" y="${ticketTop + 121}" fill="#5a5748" font-family="Arial,sans-serif" font-size="15" font-weight="700" letter-spacing="1">TICKET ID</text><text x="263" y="${ticketTop + 150}" fill="#25232d" font-family="Arial,sans-serif" font-size="18">${escapeXml(ticket.serial)}</text><text x="263" y="${ticketTop + 181}" fill="#5a5748" font-family="Arial,sans-serif" font-size="14">Present this QR code at the event entrance</text></svg>`;
}

function createTicketAttachments(event: JsonRecord, tickets: TicketDetail[]) {
  const encoder = new TextEncoder();
  return tickets.map((ticket) => ({
    filename: `eventhubs-ticket-${ticket.serial.replace(/[^\w.-]/g, "-")}.svg`,
    content: toBase64(encoder.encode(createTicketSvg(event, ticket))),
  }));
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
      event:events(id, title, category, venue, city, starts_at, organizer_id),
      tickets(serial, holder_name, tier:ticket_tiers(name))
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
  const ticketDetails = getTicketDetails(order.tickets, order.full_name);
  if (ticketDetails.length === 0) {
    throw new Error("Paid ticket order has no tickets to email");
  }
  const ticketAttachments = createTicketAttachments(
    relationRecord(order.event) ?? {},
    ticketDetails,
  );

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
      html: `<p>Hi ${escapeHtml(order.full_name)},</p><p>Your payment is confirmed for <strong>${escapeHtml(eventName)}</strong>. Your full ticket image${ticketDetails.length === 1 ? " is" : "s are"} attached, including the QR code and event details. Save the image${ticketDetails.length === 1 ? "" : "s"} to your phone and present the QR code at the entrance.</p><ul>${ticketDetails.map((ticket) => ticket.html).join("")}</ul><p>View your tickets anytime on EventsHub: <a href="https://eventhubs.name.ng/my-tickets">My Tickets</a>.</p>`,
      attachments: ticketAttachments,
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

  const ticketDetails = getTicketDetails(order.tickets, order.full_name);
  if (ticketDetails.length === 0) {
    throw new Error("Paid ticket order has no tickets to notify about");
  }
  const ticketAttachments = createTicketAttachments(event, ticketDetails);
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
      html: `<p>A ticket purchase has been confirmed for <strong>${escapeHtml(event.title)}</strong>.</p><h3>Buyer details</h3><p>Name: ${escapeHtml(order.full_name)}<br>Email: <a href="mailto:${escapeHtml(order.email)}">${escapeHtml(order.email)}</a><br>Phone: ${escapeHtml(order.phone)}</p><h3>Tickets</h3><ul>${ticketDetails.map((ticket) => ticket.html).join("")}</ul><p>Quantity: ${ticketDetails.length}<br>Total paid: NGN ${order.total_ngn.toLocaleString("en-NG")}<br>Purchased: ${escapeHtml(purchaseDate)}<br>Payment reference: ${escapeHtml(typeof order.payment_reference === "string" ? order.payment_reference : order.id)}</p><p>Printable ticket images with QR codes are attached for reference. At the door, scan each ticket QR from the organizer check-in page to see the buyer name, ticket type, and unique ticket ID.</p>`,
      attachments: ticketAttachments,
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
