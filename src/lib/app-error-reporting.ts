export function reportAppError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") {
    console.error(error, context);
    return;
  }

  console.error("[EventsHub]", {
    error,
    route: window.location.pathname,
    ...context,
  });
}
