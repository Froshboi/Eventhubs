import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  ArrowRight,
  CalendarDays,
  Ticket,
  Sparkles,
} from "lucide-react";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — EventsHub" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();

    setLoading(true);

    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: fullName,
            },
          },
        });

        if (error) throw error;

        if (!data.session) {
          toast.success("Verification email sent.");
          return;
        }

        toast.success("Welcome to EventsHub!");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;

        toast.success("Welcome back!");
      }

      navigate({ to: "/" });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Authentication failed."
      );
    } finally {
      setLoading(false);
    }
  }

  async function googleSignIn() {
    setLoading(true);

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
      },
    });

    if (error) {
      toast.error(error.message);
      setLoading(false);
    }
  }

  async function sendResetEmail() {
    if (!email) {
      toast.error("Enter your email first.");
      return;
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) {
      console.error("Reset email error:", {
        message: error.message,
        status: error.status,
        name: error.name,
        code: (error as any).code,
      });
      toast.error(error.message || "Something went wrong sending the reset email.");
      return;
    }

    toast.success("Password reset email sent.");
  }

  async function passkeySignIn() {
    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPasskey();

      if (error) {
        toast.error(error.message);
        return;
      }

      toast.success("Welcome back!");
      navigate({ to: "/" });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Passkey sign-in failed."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-64px)] px-6 py-14 flex items-center justify-center">
      <div className="w-full max-w-6xl grid lg:grid-cols-2 gap-14 items-center">
        {/* LEFT PANEL */}
        <div className="hidden lg:block">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber/30 bg-amber/10 px-4 py-2 text-sm text-amber mb-8">
            <Sparkles size={16} />
            Nigeria's Event Platform
          </div>

          <h1 className="display text-6xl leading-none mb-6">
            Discover.
            <br />
            Host.
            <br />
            Celebrate.
          </h1>

          <p className="text-lg text-muted-eh leading-8 max-w-lg">
            One account lets you discover unforgettable events, buy tickets
            instantly, and create your own events for thousands to attend.
          </p>

          <div className="mt-12 space-y-6">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-amber flex items-center justify-center text-ink">
                <Ticket />
              </div>
              <div>
                <div className="font-semibold">Buy tickets instantly</div>
                <div className="text-muted-eh text-sm">
                  QR tickets delivered immediately.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-violet flex items-center justify-center">
                <CalendarDays />
              </div>
              <div>
                <div className="font-semibold">Host amazing events</div>
                <div className="text-muted-eh text-sm">
                  Concerts, conferences, pageants and private events.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* AUTH CARD */}
        <div className="card-eh rounded-3xl p-8 lg:p-10 shadow-2xl">
          <div className="text-center mb-8">
            <h2 className="display text-4xl mb-3">
              {mode === "signup" ? "Join EventsHub" : "Welcome Back"}
            </h2>
            <p className="text-muted-eh">
              {mode === "signup"
                ? "Create one account to buy tickets and host events."
                : "Sign in to continue your journey."}
            </p>
          </div>

          <button
            onClick={googleSignIn}
            disabled={loading}
            className="btn-ghost-eh w-full justify-center h-12"
          >
            Continue with Google
          </button>

          {mode === "signin" && (
            <button
              onClick={passkeySignIn}
              disabled={loading}
              className="btn-ghost-eh w-full justify-center h-12 mt-3"
            >
              Sign in with a passkey
            </button>
          )}

          <div className="flex items-center gap-4 my-7">
            <div className="flex-1 h-px bg-line" />
            <span className="text-xs text-muted-eh">OR</span>
            <div className="flex-1 h-px bg-line" />
          </div>

          <form onSubmit={onSubmit} className="space-y-5">
            {mode === "signup" && (
              <div>
                <label className="block text-sm text-muted-eh mb-2">
                  Full Name
                </label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  placeholder="John Doe"
                  className="eh-input"
                />
              </div>
            )}

            <div>
              <label className="block text-sm text-muted-eh mb-2">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@example.com"
                className="eh-input"
              />
            </div>

            <div>
              <label className="block text-sm text-muted-eh mb-2">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                placeholder="Minimum 6 characters"
                className="eh-input"
              />
              {mode === "signin" && (
                <div className="mt-2 text-right">
                  <button
                    type="button"
                    onClick={sendResetEmail}
                    className="text-xs text-amber hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
            </div>

            <button
              disabled={loading}
              className="btn-amber w-full justify-center h-12 text-base"
            >
              {loading ? (
                "Please wait..."
              ) : mode === "signup" ? (
                <>
                  Create My Account
                  <ArrowRight size={18} />
                </>
              ) : (
                <>
                  Sign In
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="mt-8 text-center">
            <button
              onClick={() =>
                setMode(mode === "signup" ? "signin" : "signup")
              }
              className="text-sm text-muted-eh hover:text-paper transition-colors"
            >
              {mode === "signup"
                ? "Already have an account? Sign In"
                : "New here? Create an account"}
            </button>
          </div>

          <div className="mt-8 border-t border-line pt-6">
            <p className="text-center text-xs text-muted-eh leading-6">
              By continuing, you agree to our Terms of Service and Privacy
              Policy.
              <br />
              One EventsHub account lets you attend events, manage tickets,
              and host your own events.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}