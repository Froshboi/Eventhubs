import { supabase } from "@/integrations/supabase/client";

type ArtworkUploadResponse = {
  publicUrl?: unknown;
  error?: unknown;
};

export async function uploadEventArtwork(file: File): Promise<string> {
  console.log("Selected event artwork file", file);

  const { data: sessionData, error: sessionError } =
    await supabase.auth.getSession();
  if (sessionError) throw new Error(sessionError.message);
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("Sign in before uploading event artwork");

  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/event-artwork", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: formData,
  });
  const contentType = response.headers.get("Content-Type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error(
      `Artwork upload endpoint returned ${response.status} without JSON`,
    );
  }
  const payload: unknown = await response.json();
  const result: ArtworkUploadResponse =
    typeof payload === "object" && payload !== null
      ? (payload as ArtworkUploadResponse)
      : {};

  if (
    !response.ok ||
    typeof result.publicUrl !== "string" ||
    result.publicUrl.length === 0
  ) {
    throw new Error(
      typeof result.error === "string"
        ? result.error
        : "Event artwork upload failed",
    );
  }

  return result.publicUrl;
}
