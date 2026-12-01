import Link from "next/link";
import { Notice } from "@/components/marketplace/notice";
import { VerificationFilters } from "@/components/admin/verification-filters";
import { VerificationTabs } from "@/components/admin/verification-tabs";
import { VerificationBadge } from "@/components/ui/status-badge";
import { ADMIN_GROUPS, ADMIN_PAGE_SIZE, adminQuery, parseAdminParams } from "@/lib/admin-verification";
import type { VerificationStatus } from "@/lib/domain";
import { requireRole } from "@/server/auth/session";
import { listProfessionals, verificationCounts } from "@/server/admin/queries";
import { getLocationLabel, listCategories, listLocations } from "@/server/discovery/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verification and professionals" };
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-NG", { dateStyle: "medium" }) : "");
const EMPTY: Record<string, string> = { pending: "Nothing is waiting for review.", approved: "No approved professionals yet.", rejected: "No rejected applications.", suspended: "No suspended professionals.", not_started: "Everyone who registered has submitted.", all: "No professionals match." };

export default async function Queue({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole(["admin", "super_admin"]);
  const params = parseAdminParams(await searchParams);
  try {
    const [counts, { rows, total }, categories, states, locLabel] = await Promise.all([verificationCounts(), listProfessionals(params), listCategories(), listLocations(null), params.loc ? getLocationLabel(params.loc) : Promise.resolve(null)]);
    const pages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)); const group = ADMIN_GROUPS.find((g) => g.key === params.group);
    const nav = "inline-flex h-11 items-center rounded-control px-5 font-bold text-forest ring-2 ring-inset ring-forest hover:bg-mint-100";
    return (
      <div className="space-y-6">
        <header><h1 className="text-3xl font-extrabold">Verification and professionals</h1><p className="mt-1 text-ink-muted">Review applications and find any professional, including approved and rejected records.</p></header>
        <VerificationTabs params={params} counts={counts} />
        <VerificationFilters params={params} categories={categories} states={states} locationLabel={locLabel} />
        <section aria-live="polite" aria-label={`${group?.label} professionals`}>
          <p className="mb-3 text-sm font-semibold text-ink-muted">{total} {total === 1 ? "result" : "results"} in {group?.label}{params.group === "pending" ? ", oldest submission first" : ", most recent decision first"}</p>
          {rows.length === 0 ? <Notice title={EMPTY[params.group] ?? "No results"}>{(params.q || params.status || params.category || params.loc) ? "Try clearing the filters." : undefined}</Notice> : (
            <ul className="divide-y divide-line overflow-hidden rounded-card bg-surface shadow-soft">
              {rows.map((r) => {
                const body = (
                  <div className="grid gap-2 p-4 md:grid-cols-[1.4fr_1fr_1fr_auto] md:items-center md:gap-4">
                    <div className="min-w-0"><p className="truncate font-extrabold">{r.display_name}</p><p className="truncate text-sm text-ink-muted"><span className="capitalize">{r.account_type}</span>{r.business_name ? ` · ${r.business_name}` : ""}</p></div>
                    <p className="text-sm">{r.category_name ?? "No category"}<span className="block text-ink-muted">{r.location_label ?? "No location"}</span></p>
                    <p className="text-sm text-ink-muted">{r.submitted_at ? `Submitted ${date(r.submitted_at)}` : "Not submitted"}{r.reviewed_at ? <span className="block">Decided {date(r.reviewed_at)}{r.reviewed_by_name ? ` by ${r.reviewed_by_name}` : ""}</span> : null}</p>
                    <div className="flex items-center gap-2 md:justify-end"><VerificationBadge status={r.status as VerificationStatus} />{r.is_listed && <span className="rounded-control bg-mint px-2 py-0.5 text-xs font-bold text-forest">Listed</span>}</div>
                    {(r.status === "rejected" || r.status === "suspended" || r.status === "additional_information_required") && r.decision_reason && <p className="rounded-xl bg-danger/10 p-2 text-sm md:col-span-4"><b>Reason:</b> {r.decision_reason}</p>}
                  </div>);
                return <li key={r.professional_id}>{r.application_id ? <Link href={`/admin/verification/${r.application_id}`} className="block hover:bg-mint-50 focus-visible:bg-mint-50">{body}</Link> : <div aria-label={`${r.display_name}, no application yet`}>{body}</div>}</li>;
              })}
            </ul>)}
          {pages > 1 && <nav aria-label="Pagination" className="mt-6 flex items-center justify-between">{params.page > 1 ? <Link className={nav} rel="prev" href={`/admin/verification${adminQuery(params, { page: params.page > 2 ? params.page - 1 : undefined })}`}>Previous</Link> : <span />}<span className="text-sm text-ink-muted">Page {params.page} of {pages}</span>{params.page < pages ? <Link className={nav} rel="next" href={`/admin/verification${adminQuery(params, { page: params.page + 1 })}`}>Next</Link> : <span />}</nav>}
        </section>
      </div>
    );
  } catch {
    return <Notice title="We could not load professionals">Please try again in a moment.</Notice>;
  }
}
