import { Metric, PageHeader } from "@/components/workspace/ui";
import { funnel, pct } from "@/lib/workspace";
import { getDashboard, requireProfessional } from "@/server/workspace/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Analytics" };
export default async function Page() {
  await requireProfessional();
  const d = await getDashboard().catch(() => ({}));
  const f = funnel(d);
  return (
    <div className="space-y-8"><PageHeader title="Analytics" sub="Counts from your real bookings and quotations. With little activity the percentages mean little, so they show “No data yet” until there is something to measure." />
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-3"><Metric label="Enquiries received" value={f.enquiries} /><Metric label="Quotations sent" value={f.quoted} /><Metric label="Became bookings" value={f.accepted} hint={`${pct(f.accepted, f.quoted)} of quotations sent`} /><Metric label="Completed" value={f.completed} hint={`${pct(f.completed, f.accepted)} of bookings`} /><Metric label="Cancelled" value={f.cancelled} /><Metric label="Disputed" value={f.disputed} /></section>
      <p className="rounded-2xl bg-mint-50 p-4 text-sm text-ink-muted">Profile views and response times are not tracked yet, so they are not shown rather than guessed.</p>
    </div>
  );
}
