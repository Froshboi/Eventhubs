import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendTicketConfirmation } from "../_shared/ticket-emails.ts";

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

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return jsonResponse({ received: true });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const token = request.headers
      .get("Authorization")
      ?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return jsonResponse({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
    if (!supabaseUrl || !serviceRoleKey || !resendApiKey || !fromEmail) {
      throw new Error("Missing ticket email backfill configuration");
    }

    const body: unknown = await request.json();
    if (
      !isRecord(body) ||
      body.confirm !== true ||
      (body.cursor !== null &&
        body.cursor !== undefined &&
        (typeof body.cursor !== "string" ||
          !/^[\da-f]{8}-[\da-f]{4}-[1-5][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(
            body.cursor,
          )))
    ) {
      return jsonResponse({ error: "Invalid request" }, 400);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } =
      await supabase.auth.getUser(token);
    if (authError || !authData.user)
      return jsonResponse({ error: "Unauthorized" }, 401);

    const { data: adminRole, error: roleError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", authData.user.id)
      .eq("role", "admin")
      .maybeSingle();
    if (roleError) throw roleError;
    if (!adminRole)
      return jsonResponse({ error: "Admin access required" }, 403);

    const batchSize = 25;
    let query = supabase
      .from("orders")
      .select("id, tickets!inner(id)")
      .eq("status", "paid")
      .is("confirmation_email_sent_at", null)
      .order("id", { ascending: true })
      .limit(batchSize + 1);
    if (typeof body.cursor === "string") {
      query = query.gt("id", body.cursor);
    }

    const { data: orders, error: ordersError } = await query;
    if (ordersError) throw ordersError;

    const batch = (orders ?? []).slice(0, batchSize);
    let sent = 0;
    let failed = 0;
    for (const order of batch) {
      try {
        if (
          await sendTicketConfirmation(
            supabase,
            order.id,
            resendApiKey,
            fromEmail,
          )
        ) {
          sent += 1;
        }
      } catch (error) {
        failed += 1;
        console.error(
          "Ticket email backfill failed for order",
          order.id,
          error,
        );
      }
    }

    return jsonResponse({
      sent,
      failed,
      hasMore: (orders?.length ?? 0) > batchSize,
      nextCursor: batch.at(-1)?.id ?? body.cursor ?? null,
    });
  } catch (error) {
    console.error("Unsent ticket email backfill failed", error);
    return jsonResponse({ error: "Ticket email backfill failed" }, 500);
  }
});
