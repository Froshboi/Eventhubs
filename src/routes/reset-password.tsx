import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route =
  createFileRoute("/reset-password")({
    component: Page,
  });

function Page() {
  const [password, setPassword] =
    useState("");

  async function updatePassword(
    e: React.FormEvent
  ) {
    e.preventDefault();

    const { error } =
      await supabase.auth.updateUser({
        password,
      });

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success(
      "Password updated."
    );

    window.location.href = "/auth";
  }

  return (
    <div className="max-w-md mx-auto py-20">
      <h1 className="text-3xl mb-6">
        Reset Password
      </h1>

      <form onSubmit={updatePassword}>
        <input
          type="password"
          value={password}
          onChange={(e) =>
            setPassword(e.target.value)
          }
          placeholder="New password"
          className="eh-input"
        />

        <button className="btn-amber mt-4">
          Save Password
        </button>
      </form>
    </div>
  );
}