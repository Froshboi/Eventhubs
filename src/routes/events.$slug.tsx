import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Share2, Check, Expand } from "lucide-react";
import { getEventBySlug } from "@/lib/events.functions";
import { fmtDateTime, ngn } from "@/lib/format";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const qo = (slug: string) =>
  queryOptions({
    queryKey: ["event", slug],
    queryFn: () => getEventBySlug({ data: { slug } }),
  });

export const Route = createFileRoute("/events/$slug")({
  loader: async ({ params, context }) => {
    const data = await context.queryClient.ensureQueryData(qo(params.slug));
    if (!data) throw notFound();
    return data;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Event not found" }] };
    const { event } = loaderData;
    return {
      meta: [
        { title: `${event.title} — EventsHub` },
        { name: "description", content: event.description?.slice(0, 155) ?? `${event.title} at ${event.venue}, ${event.city}` },
        { property: "og:title", content: event.title },
        { property: "og:description", content: event.description?.slice(0, 155) ?? `${event.venue}, ${event.city}` },
        ...(event.cover_url ? [{ property: "og:image", content: event.cover_url } as const, { name: "twitter:image", content: event.cover_url } as const] : []),
      ],
    };
  },
  component: EventDetail,
  errorComponent: ({ error }) => <div className="p-10 text-center">{error.message}</div>,
  notFoundComponent: () => <div className="p-10 text-center">Event not found.</div>,
});

