import {
  createFileRoute,
  useNavigate,
  useSearch,
  Link,
} from "@tanstack/react-router";

import { useServerFn } from "@tanstack/react-start";

import {
  queryOptions,
  useSuspenseQuery,
} from "@tanstack/react-query";

import { useState } from "react";

import { z } from "zod";

import { getEventForCheckout } from "@/lib/events.functions";
import { createOrder } from "@/lib/orders.functions";
import { ngn } from "@/lib/format";
import { toast } from "sonner";

const searchSchema = z.object({
  items: z.string().optional().default(""),
});

const qo = (eventId: string) =>
  queryOptions({
    queryKey: ["checkout-event", eventId],
    queryFn: () =>
      getEventForCheckout({
        data: { eventId },
      }),
  });

export const Route =
  createFileRoute(
    "/_authenticated/checkout/$eventId"
  )({
    validateSearch:
      searchSchema,

    component:
      Checkout,
  });

function Checkout() {
  const { eventId } =
    Route.useParams();

  const { items } =
    useSearch({
      from:
        "/_authenticated/checkout/$eventId",
    });

  const { data } =
    useSuspenseQuery(
      qo(eventId)
    );

  const navigate =
    useNavigate();

  const create =
    useServerFn(
      createOrder
    );

  const parsedItems:
    {
      tierId: string;
      quantity: number;
    }[] = (
    items || ""
  )
    .split(",")
    .filter(
      (s) =>
        s.length > 0
    )
    .map((s) => {
      const [
        tierId,
        q,
      ] = s.split(":");

      return {
        tierId,
        quantity:
          Number(q) ||
          1,
      };
    });

  const [
    fullName,
    setFullName,
  ] =
    useState("");

  const [
    email,
    setEmail,
  ] =
    useState("");

  const [
    phone,
    setPhone,
  ] =
    useState("");

  const [
    method,
    setMethod,
  ] = useState<
    | "card"
    | "transfer"
    | "usdt"
    | "btc"
  >("card");

  const [
    loading,
    setLoading,
  ] =
    useState(false);

  const total =
    parsedItems.reduce(
      (s, it) => {
        const t =
          data.tiers.find(
            (x) =>
              x.id ===
              it.tierId
          );

        return (
          s +
          (t
            ? t.price_ngn *
              it.quantity
            : 0)
        );
      },
      0
    );

  async function pay(
    e: React.FormEvent
  ) {
    e.preventDefault();

    setLoading(true);

    try {
      const res =
        await create({
          data: {
            eventId,
            fullName,
            email,
            phone,
            paymentMethod:
              method,
            items:
              parsedItems,
          },
        });

      if (
        !window.Korapay
      ) {
        throw new Error(
          "Korapay not loaded"
        );
      }

      window.Korapay.initialize(
        {
          key:
            import.meta
              .env
              .VITE_KORAPAY_PUBLIC_KEY,

          reference:
            res.reference,

          amount:
            res.amount,

          currency:
            "NGN",

          customer: {
            name:
              res.fullName,

            email:
              res.email,
          },

          notification_url:
            import.meta
              .env
              .VITE_KORA_WEBHOOK,

          onSuccess:
            function () {
              toast.success(
                "Payment successful"
              );

              navigate(
                {
                  to:
                    "/confirmation/$orderId",

                  params:
                    {
                      orderId:
                        res.orderId,
                    },
                }
              );
            },

          onClose:
            function () {
              setLoading(
                false
              );
            },
        }
      );
    } catch (
      err
    ) {
      toast.error(
        err instanceof
          Error
          ? err.message
          : "Payment failed"
      );

      setLoading(false);
    }
  }

  if (
    parsedItems.length ===
    0
  ) {
    return (
      <div className="max-w-md mx-auto px-[5vw] py-16 text-center">
        <p className="text-muted-eh mb-4">
          No tickets
          selected.
        </p>

        <Link
          to="/events/$slug"
          params={{
            slug:
              data.event
                .slug,
          }}
          className="btn-amber"
        >
          Back to
          event
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-[5vw] py-12">

      <Link
        to="/events/$slug"
        params={{
          slug:
            data.event
              .slug,
        }}
        className="btn-ghost-eh mb-6"
      >
        ← Back
      </Link>

      <h1 className="text-4xl mb-6">
        Checkout
      </h1>

      <div className="card-eh p-5 mb-6">
        <div className="text-muted-eh text-xs mb-2">
          {
            data.event
              .title
          }
        </div>

        {parsedItems.map(
          (it) => {
            const t =
              data.tiers.find(
                (
                  x
                ) =>
                  x.id ===
                  it.tierId
              );

            if (!t)
              return null;

            return (
              <div
                key={
                  it.tierId
                }
                className="flex justify-between py-1 text-sm"
              >
                <span>
                  {
                    t.name
                  }{" "}
                  ×{" "}
                  {
                    it.quantity
                  }
                </span>

                <span className="mono">
                  {ngn(
                    t.price_ngn *
                      it.quantity
                  )}
                </span>
              </div>
            );
          }
        )}

        <div className="flex justify-between border-t border-line mt-3 pt-3 font-semibold">
          <span>
            Total
          </span>

          <span className="mono text-amber">
            {ngn(
              total
            )}
          </span>
        </div>
      </div>

      <form
        onSubmit={
          pay
        }
        className="space-y-4"
      >
        <input
          value={
            fullName
          }
          onChange={(
            e
          ) =>
            setFullName(
              e.target
                .value
            )
          }
          placeholder="Full Name"
          required
          className="eh-input"
        />

        <input
          type="email"
          value={
            email
          }
          onChange={(
            e
          ) =>
            setEmail(
              e.target
                .value
            )
          }
          placeholder="Email"
          required
          className="eh-input"
        />

        <input
          value={
            phone
          }
          onChange={(
            e
          ) =>
            setPhone(
              e.target
                .value
            )
          }
          placeholder="Phone"
          required
          className="eh-input"
        />

        <button
          disabled={
            loading
          }
          className="btn-amber w-full justify-center py-4"
        >
          {loading
            ? "Opening payment..."
            : `Pay ${ngn(
                total
              )}`}
        </button>
      </form>
    </div>
  );
}