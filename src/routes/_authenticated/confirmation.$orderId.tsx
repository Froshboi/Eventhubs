import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getOrderWithTickets } from "@/lib/orders.functions";
import { TicketStub } from "@/components/TicketStub";

const qo = (orderId: string) =>
  queryOptions({
    queryKey: ["order", orderId],
    queryFn: () => getOrderWithTickets({ data: { orderId } }),
    refetchInterval: (query) => {
      const paymentStatus = (
        query.state.data as { payment_status?: string } | undefined
      )?.payment_status;
      return paymentStatus &&
        ["paid", "failed", "cancelled"].includes(paymentStatus)
        ? false
        : 3000;
    },
    refetchIntervalInBackground: true,
  });

export const Route = createFileRoute("/_authenticated/confirmation/$orderId")({
  loader: ({ params, context }) =>
    context.queryClient.ensureQueryData(qo(params.orderId)),
  component: Confirmation,
});

function Confirmation() {
  const { orderId } = Route.useParams();
  const { data: order, refetch } = useSuspenseQuery(qo(orderId));
  const event = order.event as {
    title: string;
    venue: string;
    city: string;
    starts_at: string;
    category: string;
  };
  const tickets = order.tickets as Array<{
    id: string;
    serial: string;
    holder_name: string | null;
    checked_in_at: string | null;
    tier: { name: string; price_ngn: number } | null;
  }>;
  const paymentStatus = (order as { payment_status?: string }).payment_status;
  const paymentConfirmed =
    (paymentStatus === "paid" || order.status === "paid") && tickets.length > 0;

  if (paymentStatus === "failed" || paymentStatus === "cancelled") {
    return (
      <div className="max-w-lg mx-auto px-[5vw] py-16 text-center">
        <div className="text-red-500 text-4xl mb-4">✕</div>
        <h1 className="text-2xl mb-2">Payment failed</h1>
        <p className="text-muted-eh text-sm mb-6">
          We couldn't confirm your payment. If you were charged, please contact
          support with your reference:{" "}
          {(order as { payment_reference?: string }).payment_reference}
        </p>
        <Link to="/my-tickets" className="btn-amber inline-flex">
          View my tickets
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-[5vw] py-16 text-center">
      <div className="mono text-amber tracking-[2px] text-xs mb-2">
        {paymentConfirmed ? "PAYMENT SUCCESSFUL" : "PAYMENT PROCESSING"}
      </div>
      <h1 className="text-4xl mb-2">
        {paymentConfirmed ? "You're in 🎟️" : "We’re confirming your payment"}
      </h1>
      <p className="text-muted-eh text-sm">
        {paymentConfirmed
          ? `Your ticket${tickets.length > 1 ? "s have" : " has"} been generated below. Screenshot or come back to My Tickets any time.`
          : "Tickets are issued only after Paystack confirms payment. This page will update automatically."}
      </p>

      {paymentConfirmed ? (
        <div className="space-y-4 mt-8 text-left">
          {tickets.map((ticket) => (
            <TicketStub
              key={ticket.id}
              serial={ticket.serial}
              holderName={ticket.holder_name}
              tierName={ticket.tier?.name ?? "Ticket"}
              eventTitle={event.title}
              eventCategory={event.category}
              venue={event.venue}
              city={event.city}
              startsAt={event.starts_at}
              checkedInAt={ticket.checked_in_at}
            />
          ))}
        </div>
      ) : (
        <button
          onClick={() => void refetch()}
          className="btn-amber mt-8 inline-flex"
        >
          Refresh payment status
        </button>
      )}

      <Link to="/my-tickets" className="btn-amber mt-8 inline-flex">
        View my tickets
      </Link>
    </div>
  );
}
