import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getMyTickets } from "@/lib/orders.functions";
import { TicketStub } from "@/components/TicketStub";

const qo = queryOptions({
  queryKey: ["my-tickets"],
  queryFn: () => getMyTickets(),
});

export const Route = createFileRoute("/_authenticated/my-tickets")({
  loader: ({ context }) => context.queryClient.ensureQueryData(qo),
  component: MyTickets,
});

type EventShape = { title: string; venue: string; city: string; starts_at: string };
type TierShape = { name: string };

function normalize<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function MyTickets() {
  const { data } = useSuspenseQuery(qo);

  return (
    <div className="px-[5vw] py-10 max-w-6xl mx-auto">
      <h1 className="text-3xl mb-6">My tickets</h1>
      {data.length === 0 ? (
        <div className="text-center py-20 text-muted-eh card-eh">
          <div className="display text-xl text-paper mb-2">No tickets yet</div>
          <p>Browse events to grab your first ticket.</p>
        </div>
      ) : (
        <div className="grid gap-5 grid-cols-[repeat(auto-fill,minmax(320px,1fr))]">
          {data.map((t) => {
            const event = normalize(t.event as unknown as EventShape | EventShape[] | null);
            const tier = normalize(t.tier as unknown as TierShape | TierShape[] | null);
            if (!event) return null;
            return (
              <TicketStub
                key={t.id}
                serial={t.serial}
                holderName={t.holder_name}
                tierName={tier?.name ?? "Ticket"}
                eventTitle={event.title}
                venue={event.venue}
                city={event.city}
                startsAt={event.starts_at}
                checkedInAt={t.checked_in_at}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}