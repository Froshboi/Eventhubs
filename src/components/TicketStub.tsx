import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { fmtDateTime } from "@/lib/format";

interface Props {
  serial: string;
  holderName: string | null;
  tierName: string;
  eventTitle: string;
  eventCategory?: string;
  venue: string;
  city: string;
  startsAt: string;
  checkedInAt?: string | null;
}

export function TicketStub(p: Props) {
  const [qr, setQr] = useState("");

  useEffect(() => {
    async function generateQR() {
      const img = await QRCode.toDataURL(
        `${window.location.origin}/scan/${p.serial}`,
        {
          width: 200,
          margin: 1,
        }
      );

      setQr(img);
    }

    generateQR();
  }, [p.serial]);

  return (
    <div className="bg-paper text-ink rounded-2xl overflow-hidden relative">
      <div className="p-5 pb-4">
        <div className="mono text-[0.65rem] text-amber-dim tracking-[1.5px] uppercase">
          {p.eventCategory ?? "Event"} · {p.tierName}
        </div>

        <h3 className="display text-xl mt-1">
          {p.eventTitle}
        </h3>

        <div className="flex justify-between mt-3.5 text-[0.82rem] text-[#5a5748]">
          <div>{fmtDateTime(p.startsAt)}</div>

          <div>
            {p.venue}, {p.city}
          </div>
        </div>
      </div>

      <div className="h-0 border-t-2 border-dashed border-[#cfc7a8] relative mx-[-2px] before:content-[''] before:absolute before:w-4 before:h-4 before:bg-ink before:rounded-full before:-top-[9px] before:-left-2.5 after:content-[''] after:absolute after:w-4 after:h-4 after:bg-ink after:rounded-full after:-top-[9px] after:-right-2.5" />

      <div className="p-5 flex items-center gap-4">
        <div className="w-[90px] h-[90px] rounded-lg overflow-hidden bg-white flex-shrink-0">
          {qr && (
            <img
              src={qr}
              alt="Ticket QR"
              className="w-full h-full"
            />
          )}
        </div>

        <div>
          <div className="mono text-[0.95rem] font-bold">
            {p.serial}
          </div>

          <div className="text-[0.8rem] text-[#5a5748] mt-1">
            {p.holderName ?? "Guest"}
          </div>

          {p.checkedInAt && (
            <div className="text-[0.72rem] text-green mt-1 font-semibold">
              ✓ Checked in {fmtDateTime(p.checkedInAt)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
<button
  onClick={() =>
    window.print()
  }
>
  Download Ticket
</button>