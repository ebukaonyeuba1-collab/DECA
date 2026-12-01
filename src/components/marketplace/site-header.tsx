import Link from "next/link";
import { Menu } from "lucide-react";
import { getSessionUser } from "@/server/auth/session";
import { HOME_FOR_ROLE } from "@/lib/domain";
import { isSupabaseConfigured } from "@/lib/env";
import { getSelectedLocation } from "@/server/discovery/location";
import { listLocations } from "@/server/discovery/queries";
import { LocationPicker } from "./location-picker";

export async function SiteHeader() {
  const configured = isSupabaseConfigured();
  const [user, location, states] = configured
    ? await Promise.all([getSessionUser().catch(() => null), getSelectedLocation(), listLocations(null).catch(() => [])])
    : [null, null, []];
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <Link href="/" className="text-2xl font-extrabold tracking-tight text-forest">DECA</Link>
        <nav aria-label="Primary" className="ml-6 hidden gap-5 text-sm font-bold md:flex"><Link href="/explore" className="hover:text-forest-700">Explore</Link><Link href="/register" className="hover:text-forest-700">Become a professional</Link></nav>
        <div className="ml-auto flex items-center gap-2">
          {states.length > 0 && <LocationPicker states={states} current={location} variant="header" />}
          {user
            ? <Link href={HOME_FOR_ROLE[user.role]} className="inline-flex h-10 items-center rounded-control bg-forest px-4 text-sm font-bold text-white">{user.fullName.split(" ")[0] || "Account"}</Link>
            : <><Link href="/login" className="hidden h-10 items-center px-3 text-sm font-bold text-forest sm:inline-flex">Sign in</Link><Link href="/register" className="inline-flex h-10 items-center rounded-control bg-forest px-4 text-sm font-bold text-white">Join</Link></>}
          <details className="group relative md:hidden">
            <summary aria-label="Menu" className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-control bg-surface text-forest shadow-soft [&::-webkit-details-marker]:hidden"><Menu className="h-5 w-5" aria-hidden="true" /></summary>
            <nav aria-label="Menu" className="absolute right-0 top-12 z-30 w-56 rounded-card bg-surface p-2 shadow-lift ring-1 ring-line">
              <Link href="/explore" className="flex h-11 items-center rounded-2xl px-4 font-bold hover:bg-mint-100">Explore</Link>
              {user?.role === "customer" && <><Link href="/account/bookings" className="flex h-11 items-center rounded-2xl px-4 font-bold hover:bg-mint-100">My bookings</Link><Link href="/account/saved" className="flex h-11 items-center rounded-2xl px-4 font-bold hover:bg-mint-100">Saved</Link></>}
              {user ? <Link href={HOME_FOR_ROLE[user.role]} className="flex h-11 items-center rounded-2xl px-4 font-bold hover:bg-mint-100">My account</Link> : <Link href="/login" className="flex h-11 items-center rounded-2xl px-4 font-bold hover:bg-mint-100">Sign in</Link>}
              {user?.role !== "professional" && <Link href="/register" className="flex h-11 items-center rounded-2xl px-4 font-bold hover:bg-mint-100">Become a professional</Link>}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
