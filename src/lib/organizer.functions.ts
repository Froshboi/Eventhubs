import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function ensureOrganizerRole(userId: string) {
  const { supabaseAdmin } =
    await import("@/integrations/supabase/client.server");
  await supabaseAdmin
    .from("user_roles")
    .upsert(
      { user_id: userId, role: "organizer" },
      { onConflict: "user_id,role" },
    );
}

export const becomeOrganizer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureOrganizerRole(context.userId);
    return { ok: true };
  });

const OrganizerPayoutSchema = z.object({
  business_name: z.string().min(2),
  contact_email: z.string().email(),
  contact_phone: z.string().min(5).optional().or(z.literal("")),
  settlement_provider: z
    .enum(["paystack", "flutterwave", "manual"])
    .default("paystack"),
  settlement_bank_name: z.string().min(2),
  settlement_account_name: z.string().min(2),
  settlement_account_number: z
    .string()
    .regex(/^\d{10}$/, "Enter a 10 digit Nigerian account number"),
  provider_recipient_code: z.string().optional().or(z.literal("")),
});

export const getOrganizerPayoutProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("organizer_profiles")
      .select("*")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  });

export const upsertOrganizerPayoutProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => OrganizerPayoutSchema.parse(data))
  .handler(async ({ data, context }) => {
    await ensureOrganizerRole(context.userId);
    const { error } = await context.supabase.from("organizer_profiles").upsert(
      {
        user_id: context.userId,
        business_name: data.business_name,
        contact_email: data.contact_email,
        contact_phone: data.contact_phone || null,
        settlement_provider: data.settlement_provider,
        settlement_bank_name: data.settlement_bank_name,
        settlement_account_name: data.settlement_account_name,
        settlement_account_number: data.settlement_account_number,
        provider_recipient_code: data.provider_recipient_code || null,
        payout_status: data.provider_recipient_code ? "ready" : "pending",
      },
      { onConflict: "user_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

async function hasOrganizerPayoutProfile(userId: string) {
  const { supabaseAdmin } =
    await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("organizer_profiles")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}

const EventUpsertSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().min(3),
  category: z.string().min(2),
  description: z.string().default(""),
  cover_url: z.string().url().or(z.literal("")).default(""),
  venue: z.string().min(2),
  city: z.string().min(2),
  starts_at: z.string(),
  ends_at: z.string().optional().nullable(),
  status: z.enum(["draft", "published", "ended"]).default("draft"),
});

function slugify(title: string) {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) +
    "-" +
    Math.random().toString(36).slice(2, 6)
  );
}

