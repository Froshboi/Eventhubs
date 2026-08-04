import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

function serverPublic() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

export const listPublishedEvents = createServerFn({ method: "GET" })
  .inputValidator((d: { category?: string } | undefined) =>
    z.object({
      category: z.string().optional(),
    }).parse(d ?? {}),
  )
  .handler(async ({ data }) => {
    const sb = serverPublic();

    let q = sb
      .from("events")
      .select(`
        id,
        slug,
        title,
        category,
        cover_url,
        venue,
        city,
        starts_at,
        featured,
        ticket_tiers(
          price_ngn,
          quantity_total,
          quantity_sold
        )
      `)
      .eq("status", "published")
      .order("starts_at", { ascending: true });

    if (data.category && data.category !== "all") {
      q = q.eq("category", data.category);
    }

    const { data: rows, error } = await q;

    if (error) throw new Error(error.message);

    return (rows ?? []).map((event: any) => {
      const tiers = event.ticket_tiers ?? [];

      const lowestPrice =
        tiers.length > 0
          ? Math.min(...tiers.map((t: any) => t.price_ngn))
          : undefined;

      const ticketsLeft = tiers.reduce(
        (sum: number, tier: any) =>
          sum + (tier.quantity_total - tier.quantity_sold),
        0,
      );

      return {
        id: event.id,
        slug: event.slug,
        title: event.title,
        category: event.category,
        cover_url: event.cover_url,
        venue: event.venue,
        city: event.city,
        starts_at: event.starts_at,

        featured: event.featured,

        lowestPrice,

        ticketsLeft,

        soldOut: ticketsLeft <= 0,

        almostSoldOut:
          ticketsLeft > 0 &&
          ticketsLeft <= 20,
      };
    });
  });
export const getEventBySlug = createServerFn({ method: "GET" })
  .inputValidator((d: { slug: string }) => z.object({ slug: z.string() }).parse(d))
  .handler(async ({ data }) => {
    const sb = serverPublic();
    const { data: event, error } = await sb
      .from("events")
      .select("*")
      .eq("slug", data.slug)
      .in("status", ["published", "ended"])
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!event) return null;
    const { data: tiers } = await sb
      .from("ticket_tiers")
      .select("*")
      .eq("event_id", event.id)
      .order("sort_order", { ascending: true });
    return { event, tiers: tiers ?? [] };
  });

// Authenticated: get an event (any status) that this user is buying from — needs published check
export const getEventForCheckout = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { eventId: string }) => z.object({ eventId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: event, error } = await context.supabase
      .from("events")
      .select("*")
      .eq("id", data.eventId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!event) throw new Error("Event not found");
    const { data: tiers } = await context.supabase
      .from("ticket_tiers")
      .select("*")
      .eq("event_id", event.id)
      .order("sort_order", { ascending: true });
    return { event, tiers: tiers ?? [] };
  });
