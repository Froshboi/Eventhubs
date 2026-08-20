import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const KORAPAY_API_BASE = "https://api.korapay.com/merchant/api/v1";

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

async function verifyKorapaySignature(
  dataObj: unknown,
  signature: string,
  secret: string
): Promise<boolean> {
  const payload = JSON.stringify(dataObj);
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  const computed = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return timingSafeEqual(computed, signature);
}

async function queryKoraTransaction(reference: string, secretKey: string) {
  const res = await fetch(`${KORAPAY_API_BASE}/charges/${encodeURIComponent(reference)}`, {
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
  });
  if (!res.ok) return null;
  return await res.json();
}

serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const rawBody = await req.text();
    const body = JSON.parse(rawBody);
    const signature = req.headers.get("x-korapay-signature") || "";

    console.log("Kora webhook received:", body.event, body.data?.reference);

    const secretKey = Deno.env.get("KORAPAY_SECRET_KEY");
    if (!secretKey) {
      console.error("KORAPAY_SECRET_KEY not configured");
      return new Response(JSON.stringify({ error: "Server misconfigured" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 1. Verify webhook signature (HMAC-SHA256 hex of JSON.stringify(body.data))
    const isValid = await verifyKorapaySignature(body.data, signature, secretKey);
    if (!isValid) {
      console.error("Invalid webhook signature");
      return new Response(JSON.stringify({ error: "Invalid signature" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const reference = body.data?.reference ?? body?.reference;
    const status = body.data?.status ?? body?.status;

    if (!reference) {
      return new Response(JSON.stringify({ error: "Missing reference" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Ignore non-success webhooks at the edge
    if (status && status !== "success" && status !== "successful") {
      return new Response(JSON.stringify({ ignored: true, status }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 2. Server-side verification with Kora
    const koraTx = await queryKoraTransaction(reference, secretKey);
    if (!koraTx) {
      console.error("Failed to query Kora transaction");
      return new Response(JSON.stringify({ error: "Transaction query failed" }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      });
    }

    const txData = koraTx.data;
    if (!txData) {
      console.error("No data in Kora response");
      return new Response(JSON.stringify({ error: "Invalid Kora response" }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (txData.status !== "success" && txData.status !== "successful") {
      return new Response(JSON.stringify({ ignored: true, kora_status: txData.status }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (txData.currency !== "NGN") {
      console.error("Currency mismatch:", txData.currency);
      return new Response(JSON.stringify({ error: "Currency mismatch" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const amountPaid = Math.round(Number(txData.amount_paid ?? txData.amount ?? 0));
    const amountAccepted = Math.round(Number(txData.amount_accepted ?? txData.amount ?? 0));
    const fee = Math.round(Number(txData.fee ?? 0));

    // 3. Supabase client
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, total_ngn, payment_status")
      .eq("payment_reference", reference)
      .maybeSingle();

    if (orderError || !order) {
      console.error("Order not found:", orderError);
      return new Response(JSON.stringify({ error: "Order not found" }), { status: 404 });
    }

    if (order.payment_status === "paid") {
      return new Response(JSON.stringify({ success: true, message: "Already processed" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (amountPaid < order.total_ngn) {
      console.error("Amount mismatch. Expected:", order.total_ngn, "Got:", amountPaid);
      return new Response(JSON.stringify({ error: "Amount mismatch" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 4. Atomic fulfillment
    const { data: result, error: rpcError } = await supabase.rpc("fulfill_order", {
      p_reference: reference,
      p_kora_reference: String(txData.reference ?? reference),
      p_amount_paid: amountPaid,
      p_amount_accepted: amountAccepted,
      p_currency: String(txData.currency),
      p_fee: fee,
      p_metadata: {
        kora_event: body.event,
        kora_payment_method: txData.payment_method,
        kora_response: txData,
      },
    });

    if (rpcError) {
      console.error("fulfill_order RPC error:", rpcError);
      return new Response(
        JSON.stringify({ error: "Fulfillment failed", detail: rpcError.message }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    const resultObj = result as any;
    if (!resultObj?.success) {
      console.error("fulfill_order returned failure:", resultObj);
      return new Response(
        JSON.stringify({ error: resultObj?.error || "Fulfillment failed" }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ success: true, ...resultObj }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Webhook error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
