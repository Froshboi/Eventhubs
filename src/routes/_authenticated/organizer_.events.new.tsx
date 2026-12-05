import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { upsertEvent } from "@/lib/organizer.functions";
import { uploadEventArtwork } from "@/lib/event-artwork-upload";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/organizer_/events/new")({
  component: NewEvent,
});

function NewEvent() {
  const create = useServerFn(upsertEvent);
  const navigate = useNavigate();
  const [f, setF] = useState({
    title: "",
    category: "concert",
    description: "",
    cover_url: "",
    venue: "",
    city: "",
    starts_at: "",
    status: "draft" as "draft" | "published",
  });
  const [loading, setLoading] = useState(false);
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
      setF((prev) => ({ ...prev, cover_url: publicUrl }));
      toast.success("Cover image uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      console.log("Final saved event image value", f.cover_url);
      const row = await create({
        data: {
          ...f,
          ends_at: null,
          starts_at: new Date(f.starts_at).toISOString(),
        },
      });
      toast.success("Event created — now add tickets");
      navigate({ to: "/organizer/events/$id/edit", params: { id: row.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-[5vw] py-10">
      <h1 className="text-3xl mb-6">New event</h1>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title">
          <input
            required
            className="eh-input"
            value={f.title}
            onChange={(e) => setF({ ...f, title: e.target.value })}
          />
        </Field>
        <Field label="Category">
          <select
            className="eh-input"
            value={f.category}
            onChange={(e) => setF({ ...f, category: e.target.value })}
          >
            <option value="concert">Concert</option>
            <option value="comedy">Comedy</option>
            <option value="conference">Conference</option>
            <option value="pageant">Pageant</option>
            <option value="private">Private</option>
          </select>
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Venue">
            <input
              required
              className="eh-input"
              value={f.venue}
              onChange={(e) => setF({ ...f, venue: e.target.value })}
            />
          </Field>
          <Field label="City">
            <input
              required
              className="eh-input"
              value={f.city}
              onChange={(e) => setF({ ...f, city: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Starts at">
          <input
            required
            type="datetime-local"
            className="eh-input"
            value={f.starts_at}
            onChange={(e) => setF({ ...f, starts_at: e.target.value })}
          />
        </Field>

        <Field label="Cover image">
          <div className="space-y-3">
            {f.cover_url && (
              <img
                src={f.cover_url}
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
            rows={5}
            className="eh-input"
            value={f.description}
            onChange={(e) => setF({ ...f, description: e.target.value })}
          />
        </Field>
        <Field label="Status">
          <select
            className="eh-input"
            value={f.status}
            onChange={(e) =>
              setF({ ...f, status: e.target.value as "draft" | "published" })
            }
          >
            <option value="draft">Draft</option>
            <option value="published">Published</option>
          </select>
        </Field>
        <button
          disabled={loading || uploading}
          className="btn-amber w-full justify-center"
        >
          {loading ? "Saving..." : "Create event"}
        </button>
      </form>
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
