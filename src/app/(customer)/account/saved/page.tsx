import { Notice } from "@/components/marketplace/notice";
import { ProfessionalCard } from "@/components/marketplace/professional-card";
import { PageHeader } from "@/components/workspace/ui";
import { getSessionUser } from "@/server/auth/session";
import { getSavedProfessionals, requireCustomer } from "@/server/customer/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Saved professionals" };
export default async function Page() {
  await requireCustomer(); const user = await getSessionUser();
  const rows = await getSavedProfessionals().catch(() => null);
  if (!rows) return <Notice title="We could not load your saved professionals">Please try again in a moment.</Notice>;
  return (
    <div className="space-y-6"><PageHeader title="Saved professionals" sub="Professionals you saved. Anyone no longer listed is hidden here." />
      {rows.length === 0 ? <Notice title="Nothing saved yet" action={{ href: "/explore", label: "Explore professionals" }}>Tap the heart on a profile to save it.</Notice> : <ul className="space-y-4">{rows.map((p) => <li key={p.id}><ProfessionalCard p={p} user={user} saved /></li>)}</ul>}
    </div>
  );
}
