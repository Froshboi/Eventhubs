import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/integrations/supabase/admin-middleware";

export const adminListOrganizers = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: organizerRoles, error: rolesErr } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "organizer");
    if (rolesErr) throw new Error(rolesErr.message);

    const organizerIds = [...new Set((organizerRoles ?? []).map((r) => r.user_id))];
    if (organizerIds.length === 0) return [];

    const { data: profiles, error: profErr } = await supabaseAdmin
      .from("organizer_profiles")
      .select("*")
      .in("user_id", organizerIds);
    if (profErr) throw new Error(profErr.message);

    const { data: events, error: evErr } = await supabaseAdmin
      .from("events")
      .select("id, organizer_id")
      .in("organizer_id", organizerIds);
    if (evErr) throw new Error(evErr.message);

    const eventIds = (events ?? []).map((e) => e.id);

    const { data: orders, error: ordErr } = eventIds.length
      ? await supabaseAdmin
          .from("orders")
          .select("event_id, total_ngn, status")
          .in("event_id", eventIds)
      : { data: [] as Array<{ event_id: string; total_ngn: number; status: string }>, error: null };
    if (ordErr) throw new Error(ordErr.message);

    const { data: tickets, error: tixErr } = eventIds.length
      ? await supabaseAdmin.from("tickets").select("id, event_id").in("event_id", eventIds)
      : { data: [] as Array<{ id: string; event_id: string }>, error: null };
    if (tixErr) throw new Error(tixErr.message);

    const eventToOrganizer = new Map((events ?? []).map((e) => [e.id, e.organizer_id]));
    const profileByUser = new Map((profiles ?? []).map((p) => [p.user_id, p]));

    const revenueByOrganizer = new Map<string, number>();
    const paidOrdersByOrganizer = new Map<string, number>();
    (orders ?? []).forEach((o) => {
      if (o.status !== "paid") return;
      const orgId = eventToOrganizer.get(o.event_id);
      if (!orgId) return;
      revenueByOrganizer.set(orgId, (revenueByOrganizer.get(orgId) ?? 0) + o.total_ngn);
      paidOrdersByOrganizer.set(orgId, (paidOrdersByOrganizer.get(orgId) ?? 0) + 1);
    });

    const ticketsByOrganizer = new Map<string, number>();
    (tickets ?? []).forEach((t) => {
      const orgId = eventToOrganizer.get(t.event_id);
      if (!orgId) return;
      ticketsByOrganizer.set(orgId, (ticketsByOrganizer.get(orgId) ?? 0) + 1);
    });

    const eventCountByOrganizer = new Map<string, number>();
    (events ?? []).forEach((e) => {
      eventCountByOrganizer.set(e.organizer_id, (eventCountByOrganizer.get(e.organizer_id) ?? 0) + 1);
    });

    return organizerIds
      .map((id) => {
        const profile = profileByUser.get(id);
        const grossRevenue = revenueByOrganizer.get(id) ?? 0;
        const feeBps = profile?.platform_fee_bps ?? 750;
        const platformFee = Math.round((grossRevenue * feeBps) / 10000);
        return {
          userId: id,
          businessName: profile?.business_name ?? "(no payout profile)",
          contactEmail: profile?.contact_email ?? null,
          payoutStatus: profile?.payout_status ?? "pending",
          settlementProvider: profile?.settlement_provider ?? null,
          eventCount: eventCountByOrganizer.get(id) ?? 0,
          ticketsSold: ticketsByOrganizer.get(id) ?? 0,
          paidOrders: paidOrdersByOrganizer.get(id) ?? 0,
          grossRevenue,
          platformFeeBps: feeBps,
          platformFee,
          netPayable: grossRevenue - platformFee,
        };
      })
      .sort((a, b) => b.grossRevenue - a.grossRevenue);
  });

export const adminGetOrganizerDetail = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .inputValidator((d: { userId: string }) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: profile } = await supabaseAdmin
      .from("organizer_profiles")
      .select("*")
      .eq("user_id", data.userId)
      .maybeSingle();

    const { data: events, error: evErr } = await supabaseAdmin
      .from("events")
      .select("id, title, status, starts_at, created_at")
      .eq("organizer_id", data.userId)
      .order("created_at", { ascending: false });
    if (evErr) throw new Error(evErr.message);

    const eventIds = (events ?? []).map((e) => e.id);

    const { data: orders, error: ordErr } = eventIds.length
      ? await supabaseAdmin
          .from("orders")
          .select("id, event_id, full_name, email, total_ngn, status, payment_status, payment_reference, created_at, paid_at")
          .in("event_id", eventIds)
          .order("created_at", { ascending: false })
      : { data: [], error: null };
    if (ordErr) throw new Error(ordErr.message);

    const eventTitleById = new Map((events ?? []).map((e) => [e.id, e.title]));
    const ordersWithEventTitle = (orders ?? []).map((o) => ({
      ...o,
      eventTitle: eventTitleById.get(o.event_id) ?? "Unknown event",
    }));

    const grossRevenue = (orders ?? [])
      .filter((o) => o.status === "paid")
      .reduce((s, o) => s + o.total_ngn, 0);
    const feeBps = profile?.platform_fee_bps ?? 750;
    const platformFee = Math.round((grossRevenue * feeBps) / 10000);

    return {
      profile,
      events: events ?? [],
      orders: ordersWithEventTitle,
      summary: { grossRevenue, platformFee, netPayable: grossRevenue - platformFee, feeBps },
    };
  });

export const adminListPayoutRequests = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: requests, error } = await supabaseAdmin
      .from("organizer_payout_requests")
      .select("*")
      .order("requested_at", { ascending: false });
    if (error) throw new Error(error.message);

    const organizerIds = [...new Set((requests ?? []).map((r) => r.organizer_id))];
    const { data: profiles } = organizerIds.length
      ? await supabaseAdmin.from("organizer_profiles").select("*").in("user_id", organizerIds)
      : { data: [] };
    const profileByUser = new Map((profiles ?? []).map((p) => [p.user_id, p]));

    return (requests ?? []).map((r) => ({
      ...r,
      businessName: profileByUser.get(r.organizer_id)?.business_name ?? "Unknown",
      bankName: profileByUser.get(r.organizer_id)?.settlement_bank_name ?? null,
      accountName: profileByUser.get(r.organizer_id)?.settlement_account_name ?? null,
      accountNumber: profileByUser.get(r.organizer_id)?.settlement_account_number ?? null,
    }));
  });

const ProcessPayoutSchema = z.object({ requestId: z.string().uuid(), note: z.string().optional() });

export const adminApprovePayout = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => ProcessPayoutSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("approve_organizer_payout", {
      p_request_id: data.requestId,
      p_admin_id: context.userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminRejectPayout = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => ProcessPayoutSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("reject_organizer_payout", {
      p_request_id: data.requestId,
      p_admin_id: context.userId,
      p_note: data.note ?? null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });