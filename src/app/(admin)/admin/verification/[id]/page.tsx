import Link from "next/link";
import { notFound } from "next/navigation";
import { BusinessSection, DecisionBanner, DocumentsSection, HistorySection, ProfileSection, ServicesSection } from "@/components/admin/detail-sections";
import { ActionForm } from "@/components/onboarding/action-form";
import { VerificationBadge } from "@/components/ui/status-badge";
import type { VerificationStatus } from "@/lib/domain";
import { requireRole } from "@/server/auth/session";
import { getApplicationDetail } from "@/server/admin/queries";
import { decideApplicationAction } from "@/server/admin/verification";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review application" };
const inp = "h-11 w-full rounded-xl border-2 border-line bg-surface px-3";

export default async function Review({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["admin", "super_admin"]);
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const d = await getApplicationDetail(id);
  if (!d) notFound();
  const back = ["rejected", "approved", "suspended"].includes(d.app.status) ? `?group=${d.app.status}` : "";
  return (
    <div className="space-y-6">
      <Link href={`/admin/verification${back}`} className="inline-flex h-11 items-center text-sm font-bold text-forest">Back to list</Link>
      <header className="flex flex-wrap items-center gap-3"><h1 className="text-3xl font-extrabold">{d.pro.display_name}</h1><VerificationBadge status={d.app.status as VerificationStatus} /></header>
      <DecisionBanner d={d} />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-start">
        <div className="order-2 space-y-6 lg:order-1"><ProfileSection d={d} /><BusinessSection d={d} /><ServicesSection d={d} /><DocumentsSection d={d} /><HistorySection d={d} /></div>
        <aside className="order-1 lg:sticky lg:top-4 lg:order-2" aria-labelledby="dec">
          <div className="rounded-card bg-mint-50 p-5 ring-1 ring-line"><h2 id="dec" className="text-xl font-extrabold">Record a decision</h2>
            <p className="mb-4 mt-1 text-sm text-ink-muted">Approval needs every required document accepted. Rejecting or asking for information needs a reason, which the professional sees. Every decision is kept in the history.</p>
            <ActionForm action={decideApplicationAction} submitLabel="Record decision"><input type="hidden" name="id" value={d.app.id} />
              <div><label htmlFor="dc" className="mb-1 block text-sm font-bold">Decision</label><select id="dc" name="decision" className={inp} defaultValue="under_review"><option value="under_review">Mark under review</option><option value="additional_information_required">Request more information</option><option value="approved">Approve</option><option value="rejected">Reject</option><option value="suspended">Suspend</option></select></div>
              <div><label htmlFor="rs" className="mb-1 block text-sm font-bold">Reason (shown to the professional)</label><input id="rs" name="reason" className={inp} maxLength={500} /></div>
              <div><label htmlFor="nt" className="mb-1 block text-sm font-bold">Internal notes (admins only)</label><textarea id="nt" name="notes" defaultValue={d.app.internal_notes ?? ""} className={`${inp} h-24 py-2`} maxLength={1000} /></div></ActionForm></div>
        </aside>
      </div>
    </div>
  );
}
