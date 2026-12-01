"use client";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { DISPUTE_REASONS } from "@/lib/customer";
import type { FormState } from "@/server/auth/actions";
import { approveQuotationAction, cancelBookingAction, confirmCompletionAction, rejectQuotationAction, reportProblemAction, submitReviewAction } from "@/server/customer/actions";

const inp = "w-full rounded-xl border-2 border-line bg-surface px-3 py-2";
const initial: FormState = {};
const Msg = ({ s }: { s: FormState }) => <>{s.error && <p role="alert" className="text-sm font-semibold text-danger">{s.error}</p>}{s.notice && <p role="status" className="text-sm font-semibold text-success">{s.notice}</p>}</>;
function Form({ action, children, submit, variant = "primary", confirm }: { action: (p: FormState, f: FormData) => Promise<FormState>; children?: React.ReactNode; submit: string; variant?: "primary" | "secondary" | "danger"; confirm?: string }) {
  const [state, run, pending] = useActionState(action, initial);
  return <form action={run} onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }} className="space-y-3">{children}<Msg s={state} /><Button type="submit" variant={variant} disabled={pending}>{pending ? "Please wait…" : submit}</Button></form>;
}
const Hidden = ({ name, value }: { name: string; value: string }) => <input type="hidden" name={name} value={value} />;

export function QuoteDecision({ quotationId, bookingId }: { quotationId: string; bookingId: string }) {
  const [declining, setDeclining] = useState(false);
  return (
    <div className="space-y-4 rounded-card bg-mint-50 p-5 ring-1 ring-line">
      <h2 className="text-lg font-extrabold">Your decision</h2>
      <Form action={approveQuotationAction} submit="Approve quotation" confirm="Approve this quotation? This agrees the scope and amount."><Hidden name="quotationId" value={quotationId} /><Hidden name="bookingId" value={bookingId} /></Form>
      {!declining ? <button type="button" onClick={() => setDeclining(true)} className="h-11 text-sm font-bold text-forest underline">Decline this quotation</button> :
        <Form action={rejectQuotationAction} submit="Decline quotation" variant="secondary"><Hidden name="quotationId" value={quotationId} /><Hidden name="bookingId" value={bookingId} /><label className="block text-sm font-bold">Reason (optional, the professional will see it)<textarea name="reason" maxLength={300} rows={2} className={`${inp} mt-1 font-normal`} /></label></Form>}
    </div>
  );
}
export function CancelForm({ bookingId }: { bookingId: string }) {
  return <Form action={cancelBookingAction} submit="Cancel this request" variant="secondary" confirm="Cancel this booking?"><Hidden name="id" value={bookingId} /><label className="block text-sm font-bold">Reason (optional)<input name="reason" maxLength={300} className={`${inp} mt-1 font-normal`} /></label></Form>;
}
export function ConfirmCompletion({ bookingId }: { bookingId: string }) {
  return <div className="rounded-card bg-mint-50 p-5 ring-1 ring-line"><h2 className="text-lg font-extrabold">Is the job done?</h2><p className="mb-3 mt-1 text-sm text-ink-muted">Confirm only when you are satisfied. If something is wrong, report a problem instead.</p><Form action={confirmCompletionAction} submit="Confirm the job is complete" confirm="Confirm the job is complete?"><Hidden name="id" value={bookingId} /></Form></div>;
}
export function ReportProblem({ bookingId }: { bookingId: string }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="h-11 text-sm font-bold text-danger underline">Report a problem</button>;
  return (
    <div className="rounded-card bg-surface p-5 shadow-soft"><h2 className="text-lg font-extrabold">Report a problem</h2><p className="mb-3 mt-1 text-sm text-ink-muted">DECA reviews the booking and the evidence from both sides, then records a decision.</p>
      <Form action={reportProblemAction} submit="Send report" variant="danger"><Hidden name="bookingId" value={bookingId} />
        <label className="block text-sm font-bold">What went wrong?<select name="reason" required className={`${inp} mt-1 h-12 font-normal`}><option value="">Choose…</option>{DISPUTE_REASONS.map((r) => <option key={r}>{r}</option>)}</select></label>
        <label className="block text-sm font-bold">Details (optional)<textarea name="description" maxLength={2000} rows={4} className={`${inp} mt-1 font-normal`} /></label></Form></div>
  );
}
export function ReviewForm({ bookingId }: { bookingId: string }) {
  const [stars, setStars] = useState(0);
  const Sub = ({ name, label }: { name: string; label: string }) => <label className="flex items-center justify-between gap-3 text-sm font-bold">{label}<select name={name} className="h-11 rounded-xl border-2 border-line bg-surface px-2 font-normal"><option value="">Skip</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>;
  return (
    <div className="rounded-card bg-surface p-5 shadow-soft"><h2 className="text-lg font-extrabold">Rate this job</h2><p className="mb-3 mt-1 text-sm text-ink-muted">Reviews on DECA come only from completed jobs, so other customers can trust them.</p>
      <Form action={submitReviewAction} submit="Submit review"><Hidden name="bookingId" value={bookingId} /><input type="hidden" name="ratingOverall" value={stars || ""} />
        <div role="radiogroup" aria-label="Overall rating" className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setStars(n)} className={`h-12 w-12 text-3xl ${n <= stars ? "text-warning" : "text-line"}`}>★</button>)}</div>
        <div className="grid gap-2 sm:grid-cols-2"><Sub name="ratingQuality" label="Quality of work" /><Sub name="ratingCommunication" label="Communication" /><Sub name="ratingPunctuality" label="Punctuality" /><Sub name="ratingValue" label="Value for money" /></div>
        <label className="block text-sm font-bold">Your review (optional)<textarea name="body" maxLength={1000} rows={3} className={`${inp} mt-1 font-normal`} /></label></Form></div>
  );
}
