import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportAppError } from "../lib/app-error-reporting";
import { Nav } from "../components/Nav";
import { supabase } from "@/integrations/supabase/client";
import { Toaster } from "sonner";
import { PwaInstall } from "@/components/PwaInstall";
import {
  isChunkLoadFailure,
  reloadOnceForStaleAssets,
} from "@/lib/chunk-load-recovery";

function NotFoundComponent() {
  return (
    <div className="min-h-screen flex flex-col">
      <Nav />
      <div className="flex-1 flex items-center justify-center px-4">
        <div className="max-w-md text-center">
          <h1 className="display text-7xl text-amber">404</h1>
          <h2 className="mt-4 text-xl">Page not found</h2>
          <p className="mt-2 text-sm text-muted-eh">
            This ticket doesn't exist. Try browsing events.
          </p>
          <Link to="/" className="btn-amber mt-6 inline-flex">
            Browse events
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportAppError(error, { boundary: "tanstack_root_error_component" });
    if (isChunkLoadFailure(error)) reloadOnceForStaleAssets();
  }, [error]);
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="display text-xl">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-eh">
          {error.message || "Something went wrong."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="btn-amber"
          >
            Try again
          </button>
          <a href="/" className="btn-ghost-eh">
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    head: () => ({
      meta: [
        { charSet: "utf-8" },
        {
          name: "viewport",
          content: "width=device-width, initial-scale=1",
        },
        {
          title: "EventsHub — Every ticket, torn fresh.",
        },
        {
          name: "description",
          content:
            "Discover concerts, comedy, conferences and pageants across Nigeria. Buy tickets with QR check-in.",
        },
        {
          property: "og:title",
          content: "EventsHub — Every ticket, torn fresh.",
        },
        {
          property: "og:description",
          content: "The ticketing platform built for the Nigerian event scene.",
        },
        {
          property: "og:type",
          content: "website",
        },
        {
          name: "twitter:card",
          content: "summary_large_image",
        },
        {
          name: "apple-mobile-web-app-capable",
          content: "yes",
        },
        {
          name: "apple-mobile-web-app-status-bar-style",
          content: "black-translucent",
        },
        {
          name: "apple-mobile-web-app-title",
          content: "EventHub",
        },
      ],

      links: [
        {
          rel: "stylesheet",
          href: appCss,
        },
        {
          rel: "manifest",
          href: "/manifest.webmanifest",
        },
        {
          rel: "apple-touch-icon",
          href: "/apple-touch-icon.png",
        },
        {
          rel: "icon",
          href: "/favicon.ico",
          type: "image/x-icon",
        },
        {
          rel: "preconnect",
          href: "https://fonts.googleapis.com",
        },
        {
          rel: "preconnect",
          href: "https://fonts.gstatic.com",
          crossOrigin: "",
        },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Anton&family=Space+Grotesk:wght@400;500;600;700&family=Space+Mono:wght@400;700&display=swap",
        },
      ],
    }),
    shellComponent: RootShell,
    component: RootComponent,
    notFoundComponent: NotFoundComponent,
    errorComponent: ErrorComponent,
  },
);
function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script src="https://js.paystack.co/v2/inline.js"></script>

        <HeadContent />
      </head>

      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        router.invalidate();
        queryClient.invalidateQueries();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [router, queryClient]);

  useEffect(() => {
    const onWindowError = (event: ErrorEvent) => {
      const target = event.target;
      const failedScript =
        target instanceof HTMLScriptElement &&
        new URL(target.src, window.location.href).pathname.startsWith(
          "/assets/",
        );
      if (failedScript || isChunkLoadFailure(event.error ?? event.message)) {
        reloadOnceForStaleAssets();
      }
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (isChunkLoadFailure(event.reason)) reloadOnceForStaleAssets();
    };
    const onVitePreloadError = (event: Event) => {
      event.preventDefault();
      reloadOnceForStaleAssets();
    };

    const unsubscribe = router.subscribe("onLoad", () => {
      const failedMatch = router.state.matches.find(
        (match) => match.status === "error" && isChunkLoadFailure(match.error),
      );
      if (failedMatch) reloadOnceForStaleAssets();
    });

    window.addEventListener("error", onWindowError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    window.addEventListener("vite:preloadError", onVitePreloadError);

    return () => {
      unsubscribe();
      window.removeEventListener("error", onWindowError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
      window.removeEventListener("vite:preloadError", onVitePreloadError);
    };
  }, [router]);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    const onControllerChange = () => reloadOnceForStaleAssets();

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange,
    );

    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => reg.update())
      .catch(console.error);

    return () => {
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange,
      );
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <Nav />
      <Outlet />
      <PwaInstall />
      <Toaster theme="dark" position="bottom-center" />
    </QueryClientProvider>
  );
}
