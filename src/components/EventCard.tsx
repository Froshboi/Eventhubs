import { Link } from "@tanstack/react-router";
import { fmtDate, ngn } from "@/lib/format";

interface Props {
  slug: string;
  title: string;
  category: string;
  cover_url: string | null;
  city: string;
  starts_at: string;

  lowestPrice?: number;
  ticketsLeft?: number;
  soldOut?: boolean;
  almostSoldOut?: boolean;
  featured?: boolean;
}

export function EventCard(p: Props) {
  return (
    <Link
      to="/events/$slug"
      params={{ slug: p.slug }}
      className="card-eh overflow-hidden transition-all hover:-translate-y-1 hover:border-amber"
    >
      <div className="relative">
        {p.cover_url ? (
          <img
            src={p.cover_url}
            alt={p.title}
            className="w-full h-[190px] object-cover"
          />
        ) : (
          <div className="w-full h-[190px] bg-ink" />
        )}

        {p.featured && (
          <div className="absolute top-3 left-3 rounded-full bg-amber text-black px-3 py-1 text-xs font-bold">
            ⭐ Featured
          </div>
        )}
      </div>

      <div className="p-5">

        <div className="mono text-[11px] uppercase tracking-[2px] text-amber">
          {p.category}
        </div>

        <h3 className="font-semibold text-xl mt-2 line-clamp-2">
          {p.title}
        </h3>

        <div className="text-muted-eh mt-2 text-sm">
          📍 {p.city}
        </div>

        <div className="text-muted-eh text-sm">
          📅 {fmtDate(p.starts_at)}
        </div>

        <div className="flex justify-between items-center mt-5">

          <div>

            <div className="text-xs uppercase text-muted-eh">
              From
            </div>

            <div className="text-amber font-bold text-xl">
              {p.lowestPrice !== undefined
                ? ngn(p.lowestPrice)
                : "Free"}
            </div>

          </div>

          <div className="text-right">
            {p.soldOut ? (
              <div className="text-red-500 font-semibold">
                ❌ Sold Out
              </div>
            ) : p.almostSoldOut ? (
              <div className="text-orange-500 font-semibold">
                🔥 {p.ticketsLeft} left
              </div>
            ) : (
              <div className="text-green-500 font-semibold">
                🟢 {p.ticketsLeft} left
              </div>
            )}
          </div>

        </div>

      </div>
    </Link>
  );
}