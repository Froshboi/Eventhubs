import { Link } from "@tanstack/react-router";
import { ngn, fmtDate } from "@/lib/format";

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

export function StubCard(p: Props) {
  return (
    <Link
      to="/events/$slug"
      params={{ slug: p.slug }}
      className="scroll-ml-[5vw] snap-start flex-none w-[340px] bg-paper text-ink rounded-[16px] overflow-hidden shadow-[0_12px_30px_rgba(0,0,0,0.35)] transition-all hover:-translate-y-1 hover:shadow-2xl"
    >
      <div className="relative">
        {p.cover_url ? (
          <img
            src={p.cover_url}
            alt={p.title}
            className="w-full h-[170px] object-cover"
          />
        ) : (
          <div className="w-full h-[170px] bg-paper-dim" />
        )}

        {p.featured && (
          <div className="absolute top-3 left-3 rounded-full bg-amber text-black px-3 py-1 text-xs font-bold shadow">
            ⭐ Featured
          </div>
        )}
      </div>

      <div className="p-4 flex flex-col gap-2">

        <div className="mono text-[11px] uppercase tracking-[2px] text-amber">
          {p.category} • {p.city}
        </div>

        <h3 className="display text-xl leading-tight">
          {p.title}
        </h3>

        <p className="text-sm text-[#666]">
          📅 {fmtDate(p.starts_at)}
        </p>

        <div className="flex items-center justify-between mt-3">

          <div>
            <div className="text-xs text-[#888] uppercase">
              From
            </div>

            <div className="font-bold text-lg">
              {p.lowestPrice !== undefined
                ? ngn(p.lowestPrice)
                : "Free"}
            </div>
          </div>

          <div className="text-right">
            {p.soldOut ? (
              <div className="text-red-600 font-semibold">
                ❌ Sold Out
              </div>
            ) : p.almostSoldOut ? (
              <div className="text-orange-600 font-semibold">
                🔥 {p.ticketsLeft} left
              </div>
            ) : (
              <div className="text-green-600 font-semibold">
                🟢 {p.ticketsLeft} left
              </div>
            )}
          </div>

        </div>
      </div>
    </Link>
  );
}