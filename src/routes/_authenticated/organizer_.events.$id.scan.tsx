import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { checkInTicket } from "@/lib/organizer.functions";

type Result =
  | { type: "ok"; holder: string | null }
  | { type: "already"; holder: string | null; at: string }
  | { type: "bad"; msg: string };

export const Route = createFileRoute("/_authenticated/organizer_/events/$id/scan")({
  component: Scan,
});

function Scan() {
  const { id } = Route.useParams();
  const scan = useServerFn(checkInTicket);
  const [serial, setSerial] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!serial.trim()) return;
    setBusy(true);
    try {
      const r = await scan({ data: { serial: serial.trim(), eventId: id } });
      if (r.ok) setResult({ type: "ok", holder: r.holder ?? null });
      else if (r.reason === "already") setResult({ type: "already", holder: r.holder ?? null, at: r.at ?? "" });
      else if (r.reason === "not-found") setResult({ type: "bad", msg: "Ticket not found" });
      else if (r.reason === "wrong-event") setResult({ type: "bad", msg: "Ticket is for another event" });
      else setResult({ type: "bad", msg: "Not your event" });
      setSerial("");
    } catch (err) {
      setResult({ type: "bad", msg: err instanceof Error ? err.message : "Failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto px-[5vw] py-10">
      <Link to="/organizer" className="btn-ghost-eh mb-6">← Dashboard</Link>
      <h1 className="text-3xl mb-2">Check-in scanner</h1>
      <p className="text-muted-eh text-sm mb-6">Type or paste a ticket serial to check a guest in.</p>

      <form onSubmit={submit} className="flex gap-2 mb-4">
        <input
          autoFocus
          value={serial}
          onChange={(e) => setSerial(e.target.value.toUpperCase())}
          placeholder="EH-XXXX-XXXX"
          className="eh-input mono"
        />
        <button disabled={busy} className="btn-amber">Scan</button>
      </form>

      {result && (
        <div className={
          "p-4 rounded-xl border text-sm " +
          (result.type === "ok"
            ? "bg-green/10 border-green/30 text-green"
            : result.type === "already"
            ? "bg-amber/10 border-amber/30 text-amber"
            : "bg-red/10 border-red/30 text-red")
        }>
          {result.type === "ok" && <>✓ Checked in{result.holder ? `: ${result.holder}` : ""}</>}
          {result.type === "already" && <>⚠ Already checked in{result.holder ? ` — ${result.holder}` : ""}</>}
          {result.type === "bad" && <>✗ {result.msg}</>}
        </div>
      )}
    </div>
  );
}
