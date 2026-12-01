import Link from "next/link";
import { BookingCard } from "@/components/customer/booking-parts";
import { Notice } from "@/components/marketplace/notice";
import { PageHeader } from "@/components/workspace/ui";
import { BOOKING_GROUPS, parseBookingGroup } from "@/lib/customer";
import { listCustomerBookings, requireCustomer } from "@/server/customer/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bookings" };
const SIZE = 20;
export default async function Page({ searchParams }: { searchParams: Promise<{ group?: string; page?: string }> }) {
  await requireCustomer();
  const sp = await searchParams; const group = parseBookingGroup(sp.group); const n = Number(sp.page); const page = Number.isInteger(n) && n >= 1 && n <= 500 ? n : 1;
  const data = await listCustomerBookings(group, page, SIZE).catch(() => null);
  if (!data) return <Notice title="We could not load your bookings">Please try again in a moment.</Notice>;
  const pages = Math.max(1, Math.ceil(data.total / SIZE)); const q = (g: string, p: number) => `?group=${g}${p > 1 ? `&page=${p}` : ""}`;
  const nav = "inline-flex h-11 items-center rounded-control px-5 font-bold text-forest ring-2 ring-inset ring-forest hover:bg-mint-100";
  return (
    <div className="space-y-6"><PageHeader title="Bookings" sub="Every request you have made, from quotation to completion." />
      <nav aria-label="Booking groups" className="-mx-4 overflow-x-auto px-4"><ul className="flex gap-2">{BOOKING_GROUPS.map((g) => <li key={g.key}><Link href={q(g.key, 1)} aria-current={group === g.key ? "page" : undefined} className={`flex h-11 items-center whitespace-nowrap rounded-control px-5 text-sm font-bold ${group === g.key ? "bg-mint text-forest" : "bg-surface text-ink-muted ring-1 ring-line"}`}>{g.label}</Link></li>)}</ul></nav>
      {data.rows.length === 0 ? <Notice title={group === "active" ? "No active bookings" : "Nothing here"} action={group === "active" ? { href: "/explore", label: "Find a professional" } : undefined} /> : <ul className="space-y-3">{data.rows.map((b) => <BookingCard key={b.id} b={b} />)}</ul>}
      {pages > 1 && <nav aria-label="Pagination" className="flex items-center justify-between">{page > 1 ? <Link className={nav} href={q(group, page - 1)} rel="prev">Previous</Link> : <span />}<span className="text-sm text-ink-muted">Page {page} of {pages}</span>{page < pages ? <Link className={nav} href={q(group, page + 1)} rel="next">Next</Link> : <span />}</nav>}
    </div>
  );
}
