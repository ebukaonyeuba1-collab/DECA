import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/marketplace/avatar";
import { BookingBadge } from "@/components/ui/status-badge";
import { ProgressBar, QuoteView, Timeline, when } from "@/components/customer/booking-parts";
import { CancelForm, ConfirmCompletion, QuoteDecision, ReportProblem, ReviewForm } from "@/components/customer/forms";
import type { BookingStatus } from "@/lib/domain";
import { customerActions } from "@/lib/customer";
import { formatMoney } from "@/lib/money";
import { getBookingDetail, requireCustomer } from "@/server/customer/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Booking" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  await requireCustomer();
  const { id } = await params; const sp = await searchParams;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const d = await getBookingDetail(id);
  if (!d) notFound();
  const b = d.booking; const status = b.status as BookingStatus;
  const can = customerActions(status, { quoteStatus: d.quotation?.status, hasReview: !!d.review, hasDispute: !!d.dispute });
  return (
    <div className="space-y-6">
      <Link href="/account/bookings" className="inline-flex h-11 items-center text-sm font-bold text-forest">Back to bookings</Link>
      {sp.sent && <p role="status" className="rounded-2xl bg-success/15 p-4 font-semibold text-success">Request sent. The professional will review it and reply with a quotation.</p>}
      <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm text-ink-muted">{b.reference} · requested {when(b.created_at)}</p><h1 className="text-3xl font-extrabold">{b.title}</h1></div><BookingBadge status={status} /></header>
      <div className="flex items-center gap-3 rounded-card bg-surface p-4 shadow-soft"><Avatar name={d.professional.name} path={d.professional.avatar_path} className="h-12 w-12 text-base" /><div className="min-w-0"><p className="font-extrabold">{d.professional.name}</p>{d.professional.slug ? <Link href={`/professionals/${d.professional.slug}`} className="text-sm font-bold text-forest underline">View profile</Link> : <p className="text-sm text-ink-muted">Profile no longer listed publicly</p>}</div></div>
      <ProgressBar status={status} />
      {(status === "cancelled" || status === "refunded") && <p role="status" className="rounded-2xl bg-danger/10 p-4 text-sm font-semibold">{status === "refunded" ? "Refunded." : `Cancelled${b.cancelled_by === "customer" ? " by you" : b.cancelled_by === "professional" ? " by the professional" : ""}.`}{b.cancel_reason ? ` Reason: ${b.cancel_reason}` : ""}</p>}
      {d.dispute && <section className="rounded-card bg-warning/10 p-5"><h2 className="font-extrabold">Problem reported ({d.dispute.reference})</h2><p className="mt-1 text-sm">{d.dispute.reason}. Status: <b>{d.dispute.status.replace(/_/g, " ")}</b></p>{d.dispute.resolution_notes && <p className="mt-2 text-sm"><b>Outcome:</b> {d.dispute.resolution_notes}</p>}</section>}
      {can.approveOrReject && d.quotation && <QuoteDecision quotationId={d.quotation.id} bookingId={b.id} />}
      {can.confirmCompletion && <ConfirmCompletion bookingId={b.id} />}
      {d.quotation && <QuoteView q={d.quotation} />}
      {b.agreed_amount_minor != null && <p className="rounded-2xl bg-mint-50 p-4 text-sm"><b>Agreed amount:</b> {formatMoney(b.agreed_amount_minor, b.currency)}. Payment is not active yet; you will be told when and how to pay.</p>}
      <section aria-labelledby="req" className="rounded-card bg-surface p-5 shadow-soft"><h2 id="req" className="text-xl font-extrabold">Your request</h2>{b.description && <p className="mt-2 whitespace-pre-line">{b.description}</p>}<p className="mt-2 text-sm text-ink-muted">{b.address_text ? `Location: ${b.address_text}. ` : ""}{b.scheduled_start ? `Preferred: ${when(b.scheduled_start, true)}` : ""}</p></section>
      {d.updates.length > 0 && <section aria-labelledby="upd" className="rounded-card bg-surface p-5 shadow-soft"><h2 id="upd" className="text-xl font-extrabold">Updates from the professional</h2><ul className="mt-3 space-y-2">{d.updates.map((u, i) => <li key={i} className="text-sm"><span className="text-ink-muted">{when(u.created_at, true)}:</span> {u.message}</li>)}</ul></section>}
      {d.review && <section className="rounded-card bg-surface p-5 shadow-soft"><h2 className="text-xl font-extrabold">Your review</h2><p className="mt-1 font-bold text-warning">{"★".repeat(d.review.rating_overall)}</p>{d.review.body && <p className="mt-1">{d.review.body}</p>}</section>}
      {can.review && <ReviewForm bookingId={b.id} />}
      <section aria-labelledby="tl"><h2 id="tl" className="mb-3 text-xl font-extrabold">History</h2><Timeline events={d.events} /></section>
      {(can.cancel || can.reportProblem) && <section className="space-y-4 border-t border-line pt-6">{can.cancel && <CancelForm bookingId={b.id} />}{can.reportProblem && <ReportProblem bookingId={b.id} />}</section>}
    </div>
  );
}
