import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { adminListOrganizers } from "@/lib/admin.functions";
import { ngn } from "@/lib/format";

const qo = queryOptions({
  queryKey: ["admin-organizers"],
  queryFn: () => adminListOrganizers(),
});

export const Route = createFileRoute("/_authenticated/admin")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(qo),

  component: AdminOrganizers,

  errorComponent: () => (
    <div className="mx-auto max-w-7xl px-5 py-8">
      <h1 className="text-2xl display">
        Access denied
      </h1>

      <p className="mt-2 text-muted-eh">
        You don't have permission to view this page.
      </p>
    </div>
  ),
});

function AdminOrganizers() {
  const { data } = useSuspenseQuery(qo);

  return (
    <div className="mx-auto max-w-7xl px-5 py-8 md:py-10">
      <div className="mb-8">
        <h1 className="display text-3xl">
          Admin Organizers
        </h1>

        <p className="mt-2 text-sm text-muted-eh">
          Gross revenue, platform fees and payout status
          across every organizer.
        </p>
      </div>

      {data.length === 0 ? (
        <div className="card-eh p-10 text-center">
          <p className="text-muted-eh">
            No organizers yet.
          </p>
        </div>
      ) : (
        <>
          {/* MOBILE */}

          <div className="space-y-4 lg:hidden">
            {data.map((o) => (
              <div
                key={o.userId}
                className="card-eh p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-lg">
                      {o.businessName}
                    </h2>

                    <p className="mt-1 text-xs text-muted-eh">
                      {o.eventCount} events •{" "}
                      {o.ticketsSold} tickets sold
                    </p>
                  </div>

                  <span
                    className={
                      "rounded-full px-3 py-1 text-xs font-medium " +
                      (o.payoutStatus === "ready"
                        ? "bg-green/15 text-green"
                        : "bg-ink text-muted-eh border border-line")
                    }
                  >
                    {o.payoutStatus}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-muted-eh">
                      Revenue
                    </p>

                    <p className="mono mt-1">
                      {ngn(o.grossRevenue)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-muted-eh">
                      Platform Fee
                    </p>

                    <p className="mono mt-1">
                      {ngn(o.platformFee)}
                    </p>
                  </div>

                  <div className="col-span-2">
                    <p className="text-xs text-muted-eh">
                      Net Payable
                    </p>

                    <p className="mono mt-1 text-lg font-bold text-amber">
                      {ngn(o.netPayable)}
                    </p>
                  </div>
                </div>

                <Link
                  to="/admin/$organizerId"
                  params={{
                    organizerId: o.userId,
                  }}
                  className="btn-amber mt-5 w-full justify-center"
                >
                  View Orders
                </Link>
              </div>
            ))}
          </div>

          {/* DESKTOP */}

          <div className="hidden overflow-hidden rounded-2xl border border-line lg:block">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-ink-2">
                  <tr className="text-xs uppercase tracking-wider text-muted-eh">
                    <th className="px-6 py-4 text-left">
                      Business
                    </th>

                    <th className="px-6 py-4 text-left">
                      Events
                    </th>

                    <th className="px-6 py-4 text-left">
                      Tickets
                    </th>

                    <th className="px-6 py-4 text-left">
                      Revenue
                    </th>

                    <th className="px-6 py-4 text-left">
                      Fee
                    </th>

                    <th className="px-6 py-4 text-left">
                      Net
                    </th>

                    <th className="px-6 py-4 text-left">
                      Status
                    </th>

                    <th />
                  </tr>
                </thead>

                <tbody>
                  {data.map((o) => (
                    <tr
                      key={o.userId}
                      className="border-t border-line hover:bg-ink-2/40"
                    >
                      <td className="px-6 py-5 font-medium">
                        {o.businessName}
                      </td>

                      <td className="px-6">
                        {o.eventCount}
                      </td>

                      <td className="px-6">
                        {o.ticketsSold}
                      </td>

                      <td className="px-6 mono">
                        {ngn(o.grossRevenue)}
                      </td>

                      <td className="px-6 mono">
                        {ngn(o.platformFee)}
                      </td>

                      <td className="px-6 mono font-semibold text-amber">
                        {ngn(o.netPayable)}
                      </td>

                      <td className="px-6">
                        <span
                          className={
                            "rounded-full px-3 py-1 text-xs font-medium " +
                            (o.payoutStatus === "ready"
                              ? "bg-green/15 text-green"
                              : "bg-ink border border-line text-muted-eh")
                          }
                        >
                          {o.payoutStatus}
                        </span>
                      </td>

                      <td className="px-6 text-right">
                        <Link
                          to="/admin/$organizerId"
                          params={{
                            organizerId: o.userId,
                          }}
                          className="text-amber hover:underline"
                        >
                          View Orders
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}