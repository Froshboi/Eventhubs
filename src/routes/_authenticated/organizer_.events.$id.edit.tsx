import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { deleteTier, getMyEvent, upsertEvent, upsertTier } from "@/lib/organizer.functions";
import { ngn } from "@/lib/format";
import { toast } from "sonner";

const qo = (id: string) =>
  queryOptions({ queryKey: ["my-event", id], queryFn: () => getMyEvent({ data: { id } }) });

export const Route = createFileRoute("/_authenticated/organizer_/events/$id/edit")({
  loader: ({ params, context }) => context.queryClient.ensureQueryData(qo(params.id)),
  component: EditEvent,
});

function EditEvent() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(qo(id));
  const qc = useQueryClient();
  const save = useServerFn(upsertEvent);
  const saveTier = useServerFn(upsertTier);
  const delTier = useServerFn(deleteTier);

  const [event, setEvent] = useState(data.event);
  const [saving, setSaving] = useState(false);

  async function saveEvent() {
    setSaving(true);
    try {
      await save({
        data: {
          id: event.id,
          title: event.title,
          category: event.category,
          description: event.description ?? "",
          cover_url: event.cover_url ?? "",
          venue: event.venue,
          city: event.city,
          starts_at: event.starts_at,
          status: event.status as "draft" | "published" | "ended",
        },
      });
      toast.success("Saved");
      qc.invalidateQueries();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  async function addTier() {
    try {
      await saveTier({
        data: { event_id: id, name: "New tier", price_ngn: 5000, quantity_total: 100, sort_order: data.tiers.length },
      });
      qc.invalidateQueries({ queryKey: ["my-event", id] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-[5vw] py-10">
      <Link to="/organizer" className="btn-ghost-eh mb-6">← Dashboard</Link>
      <h1 className="text-3xl mb-6">Edit event</h1>

      <div className="card-eh p-5 mb-6 space-y-4">
        <Field label="Title"><input className="eh-input" value={event.title} onChange={(e) => setEvent({ ...event, title: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Venue"><input className="eh-input" value={event.venue} onChange={(e) => setEvent({ ...event, venue: e.target.value })} /></Field>
          <Field label="City"><input className="eh-input" value={event.city} onChange={(e) => setEvent({ ...event, city: e.target.value })} /></Field>
        </div>
        <Field label="Starts at">
          <input type="datetime-local" className="eh-input"
            value={new Date(event.starts_at).toISOString().slice(0, 16)}
            onChange={(e) => setEvent({ ...event, starts_at: new Date(e.target.value).toISOString() })} />
        </Field>
        <Field label="Cover URL"><input className="eh-input" value={event.cover_url ?? ""} onChange={(e) => setEvent({ ...event, cover_url: e.target.value })} /></Field>
        <Field label="Description"><textarea rows={4} className="eh-input" value={event.description ?? ""} onChange={(e) => setEvent({ ...event, description: e.target.value })} /></Field>
        <Field label="Status">
          <select className="eh-input" value={event.status} onChange={(e) => setEvent({ ...event, status: e.target.value })}>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="ended">Ended</option>
          </select>
        </Field>
        <button onClick={saveEvent} disabled={saving} className="btn-amber">
          {saving ? "Saving..." : "Save changes"}
        </button>
      </div>

      <div className="card-eh p-5">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg">Ticket tiers</h2>
          <button onClick={addTier} className="btn-ghost-eh">+ Add tier</button>
        </div>
        {data.tiers.length === 0 ? (
          <p className="text-muted-eh text-sm">No tiers yet.</p>
        ) : (
          <div className="space-y-3">
            {data.tiers.map((t) => (
              <TierRow
                key={t.id}
                tier={t}
                onSave={async (v) => {
                  await saveTier({ data: { id: t.id, event_id: id, ...v } });
                  qc.invalidateQueries({ queryKey: ["my-event", id] });
                  toast.success("Tier saved");
                }}
                onDelete={async () => {
                  await delTier({ data: { id: t.id } });
                  qc.invalidateQueries({ queryKey: ["my-event", id] });
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TierRow({
  tier,
  onSave,
  onDelete,
}: {
  tier: { id: string; name: string; perk: string | null; price_ngn: number; quantity_total: number; quantity_sold: number; sort_order: number };
  onSave: (v: { name: string; perk: string; price_ngn: number; quantity_total: number; sort_order: number }) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [v, setV] = useState({
    name: tier.name,
    perk: tier.perk ?? "",
    price_ngn: tier.price_ngn,
    quantity_total: tier.quantity_total,
    sort_order: tier.sort_order,
  });
  return (
    <div className="grid grid-cols-[2fr_2fr_1fr_1fr_auto] gap-2 items-center">
      <input className="eh-input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="Name" />
      <input className="eh-input" value={v.perk} onChange={(e) => setV({ ...v, perk: e.target.value })} placeholder="Perk (optional)" />
      <input type="number" className="eh-input" value={v.price_ngn} onChange={(e) => setV({ ...v, price_ngn: Number(e.target.value) })} />
      <input type="number" className="eh-input" value={v.quantity_total} onChange={(e) => setV({ ...v, quantity_total: Number(e.target.value) })} />
      <div className="flex gap-1">
        <button onClick={() => onSave(v)} className="btn-amber !py-2 !px-3 text-xs">Save</button>
        <button onClick={onDelete} className="btn-ghost-eh !py-2 !px-3 text-xs">Delete</button>
      </div>
      <div className="col-span-5 text-xs text-muted-eh">
        Sold: {tier.quantity_sold} · Revenue: {ngn(tier.quantity_sold * tier.price_ngn)}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs text-muted-eh block mb-1.5">{label}</label>
      {children}
    </div>
  );
}
