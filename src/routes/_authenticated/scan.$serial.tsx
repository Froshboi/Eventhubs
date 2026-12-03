import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { resolveTicketScan } from "@/lib/organizer.functions";

export const Route = createFileRoute("/_authenticated/scan/$serial")({
  loader: async ({ params }) => {
    const result = await resolveTicketScan({ data: { serial: params.serial } });
    if (result.ok) {
      throw redirect({
        to: "/organizer/events/$id/scan",
        params: { id: result.eventId },
        search: { serial: params.serial },
      });
    }
    return result;
  },
  component: TicketScanRedirect,
});

function TicketScanRedirect() {
  return (
    <div className="mx-auto max-w-lg px-[5vw] py-16 text-center">
      <h1 className="text-2xl">Organizer sign-in required</h1>
      <p className="mt-3 text-sm text-muted-eh">
        This ticket can only be looked up by the organizer of its event. Sign in
        with that organizer account and scan the QR code again.
      </p>
      <Link to="/my-tickets" className="btn-amber mt-6 inline-flex">
        Go to My Tickets
      </Link>
    </div>
  );
}
