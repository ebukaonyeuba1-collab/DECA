import Link from "next/link";
import { Check } from "lucide-react";
import { Avatar } from "@/components/marketplace/avatar";
import { BookingBadge } from "@/components/ui/status-badge";
import type { BookingStatus } from "@/lib/domain";
import { describeBookingEvent, progress } from "@/lib/customer";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { BookingDetail, BookingRow } from "@/server/customer/queries";

export const when = (iso: string | null | undefined, time = false) => (iso ? new Date(iso).toLocaleString("en-NG", time ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }) : "");

export function BookingCard({ b }: { b: BookingRow }) {
  return (
    <li><Link href={`/account/bookings/${b.id}`} className="flex gap-4 rounded-card bg-surface p-4 shadow-soft transition-shadow hover:shadow-lift">
      <Avatar name={b.professional_name} path={b.professional_avatar} className="h-14 w-14 shrink-0 text-base" />
      <div className="min-w-0 flex-1"><p className="truncate text-lg font-extrabold">{b.title}</p><p className="truncate text-sm text-ink-muted">{b.professional_name} · {b.reference} · {when(b.created_at)}</p>
        <div className="mt-2 flex flex-wrap items-center gap-3"><BookingBadge status={b.status as BookingStatus} />
          {b.agreed_amount_minor != null ? <b className="text-forest">{formatMoney(b.agreed_amount_minor, b.currency)}</b> : b.quote_total_minor != null ? <span className="text-sm font-semibold text-forest">Quote {formatMoney(b.quote_total_minor, b.currency)}</span> : null}
          {b.status === "awaiting_approval" && <span className="text-sm font-bold text-warning">Needs your decision</span>}
          {b.status === "awaiting_customer_confirmation" && <span className="text-sm font-bold text-warning">Please confirm</span>}
          {b.status === "completed" && !b.has_review && <span className="text-sm font-bold text-warning">Leave a review</span>}</div></div>
    </Link></li>
  );
}

export function ProgressBar({ status }: { status: BookingStatus }) {
  const { steps, current } = progress(status);
  if (current < 0) return null;
  return (
    <ol className="flex gap-1.5" aria-label="Progress">{steps.map((s, i) => (
      <li key={s} className="flex-1" aria-current={i === current ? "step" : undefined}>
        <div className={cn("h-2 rounded-control", i <= current ? "bg-forest" : "bg-mint-100")} />
        <p className={cn("mt-1.5 hidden text-xs sm:block", i === current ? "font-extrabold text-forest" : "text-ink-muted")}>{i < current ? <Check className="mr-0.5 inline h-3 w-3" aria-hidden="true" /> : null}{s}</p>
      </li>))}
      <li className="sr-only">Current step: {steps[current]}</li>
    </ol>
  );
}

const KIND: Record<string, string> = { labour: "Labour", material: "Materials", additional: "Additional charges", discount: "Discount" };
export function QuoteView({ q }: { q: NonNullable<BookingDetail["quotation"]> }) {
  return (
    <section aria-labelledby="quote" className="rounded-card bg-surface p-5 shadow-soft md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="quote" className="text-xl font-extrabold">Quotation {q.number}</h2><span className="text-sm text-ink-muted">{q.sent_at ? `Sent ${when(q.sent_at)}` : ""}{q.valid_until ? ` · valid until ${when(q.valid_until)}` : ""}</span></div>
      {q.scope_of_work && <p className="mt-3 whitespace-pre-line text-sm">{q.scope_of_work}</p>}
      <table className="mt-4 w-full text-left text-sm"><caption className="sr-only">Itemised quotation</caption>
        <thead className="text-ink-muted"><tr><th className="py-2 font-bold">Item</th><th className="py-2 text-right font-bold">Qty</th><th className="py-2 text-right font-bold">Amount</th></tr></thead>
        <tbody className="divide-y divide-line">{q.items.map((i, n) => <tr key={n}><td className="py-2"><span className="block">{i.description}</span><span className="text-xs text-ink-muted">{KIND[i.kind] ?? i.kind}</span></td><td className="py-2 text-right">{i.quantity}</td><td className="py-2 text-right">{i.kind === "discount" ? "-" : ""}{formatMoney(i.amount_minor, q.currency)}</td></tr>)}</tbody>
        <tfoot><tr className="border-t-2 border-line text-base font-extrabold"><td className="py-3" colSpan={2}>Total</td><td className="py-3 text-right text-forest">{formatMoney(q.total_minor, q.currency)}</td></tr></tfoot></table>
      <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">{q.estimated_completion_on && <div><dt className="inline font-bold text-ink-muted">Estimated completion: </dt><dd className="inline">{when(q.estimated_completion_on)}</dd></div>}{q.proposed_start && <div><dt className="inline font-bold text-ink-muted">Proposed start: </dt><dd className="inline">{when(q.proposed_start, true)}</dd></div>}</dl>
      {q.terms && <p className="mt-3 text-xs text-ink-muted"><b>Terms:</b> {q.terms}</p>}
      <p className="mt-3 text-xs text-ink-muted">Approving agrees the scope and amount above. Changes later need your consent.</p>
    </section>
  );
}

export function Timeline({ events }: { events: BookingDetail["events"] }) {
  return <ol className="space-y-3 border-l-2 border-mint pl-5">{[...events].reverse().map((e, i) => <li key={i} className="relative"><span aria-hidden="true" className="absolute -left-[1.6rem] top-1.5 h-3 w-3 rounded-full bg-forest" /><p className="font-semibold">{describeBookingEvent(e)}</p><p className="text-xs text-ink-muted">{when(e.created_at, true)}</p></li>)}</ol>;
}
