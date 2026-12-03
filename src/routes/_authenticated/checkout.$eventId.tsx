import {
  createFileRoute,
  useNavigate,
  useSearch,
  Link,
} from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { getEventForCheckout } from "@/lib/events.functions";
import {
  initializePaystackOrder,
  verifyPaystackPayment,
} from "@/lib/orders.functions";
import { ngn } from "@/lib/format";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const searchSchema = z.object({
  items: z.string().optional().default(""),
});

const qo = (eventId: string) =>
  queryOptions({
    queryKey: ["checkout-event", eventId],
    queryFn: () => getEventForCheckout({ data: { eventId } }),
  });

export const Route = createFileRoute("/_authenticated/checkout/$eventId")({
  validateSearch: searchSchema,
  component: Checkout,
});

function Checkout() {
  const { eventId } = Route.useParams();
  const { items } = useSearch({ from: "/_authenticated/checkout/$eventId" });
  const { data } = useSuspenseQuery(qo(eventId));
  const navigate = useNavigate();
  const create = useServerFn(initializePaystackOrder);
  const verify = useServerFn(verifyPaystackPayment);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);

  const parsedItems = (items || "")
    .split(",")
    .filter((item) => item.length > 0)
    .map((item) => {
      const [tierId, quantity] = item.split(":");
      return { tierId, quantity: Number(quantity) || 1 };
    });

  const total = parsedItems.reduce((sum, item) => {
    const tier = data.tiers.find((candidate) => candidate.id === item.tierId);
    return sum + (tier ? tier.price_ngn * item.quantity : 0);
  }, 0);

  async function notifyPaymentStatus(orderId: string, reference: string) {
    const { data: result, error } = await supabase.functions.invoke<{
      outcome: "success" | "pending" | "failed" | "abandoned";
      emailSent: boolean;
    }>("paystack-payment-status", {
      body: { orderId, reference },
    });
    if (error) throw error;
    if (!result) throw new Error("No payment status response received");
    return result;
  }

  async function pay(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);

    try {
      const result = await create({
        data: {
          eventId,
          fullName,
          email,
          phone,
          items: parsedItems,
        },
      });

      if (!window.PaystackPop) {
        throw new Error(
          "Paystack checkout could not be loaded. Please try again.",
        );
      }

      new window.PaystackPop().resumeTransaction(result.accessCode, {
        onSuccess: async (transaction) => {
          const reference = transaction?.reference ?? result.reference;
          let paymentConfirmed = false;

          try {
            const verification = await verify({
              data: {
                orderId: result.orderId,
                reference,
              },
            });
            paymentConfirmed = verification.paid;
          } catch (error) {
            console.error(
              "Could not verify Paystack payment in the app",
              error,
            );
          }

          try {
            const status = await notifyPaymentStatus(result.orderId, reference);
            if (status.outcome === "success" && status.emailSent) {
              toast.success(
                "Payment confirmed. Your ticket is in your email; you can also view it in My Tickets.",
              );
            } else if (status.outcome === "success") {
              toast.error(
                "Payment confirmed, but the ticket email wasn't confirmed. Check My Tickets; contact support if the ticket is missing.",
              );
            } else if (status.outcome === "pending") {
              toast.info(
                "Paystack is still processing your payment. Your ticket will be emailed after confirmation.",
              );
            } else {
              toast.error(
                "Paystack did not confirm this payment. No ticket was issued.",
              );
            }
          } catch (error) {
            console.error("Could not send successful ticket email", error);
            toast.error(
              paymentConfirmed
                ? "Payment confirmed, but we couldn't send the ticket email. You can still view your ticket in My Tickets."
                : "We couldn't confirm ticket delivery yet. Check My Tickets before trying payment again.",
            );
          }

          navigate({
            to: "/confirmation/$orderId",
            params: { orderId: result.orderId },
          });
        },
        onCancel: async () => {
          setLoading(false);
          try {
            const status = await notifyPaymentStatus(
              result.orderId,
              result.reference,
            );
            if (status.outcome === "success") {
              toast.info(
                status.emailSent
                  ? "Paystack confirms payment. Your ticket is in your email and My Tickets."
                  : "Paystack confirms payment, but the ticket email wasn't confirmed. Check My Tickets.",
              );
            } else if (status.emailSent) {
              toast.info(
                "Paystack confirmed the payment was not completed. We emailed you the details.",
              );
            } else if (status.outcome === "pending") {
              toast.info(
                "Paystack is still processing this payment. No failure email was sent; if you were charged, don't retry yet.",
              );
            } else {
              toast.info("Payment window closed. You can try checkout again.");
            }
          } catch (error) {
            console.error("Could not verify cancelled Paystack payment", error);
            toast.error(
              "Payment window closed, but we couldn't verify its status. If you were charged, please check your email before retrying.",
            );
          }
        },
        onError: async (error) => {
          setLoading(false);
          try {
            const status = await notifyPaymentStatus(
              result.orderId,
              result.reference,
            );
            if (status.outcome === "success") {
              toast.info(
                status.emailSent
                  ? "Paystack confirms payment. Your ticket is in your email and My Tickets."
                  : "Paystack confirms payment, but the ticket email wasn't confirmed. Check My Tickets.",
              );
            } else if (status.emailSent) {
              toast.info(
                "We emailed you the confirmed payment failure details.",
              );
            } else if (status.outcome === "pending") {
              toast.info(
                "Paystack is still processing this payment. No failure email was sent; if you were charged, don't retry yet.",
              );
            } else {
              toast.error(
                error instanceof Error && error.message
                  ? `Paystack payment failed: ${error.message}`
                  : "Paystack payment could not be completed. You can try again.",
              );
            }
          } catch (notificationError) {
            console.error(
              "Could not verify failed Paystack payment",
              notificationError,
            );
            toast.error(
              "We couldn't verify the payment outcome or send a status email. Please check your payment and email before retrying.",
            );
          }
        },
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Payment failed");
      setLoading(false);
    }
  }

  if (parsedItems.length === 0) {
    return (
      <div className="max-w-md mx-auto px-[5vw] py-16 text-center">
        <p className="text-muted-eh mb-4">No tickets selected.</p>
        <Link
          to="/events/$slug"
          params={{ slug: data.event.slug }}
          className="btn-amber"
        >
          Back to event
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-[5vw] py-12">
      <Link
        to="/events/$slug"
        params={{ slug: data.event.slug }}
        className="btn-ghost-eh mb-6"
      >
        ← Back
      </Link>

      <h1 className="text-4xl mb-6">Checkout</h1>

      <div className="card-eh p-5 mb-6">
        <div className="text-muted-eh text-xs mb-2">{data.event.title}</div>
        {parsedItems.map((item) => {
          const tier = data.tiers.find(
            (candidate) => candidate.id === item.tierId,
          );
          if (!tier) return null;
          return (
            <div
              key={item.tierId}
              className="flex justify-between py-1 text-sm"
            >
              <span>
                {tier.name} × {item.quantity}
              </span>
              <span className="mono">
                {ngn(tier.price_ngn * item.quantity)}
              </span>
            </div>
          );
        })}
        <div className="flex justify-between border-t border-line mt-3 pt-3 font-semibold">
          <span>Total</span>
          <span className="mono text-amber">{ngn(total)}</span>
        </div>
      </div>

      <form onSubmit={pay} className="space-y-4">
        <input
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          placeholder="Full Name"
          required
          className="eh-input"
        />
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Email"
          required
          className="eh-input"
        />
        <input
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="Phone"
          required
          className="eh-input"
        />
        <button
          disabled={loading}
          className="btn-amber w-full justify-center py-4"
        >
          {loading ? "Opening Paystack..." : `Pay with Paystack ${ngn(total)}`}
        </button>
      </form>
    </div>
  );
}
