import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const OrderSchema = z.object({
  eventId: z.string().uuid(),
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(5),

  paymentMethod: z.enum([
    "card",
    "transfer",
    "usdt",
    "btc",
  ]),

  items: z
    .array(
      z.object({
        tierId: z.string().uuid(),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1),
});

export const createOrder =
  createServerFn({
    method: "POST",
  })
    .middleware([
      requireSupabaseAuth,
    ])
    .inputValidator((d) =>
      OrderSchema.parse(d)
    )
    .handler(
      async ({
        data,
        context,
      }) => {
        const {
          supabase,
          userId,
        } = context;

        const tierIds =
          data.items.map(
            (i) => i.tierId
          );

        const {
          data: tiers,
          error: tErr,
        } =
          await supabase
            .from(
              "ticket_tiers"
            )
            .select("*")
            .in(
              "id",
              tierIds
            );

        if (tErr)
          throw new Error(
            tErr.message
          );

        if (
          !tiers ||
          tiers.length !==
            tierIds.length
        ) {
          throw new Error(
            "Invalid ticket selection"
          );
        }

        let total = 0;

        for (const item of data.items) {
          const tier =
            tiers.find(
              (t) =>
                t.id ===
                item.tierId
            );

          if (!tier) {
            throw new Error(
              "Tier not found"
            );
          }

          if (
            tier.event_id !==
            data.eventId
          ) {
            throw new Error(
              "Tier/event mismatch"
            );
          }

          const remaining =
            tier.quantity_total -
            tier.quantity_sold;

          if (
            item.quantity >
            remaining
          ) {
            throw new Error(
              `Only ${remaining} tickets left for ${tier.name}`
            );
          }

          total +=
            tier.price_ngn *
            item.quantity;
        }

        const reference =
          `EH-${Date.now()}`;

        const {
          data: order,
          error: oErr,
        } =
          await supabase
            .from("orders")
            .insert({
              buyer_id:
                userId,

              event_id:
                data.eventId,

              full_name:
                data.fullName,

              email:
                data.email,

              phone:
                data.phone,

              payment_method:
                data.paymentMethod,

              total_ngn:
                total,

              status:
                "pending",

              payment_status:
                "pending",

              payment_reference:
                reference,
            })
            .select()
            .single();

        if (
          oErr ||
          !order
        ) {
          throw new Error(
            oErr?.message ??
              "Order failed"
          );
        }

        // THIS WAS MISSING
        const {
          error:
            itemsErr,
        } =
          await supabase
            .from(
              "order_items"
            )
            .insert(
              data.items.map(
                (
                  item
                ) => ({
                  order_id:
                    order.id,

                  tier_id:
                    item.tierId,

                  quantity:
                    item.quantity,
                })
              )
            );

        if (
          itemsErr
        ) {
          throw new Error(
            itemsErr.message
          );
        }

        return {
          orderId:
            order.id,

          reference,

          amount:
            total,

          email:
            data.email,

          fullName:
            data.fullName,
        };
      }
    );

export const getMyTickets =
  createServerFn({
    method: "GET",
  })
    .middleware([
      requireSupabaseAuth,
    ])
    .handler(
      async ({
        context,
      }) => {
        const {
          data,
          error,
        } =
          await context.supabase
            .from(
              "tickets"
            )
            .select(`
              id,
              serial,
              holder_name,
              checked_in_at,

              tier:ticket_tiers(
                name,
                price_ngn
              ),

              event:events(
                id,
                slug,
                title,
                cover_url,
                venue,
                city,
                starts_at
              ),

              order:orders!inner(
                buyer_id,
                created_at
              )
            `);

        if (error)
          throw new Error(
            error.message
          );

        return (
          data ?? []
        );
      }
    );

export const getOrderWithTickets =
  createServerFn({
    method: "GET",
  })
    .middleware([
      requireSupabaseAuth,
    ])
    .inputValidator(
      (
        d: {
          orderId: string;
        }
      ) =>
        z
          .object({
            orderId:
              z
                .string()
                .uuid(),
          })
          .parse(d)
    )
    .handler(
      async ({
        data,
        context,
      }) => {
        const {
          data: order,
          error,
        } =
          await context.supabase
            .from(
              "orders"
            )
            .select(`
              *,
              event:events(*),
              tickets(
                *,
                tier:ticket_tiers(
                  name,
                  price_ngn
                )
              )
            `)
            .eq(
              "id",
              data.orderId
            )
            .maybeSingle();

        if (error)
          throw new Error(
            error.message
          );

        if (!order)
          throw new Error(
            "Order not found"
          );

        return order;
      }
    );