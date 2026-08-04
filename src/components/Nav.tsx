import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Menu, X, Compass, Ticket, CalendarPlus, LayoutDashboard, LogOut, LogIn } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

export function Nav() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  async function signOut() {
    await supabase.auth.signOut();
    setOpen(false);
    navigate({ to: "/", replace: true });
  }

  function closeMenu() {
    setOpen(false);
  }

  return (
    <nav className="sticky top-0 z-50 border-b border-line bg-ink/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">

        {/* Logo */}
        <Link
          to="/"
          onClick={closeMenu}
          className="flex items-center gap-2 text-2xl display"
        >
          <span className="relative h-[22px] w-[14px] rounded-[2px] bg-amber before:absolute before:left-1/2 before:top-[-3px] before:h-[6px] before:w-[6px] before:-translate-x-1/2 before:rounded-full before:bg-ink after:absolute after:bottom-[-3px] after:left-1/2 after:h-[6px] after:w-[6px] after:-translate-x-1/2 after:rounded-full after:bg-ink" />
          EventsHub
        </Link>

        {/* Desktop */}
        <div className="hidden md:flex items-center gap-8 text-sm">

          <Link to="/" className="hover:text-amber transition">
            Browse
          </Link>

          {user && (
            <>
              <Link
                to="/my-tickets"
                className="hover:text-amber transition"
              >
                My Tickets
              </Link>

              <Link
                to="/organizer"
                className="hover:text-amber transition"
              >
                Organizer
              </Link>
            </>
          )}
        </div>

        {/* Desktop Right */}
        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <>
              <Link
                to="/organizer/events/new"
                className="btn-amber"
              >
                <CalendarPlus size={18} />
                List Event
              </Link>

              <button
                onClick={signOut}
                className="btn-ghost-eh"
              >
                <LogOut size={18} />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link to="/auth" className="btn-ghost-eh">
                <LogIn size={18} />
                Sign In
              </Link>

              <Link to="/auth" className="btn-amber">
                Create Account
              </Link>
            </>
          )}
        </div>

        {/* Mobile Button */}
        <button
          onClick={() => setOpen(!open)}
          className="md:hidden rounded-full border border-line p-2"
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* Mobile Menu */}
      <div
        className={`overflow-hidden transition-all duration-300 ${
          open ? "max-h-[500px]" : "max-h-0"
        } md:hidden`}
      >
        <div className="border-t border-line bg-ink px-5 py-4">

          <div className="flex flex-col gap-2">

            <Link
              to="/"
              onClick={closeMenu}
              className="flex items-center gap-3 rounded-xl px-4 py-3 hover:bg-ink-2"
            >
              <Compass size={20} />
              Browse Events
            </Link>

            {user && (
              <>
                <Link
                  to="/my-tickets"
                  onClick={closeMenu}
                  className="flex items-center gap-3 rounded-xl px-4 py-3 hover:bg-ink-2"
                >
                  <Ticket size={20} />
                  My Tickets
                </Link>

                <Link
                  to="/organizer"
                  onClick={closeMenu}
                  className="flex items-center gap-3 rounded-xl px-4 py-3 hover:bg-ink-2"
                >
                  <LayoutDashboard size={20} />
                  Organizer Dashboard
                </Link>

                <Link
                  to="/organizer/events/new"
                  onClick={closeMenu}
                  className="flex items-center gap-3 rounded-xl bg-amber px-4 py-3 font-semibold text-ink"
                >
                  <CalendarPlus size={20} />
                  List an Event
                </Link>

                <button
                  onClick={signOut}
                  className="mt-2 flex items-center justify-center gap-2 rounded-full border border-line py-3"
                >
                  <LogOut size={18} />
                  Sign Out
                </button>
              </>
            )}

            {!user && (
              <>
                <Link
                  to="/auth"
                  onClick={closeMenu}
                  className="flex items-center gap-3 rounded-xl border border-line px-4 py-3"
                >
                  <LogIn size={20} />
                  Sign In
                </Link>

                <Link
                  to="/auth"
                  onClick={closeMenu}
                  className="rounded-xl bg-amber px-4 py-3 text-center font-semibold text-ink"
                >
                  Create Account
                </Link>
              </>
            )}

          </div>
        </div>
      </div>
    </nav>
  );
}