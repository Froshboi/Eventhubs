const RELOAD_KEY = `eventshub:chunk-reload:${__EVENTSHUB_BUILD_ID__}`;

export function isChunkLoadFailure(value: unknown): boolean {
  const message =
    value instanceof Error
      ? value.message
      : typeof value === "string"
        ? value
        : value &&
            typeof value === "object" &&
            "message" in value &&
            typeof value.message === "string"
          ? value.message
          : "";

  const normalized = message.toLowerCase();
  return [
    "importing a module script failed",
    "failed to fetch dynamically imported module",
    "loading chunk",
    "error loading dynamically imported module",
    "failed to load module script",
    "preload",
  ].some((phrase) => normalized.includes(phrase));
}

export function reloadOnceForStaleAssets(): void {
  if (typeof window === "undefined") return;

  try {
    if (window.sessionStorage.getItem(RELOAD_KEY)) return;
    window.sessionStorage.setItem(RELOAD_KEY, "1");
    window.location.reload();
  } catch (error) {
    console.error("Could not safely recover from a stale app asset", error);
  }
}
