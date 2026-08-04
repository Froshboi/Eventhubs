import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getOrderWithTickets } from "@/lib/orders.functions";
import { TicketStub } from "@/components/TicketStub";

const qo = (orderId: string) =>
  queryOptions({
    queryKey: ["order", orderId],
    queryFn: () => getOrderWithTickets({ data: { orderId } }),
  });

export const Route = createFileRoute("/_authenticated/confirmation/$orderId")({
  loader: ({ params, context }) => context.queryClient.ensureQueryData(qo(params.orderId)),
  component: Confirmation,
});

function Confirmation() {
  const { orderId } = Route.useParams();
  const { data: order } = useSuspenseQuery(qo(orderId));
  const event = order.event as { title: string; venue: string; city: string; starts_at: string; category: string };
  const tickets = order.tickets as Array<{
    id: string;
    serial: string;
    holder_name: string | null;
    checked_in_at: string | null;
    tier: { name: string; price_ngn: number } | null;
  }>;

  return (
    <div className="max-w-lg mx-auto px-[5vw] py-16 text-center">
      <div className="mono text-amber tracking-[2px] text-xs mb-2">PAYMENT SUCCESSFUL</div>
      <h1 className="text-4xl mb-2">You're in 🎟️</h1>
      <p className="text-muted-eh text-sm">Your ticket{tickets.length > 1 ? "s have" : " has"} been generated below. Screenshot or come back to My Tickets any time.</p>

      <div className="space-y-4 mt-8 text-left">
        {tickets.map((t) => (
          <TicketStub
            key={t.id}
            serial={t.serial}
            holderName={t.holder_name}
            tierName={t.tier?.name ?? "Ticket"}
            eventTitle={event.title}
            eventCategory={event.category}
            venue={event.venue}
            city={event.city}
            startsAt={event.starts_at}
            checkedInAt={t.checked_in_at}
          />
        ))}
      </div>

      <Link to="/my-tickets" className="btn-amber mt-8 inline-flex">View my tickets</Link>
    </div>
  );
}
