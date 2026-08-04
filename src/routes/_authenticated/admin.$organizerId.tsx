import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { adminGetOrganizerDetail } from "@/lib/admin.functions";
import { ngn, fmtDate } from "@/lib/format";

const qo = (organizerId: string) =>
  queryOptions({
    queryKey: ["admin-organizer", organizerId],
    queryFn: () => adminGetOrganizerDetail({ data: { userId: organizerId } }),
  });

export const Route = createFileRoute("/_authenticated/admin/$organizerId")({
  loader: ({ params, context }) => context.queryClient.ensureQueryData(qo(params.organizerId)),
  component: AdminOrganizerDetail,
  errorComponent: () => (
    <div className="max-w-lg mx-auto px-[5vw] py-20 text-center">
      <h1 className="text-2xl mb-2">Access denied</h1>
      <p className="text-muted-eh">You don't have permission to view this page.</p>
    </div>
  ),
});

function AdminOrganizerDetail() {
  const { organizerId } = Route.useParams();
  const { data } = useSuspenseQuery(qo(organizerId));
  const { profile, orders, summary } = data;

  return (
    <div className="px-[5vw] py-10 max-w-6xl mx-auto">
      <Link to="/admin" className="btn-ghost-eh mb-6">← All organizers</Link>

      <h1 className="text-3xl mb-1">{profile?.business_name ?? "Unknown organizer"}</h1>
      <p className="text-muted-eh text-sm mb-8">{profile?.contact_email}</p>

      <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(180px,1fr))] mb-8">
        <div className="card-eh p-5">
          <div className="display text-2xl text-amber">{ngn(summary.grossRevenue)}</div>
          <div className="text-xs text-muted-eh mt-1">Gross revenue</div>
        </div>
        <div className="card-eh p-5">
          <div className="display text-2xl">{ngn(summary.platformFee)}</div>
          <div className="text-xs text-muted-eh mt-1">Platform fee ({(summary.feeBps / 100).toFixed(2)}%)</div>
        </div>
        <div className="card-eh p-5">
          <div className="display text-2xl text-green">{ngn(summary.netPayable)}</div>
          <div className="text-xs text-muted-eh mt-1">Net payable</div>
        </div>
      </div>

      <div className="card-eh p-5 mb-6">
        <h3 className="mb-3 text-base">Settlement account</h3>
        {profile ? (
          <div className="text-sm space-y-1 text-muted-eh">
            <div>{profile.settlement_bank_name} — {profile.settlement_account_name}</div>
            <div className="mono">{profile.settlement_account_number}</div>
            <div>Provider: {profile.settlement_provider} · Status: {profile.payout_status}</div>
          </div>
        ) : (
          <p className="text-muted-eh text-sm">No payout profile submitted yet.</p>
        )}
      </div>

      <div className="card-eh p-5">
        <h3 className="mb-4 text-base">Orders ({orders.length})</h3>
        {orders.length === 0 ? (
          <p className="text-muted-eh text-sm">No orders yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-eh text-[0.78rem] uppercase tracking-wider">
                <th className="text-left py-2">Event</th>
                <th className="text-left py-2">Buyer</th>
                <th className="text-left py-2">Amount</th>
                <th className="text-left py-2">Status</th>
                <th className="text-left py-2">Date</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-t border-line">
                  <td className="py-3">{o.eventTitle}</td>
                  <td>{o.full_name} <span className="text-muted-eh">({o.email})</span></td>
                  <td className="mono">{ngn(o.total_ngn)}</td>
                  <td>
                    <span className={
                      "px-2.5 py-0.5 rounded-full text-[0.72rem] " +
                      (o.status === "paid" ? "bg-green/15 text-green" : "bg-muted-eh/15 text-muted-eh")
                    }>
                      {o.status}
                    </span>
                  </td>
                  <td>{fmtDate(o.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}