import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  CalendarDays,
  Search,
  Sparkles,
  Ticket,
  ShieldCheck,
  Users,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import {
  CalendarPlus,
  LayoutDashboard,
} from "lucide-react";

import { listPublishedEvents } from "@/lib/events.functions";
import { StubCard } from "@/components/StubCard";
import { EventCard } from "@/components/EventCard";


const eventsQO = queryOptions({
  queryKey: ["events", "all"],
  queryFn: () => listPublishedEvents({ data: {} }),
});

export const Route = createFileRoute("/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(eventsQO),

  component: Landing,

  errorComponent: ({ error }) => (
    <div className="p-10 text-center text-muted-eh">
      Couldn't load events: {error.message}
    </div>
  ),

  notFoundComponent: () => (
    <div className="p-10 text-center">
      Not found
    </div>
  ),
});

const CATEGORIES = [
  "all",
  "concert",
  "comedy",
  "conference",
  "pageant",
  "private",
] as const;

const CATEGORY_ICONS: Record<string, string> = {
  all: "✨",
  concert: "🎵",
  comedy: "😂",
  conference: "💼",
  pageant: "👑",
  private: "🎉",
};

function Landing() {
  const { user, loading } = useAuth();
  const { data: events } = useSuspenseQuery(eventsQO);

  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");

  const hour = new Date().getHours();
  const greeting =
    hour < 12
      ? "Good morning"
      : hour < 18
      ? "Good afternoon"
      : "Good evening";

  const filtered = events.filter(
    (e) =>
      (cat === "all" || e.category === cat) &&
      (q === "" ||
        e.title.toLowerCase().includes(q.toLowerCase()) ||
        e.city.toLowerCase().includes(q.toLowerCase()))
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading...
      </div>
    );
  }

  return (
    <div>

      {/* HERO */}
{user ? (
  <section className="px-[5vw] pt-16 pb-16">
<h1 className="display text-5xl">
  {greeting}, welcome back 👋
</h1>

<p className="text-muted-eh mt-4 max-w-2xl">
  Discover something happening near you, manage your tickets,
  or create your next event.
</p>

    <div className="flex flex-wrap gap-4 mt-8">
      <Link to="/my-tickets" className="btn-amber">
        <Ticket size={18} />
        My Tickets
      </Link>

      <Link to="/organizer" className="btn-ghost-eh">
        <LayoutDashboard size={18} />
        Organizer Dashboard
      </Link>

      <Link
        to="/organizer/events/new"
        className="btn-ghost-eh"
      >
        <CalendarPlus size={18} />
        Create Event
      </Link>
    </div> 
    <div className="flex gap-8 mt-10 text-sm text-muted-eh">
  <div>
    <span className="text-paper font-semibold">
      {events.length}
    </span>{" "}
    events available
  </div>

  <div>
    New experiences every week
  </div>
</div>

    <div className="mt-10 bg-ink-2 border border-line rounded-2xl p-2 max-w-3xl flex items-center">
      <Search
        className="ml-4 text-muted-eh"
        size={18}
      />

      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search events, cities or experiences..."
        className="flex-1 bg-transparent outline-none px-4 py-4"
      />
    </div>
  </section>
) : (
  <section className="px-[5vw] pt-16 pb-20">
    <div className="inline-flex items-center gap-2 rounded-full border border-amber/20 bg-amber/10 px-4 py-2 text-xs text-amber">
      <Sparkles size={15} />
      Discover events across Nigeria
    </div>

    <h1 className="display text-[clamp(3rem,7vw,6rem)] leading-[0.95] mt-8 max-w-5xl">
      Find unforgettable events.
      <br />
      Buy tickets instantly.
    </h1>

    <p className="text-muted-eh text-lg max-w-2xl mt-6 leading-8">
      Concerts, comedy nights, conferences, pageants and private events.
      Buy tickets in seconds or host your own event.
    </p>

    <div className="flex flex-wrap gap-4 mt-10">
      <a href="#browse" className="btn-amber">
        <Ticket size={18} />
        Browse Events
      </a>

      <Link
        to="/organizer/events/new"
        className="btn-ghost-eh"
      >
        <CalendarDays size={18} />
        Become an Organizer
      </Link>
    </div>

    <div className="mt-12 bg-ink-2 border border-line rounded-2xl p-2 max-w-3xl flex items-center">
      <Search
        className="ml-4 text-muted-eh"
        size={18}
      />

      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search events..."
        className="flex-1 bg-transparent outline-none px-4 py-4"
      />

      <button className="btn-amber">
        Search
      </button>
    </div>
  </section>
)}

      {/* TRENDING */}
{events.length > 0 &&
 cat === "all" &&
 q === "" && (
  <>
    <section className="pb-4">

      <div className="px-[5vw] mb-6">

        <div className="flex items-center justify-between flex-wrap gap-3">

          <div>

<div className="display text-4xl">
  {user ? "🔥 Trending Near You" : "🔥 Trending Events"}
</div>

<p className="text-muted-eh mt-2">
  {user
    ? "Popular events people are attending right now."
    : "The hottest experiences people are buying tickets for."}
</p>

          </div>

          <button
  type="button"
  onClick={() => {
    setCat("all");
    setQ("");
  }}
  className="text-amber hover:underline flex items-center gap-2"
>
  View All
  <ArrowRight size={16} />
</button>
        </div>
      
      </div>

      <div className="flex gap-5 overflow-x-auto px-[5vw] pb-8 snap-x snap-mandatory">

        {events.slice(0, 8).map((e) => (

          <StubCard
            key={e.id}
            {...e}
          />

        ))}

      </div>

    </section>
  </>
)}
<section
  id="browse"
  className={`px-[5vw] py-14 ${
    user ? "mt-6" : ""
  }`}
>
  <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 mb-10">

    <div>

<div className="display text-4xl">
  {user ? "✨ Recommended For You" : "🎟 Browse Events"}
</div>

<p className="text-muted-eh mt-2 max-w-xl">
  {user
    ? "Discover events happening around you."
    : "Concerts, comedy, conferences, pageants and unforgettable experiences happening across Nigeria."}
</p>

    </div>

    <div className="flex flex-wrap gap-3">

      {CATEGORIES.map((c) => (

        <button
          key={c}
          onClick={() => setCat(c)}
          className={
            "rounded-full px-5 py-3 transition-all border flex items-center gap-2 " +
            (cat === c
              ? "bg-amber text-ink border-amber font-semibold shadow-lg"
              : "bg-ink-2 border-line text-muted-eh hover:border-amber")
          }
        >

          <span>

            {CATEGORY_ICONS[c]}

          </span>

          <span className="capitalize">

            {c}

          </span>

        </button>

      ))}

    </div>

  </div>

  {filtered.length === 0 ? (

    <div className="card-eh py-24 px-8 text-center">

      <div className="text-7xl mb-5">

        🎭

      </div>

      <div className="display text-3xl">

        No events found

      </div>

      <p className="text-muted-eh mt-4 max-w-md mx-auto">

        Try another category or search term, or become the first organizer to
        publish an event.

      </p>

      <Link
        to="/organizer/events/new"
        className="btn-amber mt-8 inline-flex"
      >

        <CalendarDays size={18} />

        Create Event

      </Link>

    </div>

  ) : (

    <>
      <div className="flex items-center justify-between mb-6">

        <div className="text-muted-eh">

          Showing

          <span className="text-paper font-semibold">

            {" "}
            {filtered.length}

          </span>

          {" "}event{filtered.length !== 1 && "s"}

        </div>

        <div className="text-sm text-muted-eh hidden md:block">

          Updated automatically

        </div>

      </div>

      <div className="grid gap-6 grid-cols-[repeat(auto-fill,minmax(280px,1fr))]">

        {filtered.map((e) => (

          <EventCard
            key={e.id}
            {...e}
          />

        ))}
</div>

    </>

  )}

</section>

{!user && (
<section className="px-[5vw] py-20">

  <div className="text-center mb-12">

    <div className="display text-5xl">

      Why EventsHub?

    </div>

    <p className="text-muted-eh mt-3 max-w-xl mx-auto">

      Built for both event lovers and organizers.

    </p>

  </div>

  <div className="grid md:grid-cols-3 gap-6">

    <div className="card-eh p-8">

      <Ticket
        size={38}
        className="text-amber"
      />

      <div className="display text-2xl mt-6">

        Instant Tickets

      </div>

      <p className="text-muted-eh mt-3">

        Buy tickets online and receive secure QR codes immediately.

      </p>

    </div>

    <div className="card-eh p-8">

      <ShieldCheck
        size={38}
        className="text-amber"
      />

      <div className="display text-2xl mt-6">

        Secure Platform

      </div>

      <p className="text-muted-eh mt-3">

        Authentication, protected checkout and reliable event management.

      </p>

    </div>

    <div className="card-eh p-8">

      <Users
        size={38}
        className="text-amber"
      />

      <div className="display text-2xl mt-6">

        Grow Your Audience

      </div>

      <p className="text-muted-eh mt-3">

        Host events, sell tickets and build your community.

      </p>

    </div>

  </div>

</section>
)}

{!user && (
<section className="px-[5vw] pb-20">

  <div className="card-eh rounded-3xl p-10 lg:p-16 text-center">

    <div className="display text-5xl leading-none">

      Ready for your next event?

    </div>

    <p className="text-muted-eh max-w-2xl mx-auto mt-6 text-lg">

      Join thousands discovering concerts, conferences, pageants and
      unforgettable experiences.

    </p>

    <div className="flex flex-wrap justify-center gap-4 mt-10">

      <a
        href="#browse"
        className="btn-amber"
      >

        Browse Events

      </a>

      <Link
        to="/organizer/events/new"
        className="btn-ghost-eh"
      >

        Become an Organizer

      </Link>

    </div>

  </div>

</section>
)}
{!user && (
<footer className="border-t border-line mt-10">

  <div className="px-[5vw] py-14 grid lg:grid-cols-4 gap-10">

    {/* Brand */}

    <div>

      <div className="display text-3xl text-paper">

        EventsHub

      </div>

      <p className="text-muted-eh mt-4 leading-7">

        Built for the Nigerian event scene by Trotskybuilds.

        Discover events, buy tickets instantly and create unforgettable
        experiences.

      </p>

    </div>

    {/* Explore */}

    <div>

      <div className="font-semibold text-paper mb-4">

        Explore

      </div>

      <div className="flex flex-col gap-3 text-muted-eh">

        <a href="#browse" className="hover:text-paper">

          Browse Events

        </a>

        <Link
          to="/organizer"
          className="hover:text-paper"
        >

          Organizer Dashboard

        </Link>

        <Link
          to="/my-tickets"
          className="hover:text-paper"
        >

          My Tickets

        </Link>

      </div>

    </div>

    {/* Categories */}

    <div>

      <div className="font-semibold text-paper mb-4">

        Popular Categories

      </div>

      <div className="flex flex-col gap-3 text-muted-eh">

        <button
          onClick={() => setCat("concert")}
          className="text-left hover:text-paper"
        >
          🎵 Concerts
        </button>

        <button
          onClick={() => setCat("comedy")}
          className="text-left hover:text-paper"
        >
          😂 Comedy
        </button>

        <button
          onClick={() => setCat("conference")}
          className="text-left hover:text-paper"
        >
          💼 Conferences
        </button>

        <button
          onClick={() => setCat("pageant")}
          className="text-left hover:text-paper"
        >
          👑 Pageants
        </button>

      </div>

    </div>

    {/* Newsletter */}

    <div>

      <div className="font-semibold text-paper mb-4">

        Stay Updated

      </div>

      <p className="text-muted-eh text-sm mb-5">

        Get notified when new events are published.

      </p>

      <div className="flex">

        <input
          placeholder="Email address"
          className="eh-input rounded-r-none"
        />

        <button className="btn-amber rounded-l-none">

          Join

        </button>

      </div>

    </div>

  </div>

  <div className="border-t border-line">

    <div className="px-[5vw] py-6 flex flex-wrap items-center justify-between gap-4 text-sm text-muted-eh">

      <div>

        © 2026 EventsHub Trotskybuilds

      </div>

      <div className="flex gap-6">

        <span>

          🇳🇬 Made in Nigeria

        </span>

        <span>

          QR Ticketing

        </span>

        <span>

          Secure Authentication

        </span>

      </div>

    </div>

  </div>

</footer>
)}
    </div>
  );
}