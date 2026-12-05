import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MIME_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

function jsonResponse(body: Record<string, string>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const Route = createFileRoute("/api/event-artwork")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const accessToken = request.headers
          .get("Authorization")
          ?.match(/^Bearer (.+)$/i)?.[1];
        if (!accessToken) {
          return jsonResponse(
            { error: "Sign in to upload event artwork" },
            401,
          );
        }

        const contentType = request.headers.get("Content-Type") ?? "";
        if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
          return jsonResponse(
            { error: "Expected multipart image upload" },
            415,
          );
        }

        try {
          const { supabaseAdmin } =
            await import("@/integrations/supabase/client.server");
          const { data: authData, error: authError } =
            await supabaseAdmin.auth.getUser(accessToken);
          if (authError || !authData.user) {
            return jsonResponse(
              { error: "Sign in to upload event artwork" },
              401,
            );
          }

          const { data: organizerRole, error: roleError } = await supabaseAdmin
            .from("user_roles")
            .select("user_id")
            .eq("user_id", authData.user.id)
            .eq("role", "organizer")
            .maybeSingle();
          if (roleError) throw roleError;
          if (!organizerRole) {
            return jsonResponse(
              { error: "Organizer access is required to upload event artwork" },
              403,
            );
          }

          const formData = await request.formData();
          const file = formData.get("file");
          console.log("Event artwork multipart file", file);
          if (!(file instanceof File)) {
            return jsonResponse({ error: "No image found in the upload" }, 400);
          }
          if (!file.size || file.size > MAX_FILE_SIZE) {
            return jsonResponse(
              { error: "Image must be larger than 0 bytes and under 5MB" },
              413,
            );
          }

          const extension = MIME_TYPES[file.type];
          if (!extension) {
            return jsonResponse(
              { error: "Upload a JPEG, PNG, WebP, or GIF image" },
              415,
            );
          }

          const path = `${authData.user.id}/${crypto.randomUUID()}.${extension}`;
          const { error: uploadError } = await supabaseAdmin.storage
            .from("event-artwork")
            .upload(path, new Uint8Array(await file.arrayBuffer()), {
              cacheControl: "31536000",
              contentType: file.type,
              upsert: false,
            });
          if (uploadError) throw uploadError;

          const { data: publicUrlData } = supabaseAdmin.storage
            .from("event-artwork")
            .getPublicUrl(path);
          console.log("Final saved event image value", publicUrlData.publicUrl);
          if (!publicUrlData.publicUrl) {
            throw new Error("Uploaded artwork did not return a public URL");
          }

          return jsonResponse({ publicUrl: publicUrlData.publicUrl }, 200);
        } catch (error) {
          console.error("Event artwork upload failed", error);
          return jsonResponse(
            {
              error:
                error instanceof Error
                  ? error.message
                  : "Event artwork upload failed",
            },
            500,
          );
        }
      },
    },
  },
});
