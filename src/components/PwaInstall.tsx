import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { X } from "lucide-react";

const HIDE_DAYS = 30;

export function PwaInstall() {
  const [installPrompt, setInstallPrompt] =
    useState<any>(null);

  const [show, setShow] =
    useState(false);

  const [ticketCount, setTicketCount] =
    useState(0);

  const [nextEvent, setNextEvent] =
    useState<any>(null);

  const [logo, setLogo] =
    useState<string | null>(null);

  const [isIOS, setIsIOS] =
    useState(false);

  const [isStandalone, setIsStandalone] =
    useState(false);

const showTimeout = useRef<
  ReturnType<typeof setTimeout> | null
>(null);

const autoCloseTimeout = useRef<
  ReturnType<typeof setTimeout> | null
>(null);

  //
  // DEBUG
  //
  useEffect(() => {
    console.log({
      show,
      isIOS,
      isStandalone,
      hiddenUntil:
        localStorage.getItem(
          "hideInstallPromptUntil"
        ),
      installed:
        localStorage.getItem(
          "pwaInstalled"
        ),
    });
  }, [
    show,
    isIOS,
    isStandalone,
  ]);

  //
  // DEVICE
  //
  useEffect(() => {
    const ios =
      /iphone|ipad|ipod/i.test(
        navigator.userAgent
      ) ||
      (navigator.platform ===
        "MacIntel" &&
        navigator.maxTouchPoints > 1);

    const standalone =
      window.matchMedia(
        "(display-mode: standalone)"
      ).matches ||
      (navigator as any)
        .standalone;

    setIsIOS(ios);
    setIsStandalone(
      !!standalone
    );
  }, []);

  //
  // PAGE VIEWS
  //
  useEffect(() => {
    const views =
      Number(
        sessionStorage.getItem(
          "pageViews"
        )
      ) || 0;

    sessionStorage.setItem(
      "pageViews",
      String(views + 1)
    );
  }, []);

  //
  // USER DATA
  //
  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } =
        await supabase.auth.getUser();

      if (!user)
        return;

      const {
        data,
      } =
        await supabase
          .from("tickets")
          .select(`
            id,
            event:events(
              title,
              starts_at,
              organizer_logo_url
            )
          `)
          .eq(
            "buyer_id",
            user.id
          );

      setTicketCount(
        data?.length ?? 0
      );

      const upcoming =
        data
          ?.map(
            (
              x: any
            ) => x.event
          )
          .filter(Boolean)
          .sort(
            (
              a: any,
              b: any
            ) =>
              new Date(
                a.starts_at
              ).getTime() -
              new Date(
                b.starts_at
              ).getTime()
          )[0];

      if (upcoming) {
        setNextEvent(
          upcoming
        );

        setLogo(
          upcoming.organizer_logo_url ??
            null
        );
      }
    }

    load();
  }, []);

  //
  // INSTALLED
  //
  useEffect(() => {
    const onInstalled =
      () => {
        localStorage.setItem(
          "pwaInstalled",
          "true"
        );

        setShow(false);
        setInstallPrompt(
          null
        );
      };

    window.addEventListener(
      "appinstalled",
      onInstalled
    );

    return () =>
      window.removeEventListener(
        "appinstalled",
        onInstalled
      );
  }, []);

  //
  // ANDROID
  //
  useEffect(() => {
    const handler =
      (e: any) => {
        e.preventDefault();

        setInstallPrompt(
          e
        );

        maybeShow();
      };

    window.addEventListener(
      "beforeinstallprompt",
      handler
    );

    return () =>
      window.removeEventListener(
        "beforeinstallprompt",
        handler
      );
  }, []);

  //
  // IOS
  //
  useEffect(() => {
    if (
      isIOS &&
      !isStandalone
    ) {
      maybeShow();
    }
  }, [
    isIOS,
    isStandalone,
  ]);

  function maybeShow() {
    if (
      localStorage.getItem(
        "pwaInstalled"
      ) === "true"
    ) {
      return;
    }

    const hiddenUntil =
      Number(
        localStorage.getItem(
          "hideInstallPromptUntil"
        )
      ) || 0;

    if (
      Date.now() <
      hiddenUntil
    ) {
      return;
    }

    const views =
      Number(
        sessionStorage.getItem(
          "pageViews"
        )
      ) || 0;

    if (views < 2)
      return;

if (
  showTimeout.current
) {
  clearTimeout(
    showTimeout.current
  );
}

    showTimeout.current =
      setTimeout(
        () => {
          setShow(true);
        },
        1500
      );
  }