function ShareButton({
  title,
  url,
}: {
  title: string;
  url: string;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] =
    useState(false);

  async function handleClick() {
    if (
      typeof navigator !==
        "undefined" &&
      navigator.share
    ) {
      try {
        await navigator.share({
          title,
          url,
        });
      } catch {}

      return;
    }

    setOpen((v) => !v);
  }

  async function copyLink() {
    await navigator.clipboard.writeText(
      url,
    );

    setCopied(true);

    setTimeout(() => {
      setCopied(false);
    }, 1500);

    setOpen(false);
  }

  const whatsappHref =
    "https://wa.me/?text=" +
    encodeURIComponent(
      `${title} — ${url}`,
    );

  return (
    <div className="relative">
      <button
        onClick={handleClick}
        className="btn-amber !bg-amber/80 !py-2 !px-3 text-xs flex items-center gap-1.5"
      >
        <Share2 size={14} />
        <span>Share</span>
      </button>

      {open && (
        <div className="absolute top-full mt-2 right-0 z-20 card-eh p-2 flex flex-col gap-1 min-w-[180px]">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm px-3 py-2 rounded-lg hover:bg-ink-2 text-left"
            onClick={() =>
              setOpen(false)
            }
          >
            Share to WhatsApp
          </a>

          <button
            onClick={copyLink}
            className="text-sm px-3 py-2 rounded-lg hover:bg-ink-2 text-left flex items-center gap-1.5"
          >
            {copied ? (
              <>
                <Check
                  size={14}
                  className="text-green"
                />
                <span>
                  Copied!
                </span>
              </>
            ) : (
              <span>
                Copy link
              </span>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

function EventDetail() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(qo(slug));
  if (!data) return null;
  const { event, tiers } = data;

  const [qty, setQty] = useState<Record<string, number>>({});
  const total = useMemo(
    () => tiers.reduce((s, t) => s + (qty[t.id] ?? 0) * t.price_ngn, 0),
    [qty, tiers],
  );
  const anySelected = Object.values(qty).some((v) => v > 0);

  const set = (id: string, n: number) => setQty((prev) => ({ ...prev, [id]: Math.max(0, n) }));

  const buyHref = "/checkout/" + event.id + "?items=" + encodeURIComponent(
    Object.entries(qty)
      .filter(([, n]) => n > 0)
      .map(([id, n]) => id + ":" + n)
      .join(","),
  );

  const shareUrl = typeof window !== "undefined" ? window.location.href : "";

  return (
    <div>
      <div className="relative h-[340px]">
        {event.cover_url ? (
          <img src={event.cover_url} alt={event.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-ink-2" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-ink from-[5%] to-transparent to-[60%]" />
        <div className="absolute top-5 left-[5vw] right-[5vw] z-10 flex justify-between items-center">
          <Link to="/" className="btn-amber !bg-amber/80">← Back</Link>
          <ShareButton title={event.title} url={shareUrl} />
        </div>
        {event.cover_url && (
          <Dialog>
            <DialogTrigger asChild>
              <button
                type="button"
                className="btn-amber !bg-amber/80 absolute right-[5vw] bottom-5 z-20 flex items-center gap-2 shadow-lg"
              >
                <Expand size={16} />
                View full flyer
              </button>
            </DialogTrigger>
            <DialogContent className="w-fit max-w-[96vw] max-h-[96vh] overflow-auto border-0 bg-black p-2 text-white sm:rounded-xl [&>button]:text-white">
              <DialogTitle className="sr-only">
                Event flyer: {event.title}
              </DialogTitle>
              <DialogDescription className="sr-only">
                Full-size event flyer for {event.title}.
              </DialogDescription>
              <img
                src={event.cover_url}
                alt={`Full-size flyer for ${event.title}`}
                className="max-h-[90vh] max-w-[92vw] object-contain"
              />
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="grid gap-10 px-[5vw] pb-16 -mt-4 relative md:grid-cols-[1.5fr_1fr] grid-cols-1">
        <div>
          <h1 className="text-[clamp(1.8rem,4vw,3rem)] mb-2">{event.title}</h1>
          <div className="flex gap-2.5 flex-wrap mb-4">
            <span className="mono text-[0.72rem] px-3 py-1 rounded-full bg-ink-2 border border-line capitalize">
              {event.category}
            </span>
            <span className="mono text-[0.72rem] px-3 py-1 rounded-full bg-ink-2 border border-line">
              {event.city}
            </span>
          </div>
          <div className="flex gap-6 my-4 flex-wrap text-muted-eh text-[0.92rem]">
            <div>📅 {fmtDateTime(event.starts_at)}</div>
            <div>📍 {event.venue}</div>
          </div>
          <p className="leading-relaxed text-[#cfcdd8] mt-4 max-w-xl whitespace-pre-line">
            {event.description}
          </p>
        </div>

        <div className="card-eh p-5 sticky top-24 h-fit">
          <h3 className="text-lg mb-4">Select tickets</h3>
          {tiers.length === 0 && (
            <p className="text-muted-eh text-sm">No tickets on sale yet.</p>
          )}
          {tiers.map((t) => {
            const remaining = t.quantity_total - t.quantity_sold;
            return (
              <div key={t.id} className="flex justify-between items-center py-3.5 border-b border-line last:border-0">
                <div>
                  <div className="font-semibold">{t.name}</div>
                  {t.perk && <div className="text-muted-eh text-[0.78rem] mt-0.5">{t.perk}</div>}
                  <div className="mono text-amber text-[0.95rem] mt-1">{ngn(t.price_ngn)}</div>
                  {remaining <= 10 && remaining > 0 && (
                    <div className="text-red text-[0.72rem] mt-1">Only {remaining} left</div>
                  )}
                  {remaining <= 0 && <div className="text-red text-[0.72rem] mt-1">Sold out</div>}
                </div>
                <div className="flex items-center gap-2.5">
                  <button onClick={() => set(t.id, (qty[t.id] ?? 0) - 1)} className="w-7 h-7 rounded-full bg-line text-paper" disabled={(qty[t.id] ?? 0) === 0}>−</button>
                  <span className="mono min-w-4 text-center">{qty[t.id] ?? 0}</span>
                  <button onClick={() => set(t.id, (qty[t.id] ?? 0) + 1)} className="w-7 h-7 rounded-full bg-line text-paper" disabled={(qty[t.id] ?? 0) >= remaining}>+</button>
                </div>
              </div>
            );
          })}
          <div className="flex justify-between mt-5 mb-3.5 text-lg">
            <span>Total</span>
            <b className="mono text-amber">{ngn(total)}</b>
          </div>
          {anySelected ? (
            <a href={buyHref} className="btn-amber w-full justify-center">Continue to checkout</a>
          ) : (
            <button disabled className="btn-amber w-full justify-center">Continue to checkout</button>
          )}
        </div>
      </div>
    </div>
  );
}