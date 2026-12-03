import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
  BarChart, Bar, PieChart, Pie, Cell, ResponsiveContainer, XAxis, YAxis, Tooltip,
} from "recharts";
import { Trash2 } from "lucide-react";
import {
  getOrganizerPayoutProfile,
  myOrganizerEvents,
  organizerStats,
  upsertOrganizerPayoutProfile,
  getOrganizerBalance,
  requestPayout,
  deleteOrganizerEvent,
} from "@/lib/organizer.functions";
import { ngn, fmtDate } from "@/lib/format";
import { toast } from "sonner";

const evQO = queryOptions({ queryKey: ["org-events"], queryFn: () => myOrganizerEvents() });
const statQO = queryOptions({ queryKey: ["org-stats"], queryFn: () => organizerStats() });
const payoutQO = queryOptions({ queryKey: ["org-payout"], queryFn: () => getOrganizerPayoutProfile() });
const balanceQO = queryOptions({ queryKey: ["org-balance"], queryFn: () => getOrganizerBalance() });

export const Route = createFileRoute("/_authenticated/organizer")({
  loader: ({ context }) => {
    // Non-blocking prefetch — dashboard-only data must never block child routes
    // like /organizer/events/new, /edit, /scan from rendering.
    context.queryClient.prefetchQuery(evQO);
    context.queryClient.prefetchQuery(statQO);
    context.queryClient.prefetchQuery(payoutQO);
    context.queryClient.prefetchQuery(balanceQO);
  },
  pendingComponent: () => (
    <div className="min-h-[40vh] flex items-center justify-center text-muted-eh">
      Loading dashboard...
    </div>
  ),
  component: OrganizerDashboard,
});

const COLORS = ["#FFB100", "#8B6CFF", "#4ADE80", "#FF6B6B", "#F4EEDC"];