//
// AUTO CLOSE
//
useEffect(() => {
  if (!show) return;

  if (autoCloseTimeout.current) {
    clearTimeout(
      autoCloseTimeout.current
    );
  }

  autoCloseTimeout.current =
    setTimeout(() => {
      dismiss();
    }, 2500);

  return () => {
    if (
      autoCloseTimeout.current
    ) {
      clearTimeout(
        autoCloseTimeout.current
      );
    }
  };
}, [show]);

  async function install() {
    if (
      !installPrompt
    )
      return;

    installPrompt.prompt();

    const result =
      await installPrompt.userChoice;

    if (
      result.outcome ===
      "accepted"
    ) {
      localStorage.setItem(
        "pwaInstalled",
        "true"
      );

      setShow(false);

      try {
        const confetti =
          (
            await import(
              "canvas-confetti"
            )
          ).default;

        confetti({
          particleCount:
            180,
          spread: 100,
        });
      } catch {}
    }
  }

  function dismiss() {
    localStorage.setItem(
      "hideInstallPromptUntil",
      String(
        Date.now() +
          HIDE_DAYS *
            86400000
      )
    );

    setShow(false);
  }

  if (
    !show ||
    isStandalone
  ) {
    return null;
  }

  const days =
    nextEvent
      ? Math.ceil(
          (
            new Date(
              nextEvent.starts_at
            ).getTime() -
            Date.now()
          ) /
            86400000
        )
      : null;

  return (
    <div
      className="
        fixed z-50
        left-4 right-4 bottom-4
        md:left-auto md:right-5
        md:w-[380px]
        overflow-hidden
        rounded-[30px]
        border border-white/10
        bg-ink/95
        backdrop-blur-2xl
        shadow-2xl
      "
    >
      <div className="relative p-5 pr-14">

        <button
          onClick={dismiss}
          className="
            absolute
            top-3
            right-3
            z-[999]
            flex
            h-9
            w-9
            items-center
            justify-center
            rounded-full
            bg-black/30
            text-white
            backdrop-blur
            hover:bg-black/50
          "
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-4">
          {logo ? (
            <img
              src={logo}
              className="h-14 w-14 rounded-2xl object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber text-3xl">
              🎟️
            </div>
          )}

          <div>
            <div className="font-bold">
              Install EventHub
            </div>

            <div className="text-xs text-muted-eh">
              Faster startup and offline tickets
            </div>
          </div>
        </div>

        {nextEvent && (
          <div className="card-eh mt-5 p-4">
            <div className="text-xs text-muted-eh">
              Next Event
            </div>

            <div className="mt-1 font-semibold">
              {nextEvent.title}
            </div>

            <div className="mt-1 text-sm text-amber">
              Starts in {days} days
            </div>
          </div>
        )}

        {ticketCount > 0 && (
          <div className="card-eh mt-4 p-4">
            <div className="text-xs text-muted-eh">
              Tickets
            </div>

            <div className="mt-1 text-2xl font-bold">
              🎫 {ticketCount}
            </div>
          </div>
        )}

        {isIOS ? (
          <div className="card-eh mt-5 p-4">
            <div className="font-semibold">
              Install on iPhone
            </div>

            <div className="mt-2 text-sm text-muted-eh">
              Tap Share → Add to Home Screen
            </div>
          </div>
        ) : (
          <div className="mt-5 flex gap-2">
            <button
              onClick={install}
              className="btn-amber flex-1 justify-center"
            >
              Install
            </button>

            <button
              onClick={dismiss}
              className="btn-ghost-eh"
            >
              Later
            </button>
          </div>
        )}
      </div>
    </div>
  );
}