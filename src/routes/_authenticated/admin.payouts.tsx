import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { adminListPayoutRequests, adminApprovePayout, adminRejectPayout } from "@/lib/admin.functions";
import { ngn, fmtDate } from "@/lib/format";
import { toast } from "sonner";

const qo = queryOptions({ queryKey: ["admin-payouts"], queryFn: () => adminListPayoutRequests() });

export const Route = createFileRoute("/_authenticated/admin/payouts")({
  loader: ({ context }) => context.queryClient.ensureQueryData(qo),
  component: AdminPayouts,
  errorComponent: () => (
    <div className="max-w-lg mx-auto px-[5vw] py-20 text-center">
      <h1 className="text-2xl mb-2">Access denied</h1>
    </div>
  ),
});

function AdminPayouts() {
  const { data } = useSuspenseQuery(qo);
  const qc = useQueryClient();
  const approve = useServerFn(adminApprovePayout);
  const reject = useServerFn(adminRejectPayout);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleApprove(requestId: string) {
    setBusyId(requestId);
    try {
      await approve({ data: { requestId } });
      toast.success("Payout approved");
      qc.invalidateQueries({ queryKey: ["admin-payouts"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(requestId: string) {
    setBusyId(requestId);
    try {
      await reject({ data: { requestId, note: "Rejected by admin" } });
      toast.success("Payout rejected");
      qc.invalidateQueries({ queryKey: ["admin-payouts"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusyId(null);
    }
  }

  const pending = data.filter((r) => r.status === "pending");
  const history = data.filter((r) => r.status !== "pending");

  return (
    <div className="px-[5vw] py-10 max-w-6xl mx-auto">
      <h1 className="text-3xl mb-6">Payout requests</h1>

      <h3 className="text-lg mb-3">Pending ({pending.length})</h3>
      {pending.length === 0 ? (
        <p className="text-muted-eh text-sm mb-8">No pending requests.</p>
      ) : (
        <div className="space-y-3 mb-10">
          {pending.map((r) => (
            <div key={r.id} className="card-eh p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="font-semibold">{r.businessName}</div>
                <div className="text-sm text-muted-eh">
                  {r.bankName} — {r.accountName} · <span className="mono">{r.accountNumber}</span>
                </div>
                <div className="text-xs text-muted-eh mt-1">Requested {fmtDate(r.requested_at)}</div>
              </div>
              <div className="flex items-center gap-4">
                <span className="mono text-amber text-lg">{ngn(r.amount_ngn)}</span>
                <button disabled={busyId === r.id} onClick={() => handleApprove(r.id)} className="btn-amber !py-2 !px-3 text-xs">
                  Approve
                </button>
                <button disabled={busyId === r.id} onClick={() => handleReject(r.id)} className="btn-ghost-eh !py-2 !px-3 text-xs">
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <h3 className="text-lg mb-3">History</h3>
      {history.length === 0 ? (
        <p className="text-muted-eh text-sm">No processed payouts yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-muted-eh text-[0.78rem] uppercase tracking-wider">
              <th className="text-left py-2">Business</th>
              <th className="text-left py-2">Amount</th>
              <th className="text-left py-2">Status</th>
              <th className="text-left py-2">Processed</th>
            </tr>
          </thead>
          <tbody>
            {history.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="py-3">{r.businessName}</td>
                <td className="mono">{ngn(r.amount_ngn)}</td>
                <td>
                  <span className={"px-2.5 py-0.5 rounded-full text-[0.72rem] " + (r.status === "paid" ? "bg-green/15 text-green" : "bg-red/15 text-red")}>
                    {r.status}
                  </span>
                </td>
                <td>{r.processed_at ? fmtDate(r.processed_at) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}