function OrganizerDashboard() {
  const { data: events } = useSuspenseQuery(evQO);
  const { data: stats } = useSuspenseQuery(statQO);
  const { data: payout } = useSuspenseQuery(payoutQO);
  const { data: balance } = useSuspenseQuery(balanceQO);
  const queryClient = useQueryClient();
  const removeEvent = useServerFn(deleteOrganizerEvent);
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null);

  async function handleDeleteEvent(id: string, title: string) {
    if (!window.confirm(`Delete "${title}"? Events with ticket or order history will be kept as drafts.`)) {
      return;
    }

    setDeletingEventId(id);
    try {
      const result = await removeEvent({ data: { id } });
      if (result.deleted) {
        toast.success("Event deleted");
      } else {
        toast.info("This event has ticket or order history, so it was kept as a draft.");
      }
      await queryClient.invalidateQueries({ queryKey: ["org-events"] });
      await queryClient.invalidateQueries({ queryKey: ["org-stats"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete event");
    } finally {
      setDeletingEventId(null);
    }
  }

  return (
    <div className="px-[5vw] py-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-7 flex-wrap gap-3">
        <h1 className="text-3xl">Organizer dashboard</h1>
        <Link to="/organizer/events/new" className="btn-amber">+ New event</Link>
      </div>

      <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(180px,1fr))] mb-8">
        <Stat label="Total revenue" value={ngn(stats.totalRevenue)} />
        <Stat label="Tickets sold" value={stats.ticketsSold} />
        <Stat label="Upcoming events" value={stats.upcoming} />
        <Stat label="Events listed" value={events.length} />
      </div>

      <BalancePayoutCard balance={balance} />

      <PayoutProfileCard initialProfile={payout} />

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr] grid-cols-1">
        <div className="card-eh p-5">
          <h3 className="mb-4 text-base">Revenue by event</h3>
          {stats.perEvent.length === 0 ? (
            <p className="text-muted-eh text-sm">No revenue yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={stats.perEvent}>
                <XAxis dataKey="name" stroke="#9A97A8" tick={{ fontSize: 11 }} />
                <YAxis stroke="#9A97A8" tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ background: "#15151F", border: "1px solid #33333F", borderRadius: 8 }} />
                <Bar dataKey="revenue" fill="#FFB100" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="card-eh p-5">
          <h3 className="mb-4 text-base">Ticket mix</h3>
          {stats.tierMix.length === 0 ? (
            <p className="text-muted-eh text-sm">No tickets sold yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={stats.tierMix} dataKey="count" nameKey="name" outerRadius={90}>
                  {stats.tierMix.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ background: "#15151F", border: "1px solid #33333F", borderRadius: 8 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="card-eh p-5 mt-6">
        <h3 className="mb-4 text-base">Your events</h3>
        {events.length === 0 ? (
          <p className="text-muted-eh text-sm">You haven't listed an event yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-muted-eh text-[0.78rem] uppercase tracking-wider">
                  <th className="text-left py-2">Event</th>
                  <th className="text-left py-2">Date</th>
                  <th className="text-left py-2">Sold</th>
                  <th className="text-left py-2">Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => {
                  const tiers = (e.ticket_tiers ?? []) as Array<{ quantity_sold: number; quantity_total: number }>;
                  const sold = tiers.reduce((s, t) => s + t.quantity_sold, 0);
                  const cap = tiers.reduce((s, t) => s + t.quantity_total, 0);
                  return (
                    <tr key={e.id} className="border-t border-line">
                      <td className="py-3">{e.title}</td>
                      <td>{fmtDate(e.starts_at)}</td>
                      <td>{sold}/{cap || "—"}</td>
                      <td>
                        <span className={
                          "px-2.5 py-0.5 rounded-full text-[0.72rem] " +
                          (e.status === "published" ? "bg-green/15 text-green" : "bg-muted-eh/15 text-muted-eh")
                        }>
                          {e.status}
                        </span>
                      </td>
                      <td className="py-3">
                        <div className="flex items-center justify-end gap-3">
                          <Link to="/organizer/events/$id/edit" params={{ id: e.id }} className="text-amber hover:underline text-xs">Edit</Link>
                          <Link to="/organizer/events/$id/scan" params={{ id: e.id }} className="text-amber hover:underline text-xs">Scan</Link>
                          <button
                            type="button"
                            aria-label={`Delete ${e.title}`}
                            title="Delete event"
                            disabled={deletingEventId !== null}
                            onClick={() => handleDeleteEvent(e.id, e.title)}
                            className="p-2 rounded-full text-red hover:bg-red/10 disabled:opacity-50"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function BalancePayoutCard({
  balance,
}: {
  balance: { available_balance: number; pending_balance: number; total_paid_out: number };
}) {
  const queryClient = useQueryClient();
  const request = useServerFn(requestPayout);
  const [requesting, setRequesting] = useState(false);

  async function handleRequest() {
    setRequesting(true);
    try {
      await request({ data: { amount: balance.available_balance } });
      toast.success("Payout requested — you'll be paid once approved");
      queryClient.invalidateQueries({ queryKey: ["org-balance"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setRequesting(false);
    }
  }

  return (
    <div className="card-eh p-5 mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex gap-8">
        <div>
          <div className="display text-2xl text-amber">{ngn(balance.available_balance)}</div>
          <div className="text-xs text-muted-eh mt-1">Available</div>
        </div>
        <div>
          <div className="display text-2xl">{ngn(balance.pending_balance)}</div>
          <div className="text-xs text-muted-eh mt-1">Pending payout</div>
        </div>
        <div>
          <div className="display text-2xl">{ngn(balance.total_paid_out)}</div>
          <div className="text-xs text-muted-eh mt-1">Paid out total</div>
        </div>
      </div>
      <button
        disabled={requesting || balance.available_balance < 1000}
        onClick={handleRequest}
        className="btn-amber"
      >
        {requesting ? "Requesting..." : "Request payout"}
      </button>
    </div>
  );
}

type PayoutProfile = Awaited<ReturnType<typeof getOrganizerPayoutProfile>>;

function PayoutProfileCard({ initialProfile }: { initialProfile: PayoutProfile }) {
  const queryClient = useQueryClient();
  const savePayout = useServerFn(upsertOrganizerPayoutProfile);
  const [businessName, setBusinessName] = useState(initialProfile?.business_name ?? "");
  const [contactEmail, setContactEmail] = useState(initialProfile?.contact_email ?? "");
  const [contactPhone, setContactPhone] = useState(initialProfile?.contact_phone ?? "");
  const [settlementProvider, setSettlementProvider] = useState<"paystack" | "flutterwave" | "manual">(
    (initialProfile?.settlement_provider as "paystack" | "flutterwave" | "manual" | undefined) ?? "paystack",
  );
  const [bankName, setBankName] = useState(initialProfile?.settlement_bank_name ?? "");
  const [accountName, setAccountName] = useState(initialProfile?.settlement_account_name ?? "");
  const [accountNumber, setAccountNumber] = useState(initialProfile?.settlement_account_number ?? "");
  const [recipientCode, setRecipientCode] = useState(initialProfile?.provider_recipient_code ?? "");
  const [saving, setSaving] = useState(false);

  const payoutReady = initialProfile?.payout_status === "ready";
  const platformFee = ((initialProfile?.platform_fee_bps ?? 750) / 100).toFixed(2);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await savePayout({
        data: {
          business_name: businessName,
          contact_email: contactEmail,
          contact_phone: contactPhone,
          settlement_provider: settlementProvider,
          settlement_bank_name: bankName,
          settlement_account_name: accountName,
          settlement_account_number: accountNumber,
          provider_recipient_code: recipientCode,
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["org-payout"] });
      toast.success("Payout account saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save payout account");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card-eh p-5 mb-6">
      <div className="flex items-start justify-between gap-4 mb-5 flex-wrap">
        <div>
          <h3 className="text-base">Merchant payout account</h3>
          <p className="text-xs text-muted-eh mt-1">
            Required before publishing. Use the same account your payment provider settles into.
          </p>
        </div>
        <span className={"px-2.5 py-1 rounded-full text-[0.72rem] " + (payoutReady ? "bg-green/15 text-green" : "bg-amber/15 text-amber")}>
          {payoutReady ? "Ready for automated payouts" : "Manual review / setup"}
        </span>
      </div>

      <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
        <Field label="Business name" value={businessName} onChange={setBusinessName} />
        <Field label="Settlement contact email" type="email" value={contactEmail} onChange={setContactEmail} />
        <Field label="Contact phone" value={contactPhone} onChange={setContactPhone} />
        <div>
          <label className="text-xs text-muted-eh block mb-1.5">Payout provider</label>
          <select
            value={settlementProvider}
            onChange={(event) => setSettlementProvider(event.target.value as "paystack" | "flutterwave" | "manual")}
            className="eh-input"
          >
            <option value="paystack">Paystack transfers</option>
            <option value="flutterwave">Flutterwave transfers</option>
            <option value="manual">Manual bank settlement</option>
          </select>
        </div>
        <Field label="Bank name" value={bankName} onChange={setBankName} />
        <Field label="Account name" value={accountName} onChange={setAccountName} />
        <Field label="10 digit account number" inputMode="numeric" maxLength={10} value={accountNumber} onChange={setAccountNumber} />
        <Field label="Provider recipient code" required={false} value={recipientCode} onChange={setRecipientCode} />
        <div className="md:col-span-2 flex items-center justify-between gap-3 flex-wrap pt-1">
          <p className="text-xs text-muted-eh">Current platform fee: {platformFee}% per paid order before payout.</p>
          <button disabled={saving} className="btn-amber justify-center">
            {saving ? "Saving..." : "Save payout account"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required = true,
  inputMode,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
}) {
  return (
    <div>
      <label className="text-xs text-muted-eh block mb-1.5">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        inputMode={inputMode}
        maxLength={maxLength}
        className="eh-input"
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card-eh p-5">
      <div className="display text-3xl text-amber">{value}</div>
      <div className="text-xs text-muted-eh mt-1">{label}</div>
    </div>
  );
}