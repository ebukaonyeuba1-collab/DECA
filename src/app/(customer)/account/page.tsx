import Link from "next/link";
import { Metric, PageHeader } from "@/components/workspace/ui";
import { BookingCard } from "@/components/customer/booking-parts";
import { Notice } from "@/components/marketplace/notice";
import { nextActions, type CustomerDashboard } from "@/lib/customer";
import { createClient } from "@/lib/supabase/server";
import { getCustomerDashboard, listCustomerBookings, requireCustomer } from "@/server/customer/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your account" };

export default async function Account() {
  const user = await requireCustomer();
  const supabase = await createClient();
  const [dash, recent, { data: p }] = await Promise.all([getCustomerDashboard().catch((): CustomerDashboard => ({})), listCustomerBookings("active", 1, 3).catch(() => ({ rows: [], total: 0 })), supabase.from("profiles").select("full_name,phone,location_id").eq("id", user.id).maybeSingle()]);
  const missing = [!p?.full_name && "your name", !p?.phone && "your phone number", !p?.location_id && "your location"].filter(Boolean);
  const actions = nextActions(dash);
  return (
    <div className="space-y-8">
      <PageHeader title={`Hello${user.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}`} sub="Your requests, quotations and bookings in one place." />
      {missing.length > 0 && <p className="rounded-2xl bg-warning/10 p-4 font-semibold">Complete your profile: add {missing.join(", ")}. <Link href="/account/profile" className="underline">Update profile</Link></p>}
      {actions.length > 0 && <section aria-labelledby="todo"><h2 id="todo" className="mb-3 text-xl font-extrabold">Needs your attention</h2><ul className="space-y-2">{actions.map((a) => <li key={a.label}><Link href={a.href} className="flex items-center justify-between rounded-2xl bg-warning/10 px-4 py-3 font-bold hover:bg-warning/20"><span>{a.label}</span><span className="rounded-control bg-warning px-3 py-0.5 text-white">{a.count}</span></Link></li>)}</ul></section>}
      <section aria-label="Summary" className="grid grid-cols-2 gap-4 md:grid-cols-4"><Metric label="Open requests" value={dash.requests_open ?? 0} href="/account/bookings" /><Metric label="Upcoming" value={dash.upcoming ?? 0} href="/account/bookings" /><Metric label="In progress" value={(dash.in_progress ?? 0) + (dash.to_confirm ?? 0)} href="/account/bookings" /><Metric label="Completed" value={dash.completed ?? 0} href="/account/bookings?group=completed" /></section>
      <section aria-labelledby="recent"><div className="mb-3 flex items-end justify-between"><h2 id="recent" className="text-xl font-extrabold">Active bookings</h2><Link href="/account/bookings" className="text-sm font-bold text-forest">View all</Link></div>
        {recent.rows.length === 0 ? <Notice title="No active bookings" action={{ href: "/explore", label: "Find a professional" }}>Browse verified professionals and send a request. They reply with a quotation.</Notice> : <ul className="space-y-3">{recent.rows.map((b) => <BookingCard key={b.id} b={b} />)}</ul>}</section>
      <p className="text-sm text-ink-muted"><Link href="/account/saved" className="font-bold text-forest underline">{dash.saved ?? 0} saved professional{(dash.saved ?? 0) === 1 ? "" : "s"}</Link></p>
    </div>
  );
}