export const upsertEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => EventUpsertSchema.parse(d))
  .handler(async ({ data, context }) => {
    await ensureOrganizerRole(context.userId);
    const publishUntil = new Date(data.ends_at ?? data.starts_at);
    if (Number.isNaN(publishUntil.getTime())) {
      throw new Error("Enter a valid event date.");
    }
    if (data.status === "published" && publishUntil.getTime() < Date.now()) {
      throw new Error("Past events cannot be published.");
    }
    if (
      data.status === "published" &&
      !(await hasOrganizerPayoutProfile(context.userId))
    ) {
      throw new Error("Add your payout account before publishing an event.");
    }
    const payload = {
      ...data,
      organizer_id: context.userId,
      cover_url: data.cover_url || null,
      ends_at: data.ends_at || null,
    };
    if (data.id) {
      const { data: row, error } = await context.supabase
        .from("events")
        .update(payload)
        .eq("id", data.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return row;
    }
    const { data: row, error } = await context.supabase
      .from("events")
      .insert({ ...payload, slug: slugify(data.title) })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

const TierSchema = z.object({
  id: z.string().uuid().optional(),
  event_id: z.string().uuid(),
  name: z.string().min(1),
  perk: z.string().optional().nullable(),
  price_ngn: z.number().int().min(0),
  quantity_total: z.number().int().min(1),
  sort_order: z.number().int().default(0),
});

export const upsertTier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => TierSchema.parse(d))
  .handler(async ({ data, context }) => {
    if (data.id) {
      const { error } = await context.supabase
        .from("ticket_tiers")
        .update({
          name: data.name,
          perk: data.perk ?? null,
          price_ngn: data.price_ngn,
          quantity_total: data.quantity_total,
          sort_order: data.sort_order,
        })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { error } = await context.supabase.from("ticket_tiers").insert({
      event_id: data.event_id,
      name: data.name,
      perk: data.perk ?? null,
      price_ngn: data.price_ngn,
      quantity_total: data.quantity_total,
      sort_order: data.sort_order,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteTier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) =>
    z.object({ id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("ticket_tiers")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteOrganizerEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } =
      await import("@/integrations/supabase/client.server");
    const { data: deleted, error } = await supabaseAdmin.rpc(
      "delete_organizer_event",
      {
        p_event_id: data.id,
        p_organizer_id: context.userId,
      },
    );
    if (error) throw new Error(error.message);
    if (typeof deleted !== "boolean") {
      throw new Error("Could not confirm whether the event was deleted");
    }
    return { deleted };
  });

export const myOrganizerEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("events")
      .select("*, ticket_tiers(quantity_sold, quantity_total, price_ngn)")
      .eq("organizer_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getMyEvent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) =>
    z.object({ id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: event, error } = await context.supabase
      .from("events")
      .select("*")
      .eq("id", data.id)
      .eq("organizer_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!event) throw new Error("Not found");
    const { data: tiers } = await context.supabase
      .from("ticket_tiers")
      .select("*")
      .eq("event_id", data.id)
      .order("sort_order", { ascending: true });
    return { event, tiers: tiers ?? [] };
  });

export const organizerStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: events } = await context.supabase
      .from("events")
      .select("id, title, starts_at")
      .eq("organizer_id", context.userId);
    const eventIds = (events ?? []).map((e) => e.id);
    if (eventIds.length === 0)
      return {
        totalRevenue: 0,
        ticketsSold: 0,
        upcoming: 0,
        perEvent: [],
        tierMix: [],
      };
    const { data: orders } = await context.supabase
      .from("orders")
      .select("event_id, total_ngn")
      .in("event_id", eventIds);
    const { data: tickets } = await context.supabase
      .from("tickets")
      .select("id, tier:ticket_tiers(name)")
      .in("event_id", eventIds);

    const revByEvent = new Map<string, number>();
    (orders ?? []).forEach((o) =>
      revByEvent.set(
        o.event_id,
        (revByEvent.get(o.event_id) ?? 0) + o.total_ngn,
      ),
    );
    const totalRevenue = (orders ?? []).reduce((s, o) => s + o.total_ngn, 0);
    const ticketsSold = tickets?.length ?? 0;
    const upcoming = (events ?? []).filter(
      (e) => new Date(e.starts_at) > new Date(),
    ).length;

    const perEvent = (events ?? []).map((e) => ({
      name: e.title,
      revenue: revByEvent.get(e.id) ?? 0,
    }));

    const mix = new Map<string, number>();
    (tickets ?? []).forEach((t) => {
      const name = (t.tier as { name?: string } | null)?.name ?? "Ticket";
      mix.set(name, (mix.get(name) ?? 0) + 1);
    });
    const tierMix = [...mix.entries()].map(([name, count]) => ({
      name,
      count,
    }));

    return { totalRevenue, ticketsSold, upcoming, perEvent, tierMix };
  });

export const resolveTicketScan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data) =>
    z.object({ serial: z.string().trim().min(3).max(64) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: ticket, error } = await context.supabase
      .from("tickets")
      .select("event_id, event:events!inner(organizer_id)")
      .eq("serial", data.serial.toUpperCase())
      .eq("event.organizer_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!ticket) return { ok: false as const };
    return { ok: true as const, eventId: ticket.event_id };
  });

export const checkInTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({ serial: z.string().min(3), eventId: z.string().uuid() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: event, error: eErr } = await context.supabase
      .from("events")
      .select("id")
      .eq("id", data.eventId)
      .eq("organizer_id", context.userId)
      .maybeSingle();
    if (eErr) throw new Error(eErr.message);
    if (!event) return { ok: false, reason: "not-your-event" as const };

    const { data: ticket, error: ticketError } = await context.supabase
      .from("tickets")
      .select(
        `
        id,
        serial,
        holder_name,
        checked_in_at,
        event_id,
        tier:ticket_tiers(name),
        order:orders!inner(full_name)
      `,
      )
      .eq("serial", data.serial.trim().toUpperCase())
      .maybeSingle();
    if (ticketError) throw new Error(ticketError.message);
    if (!ticket) return { ok: false, reason: "not-found" as const };
    if (ticket.event_id !== data.eventId)
      return { ok: false, reason: "wrong-event" as const };
    const tier = Array.isArray(ticket.tier) ? ticket.tier[0] : ticket.tier;
    const order = Array.isArray(ticket.order) ? ticket.order[0] : ticket.order;
    const holder = ticket.holder_name ?? order?.full_name ?? null;
    const tierName = tier?.name ?? "Ticket";

    if (ticket.checked_in_at) {
      return {
        ok: false as const,
        reason: "already" as const,
        holder,
        tierName,
        serial: ticket.serial,
        at: ticket.checked_in_at,
      };
    }

    const checkedInAt = new Date().toISOString();
    const { data: checkedInTicket, error: uErr } = await context.supabase
      .from("tickets")
      .update({ checked_in_at: checkedInAt, checked_in_by: context.userId })
      .eq("id", ticket.id)
      .is("checked_in_at", null)
      .select("id")
      .maybeSingle();
    if (uErr) throw new Error(uErr.message);
    if (!checkedInTicket) {
      const { data: latestTicket, error: latestError } = await context.supabase
        .from("tickets")
        .select("checked_in_at")
        .eq("id", ticket.id)
        .single();
      if (latestError) throw new Error(latestError.message);
      if (!latestTicket.checked_in_at) {
        throw new Error("Ticket check-in could not be completed");
      }
      return {
        ok: false as const,
        reason: "already" as const,
        holder,
        tierName,
        serial: ticket.serial,
        at: latestTicket.checked_in_at,
      };
    }

    return {
      ok: true as const,
      holder,
      tierName,
      serial: ticket.serial,
    };
  });

export const getOrganizerBalance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } =
      await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("organizer_balances")
      .select("*")
      .eq("organizer_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (
      data ?? {
        organizer_id: context.userId,
        available_balance: 0,
        pending_balance: 0,
        total_paid_out: 0,
      }
    );
  });

export const getMyPayoutRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } =
      await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("organizer_payout_requests")
      .select("*")
      .eq("organizer_id", context.userId)
      .order("requested_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const RequestPayoutSchema = z.object({ amount: z.number().int().min(1000) });

export const requestPayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => RequestPayoutSchema.parse(d))
  .handler(async ({ data, context }) => {
    if (!(await hasOrganizerPayoutProfile(context.userId))) {
      throw new Error("Add your payout account before requesting a payout.");
    }
    const { supabaseAdmin } =
      await import("@/integrations/supabase/client.server");
    const { data: requestId, error } = await supabaseAdmin.rpc(
      "request_organizer_payout",
      {
        p_organizer_id: context.userId,
        p_amount: data.amount,
      },
    );
    if (error) throw new Error(error.message);
    return { ok: true, requestId };
  });
