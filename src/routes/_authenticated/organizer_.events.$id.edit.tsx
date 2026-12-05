import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  queryOptions,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useState } from "react";
import {
  deleteTier,
  getMyEvent,
  upsertEvent,
  upsertTier,
} from "@/lib/organizer.functions";
import { ngn } from "@/lib/format";
import { uploadEventArtwork } from "@/lib/event-artwork-upload";
import { toast } from "sonner";

const qo = (id: string) =>
  queryOptions({
    queryKey: ["my-event", id],
    queryFn: () => getMyEvent({ data: { id } }),
  });

export const Route = createFileRoute(
  "/_authenticated/organizer_/events/$id/edit",
)({
  loader: ({ params, context }) =>
    context.queryClient.ensureQueryData(qo(params.id)),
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
  const [uploading, setUploading] = useState(false);

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5MB");
      return;
    }

    setUploading(true);
    try {
      const publicUrl = await uploadEventArtwork(file);
      setEvent((prev) => ({ ...prev, cover_url: publicUrl }));
      toast.success("Cover image uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function saveEvent() {
    setSaving(true);
    try {
      console.log("Final saved event image value", event.cover_url ?? "");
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
          ends_at: event.ends_at ?? null,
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
        data: {
          event_id: id,
          name: "New tier",
          price_ngn: 5000,
          quantity_total: 100,
          sort_order: data.tiers.length,
        },
      });
      qc.invalidateQueries({ queryKey: ["my-event", id] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-[5vw] py-10">
      <Link to="/organizer" className="btn-ghost-eh mb-6">
        ← Dashboard
      </Link>
      <h1 className="text-3xl mb-6">Edit event</h1>

      <div className="card-eh p-5 mb-6 space-y-4">
        <Field label="Title">
          <input
            className="eh-input"
            value={event.title}
            onChange={(e) => setEvent({ ...event, title: e.target.value })}
          />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Venue">
            <input
              className="eh-input"
              value={event.venue}
              onChange={(e) => setEvent({ ...event, venue: e.target.value })}
            />
          </Field>
          <Field label="City">
            <input
              className="eh-input"
              value={event.city}
              onChange={(e) => setEvent({ ...event, city: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Starts at">
          <input
            type="datetime-local"
            className="eh-input"
            value={new Date(event.starts_at).toISOString().slice(0, 16)}
            onChange={(e) =>
              setEvent({
                ...event,
                starts_at: new Date(e.target.value).toISOString(),
              })
            }
          />
        </Field>
        <Field label="Cover image">
          <div className="space-y-3">
            {event.cover_url && (
              <img
                src={event.cover_url}
                alt="Cover preview"
                className="w-full h-48 object-cover rounded-xl border border-line"
              />
            )}
            <input
              type="file"
              accept="image/*"
              onChange={handleCoverUpload}
              disabled={uploading}
              className="eh-input"
            />
            {uploading && <p className="text-xs text-muted-eh">Uploading...</p>}
          </div>
        </Field>
        <Field label="Description">
          <textarea
            rows={4}
            className="eh-input"
            value={event.description ?? ""}
            onChange={(e) =>
              setEvent({ ...event, description: e.target.value })
            }
          />
        </Field>
        <Field label="Status">
          <select
            className="eh-input"
            value={event.status}
            onChange={(e) => setEvent({ ...event, status: e.target.value })}
          >
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="ended">Ended</option>
          </select>
        </Field>
        <button
          onClick={saveEvent}
          disabled={saving || uploading}
          className="btn-amber"
        >
          {saving ? "Saving..." : "Save changes"}
        </button>
      </div>

      <div className="card-eh p-5">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg">Ticket tiers</h2>
          <button onClick={addTier} className="btn-ghost-eh">
            + Add tier
          </button>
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
  tier: {
    id: string;
    name: string;
    perk: string | null;
    price_ngn: number;
    quantity_total: number;
    quantity_sold: number;
    sort_order: number;
  };
  onSave: (v: {
    name: string;
    perk: string;
    price_ngn: number;
    quantity_total: number;
    sort_order: number;
  }) => Promise<void>;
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
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-end">
      <Field label="Ticket name">
        <input
          className="eh-input"
          value={v.name}
          onChange={(e) => setV({ ...v, name: e.target.value })}
        />
      </Field>
      <Field label="Perk (optional)">
        <input
          className="eh-input"
          value={v.perk}
          onChange={(e) => setV({ ...v, perk: e.target.value })}
        />
      </Field>
      <Field label="Price (NGN)">
        <input
          type="number"
          min="0"
          className="eh-input"
          value={v.price_ngn}
          onChange={(e) => setV({ ...v, price_ngn: Number(e.target.value) })}
        />
      </Field>
      <Field label="Total tickets">
        <input
          type="number"
          min={tier.quantity_sold || 1}
          className="eh-input"
          value={v.quantity_total}
          onChange={(e) =>
            setV({ ...v, quantity_total: Number(e.target.value) })
          }
        />
      </Field>
      <div className="flex gap-2 sm:col-span-2 xl:col-span-1">
        <button
          onClick={() => onSave(v)}
          className="btn-amber flex-1 justify-center !py-2 !px-3 text-xs"
        >
          Save
        </button>
        <button
          onClick={onDelete}
          className="btn-ghost-eh flex-1 justify-center !py-2 !px-3 text-xs"
        >
          Delete
        </button>
      </div>
      <div className="text-xs text-muted-eh sm:col-span-2 xl:col-span-5">
        Sold: {tier.quantity_sold} · Revenue:{" "}
        {ngn(tier.quantity_sold * tier.price_ngn)}
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-xs text-muted-eh block mb-1.5">{label}</label>
      {children}
    </div>
  );
}
