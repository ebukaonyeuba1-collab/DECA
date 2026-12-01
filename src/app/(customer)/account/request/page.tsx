import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/marketplace/avatar";
import { RequestForm } from "@/components/customer/request-form";
import { PageHeader } from "@/components/workspace/ui";
import { createClient } from "@/lib/supabase/server";
import { getLocationLabel, listLocations } from "@/server/discovery/queries";
import { getRequestTarget, requireCustomer } from "@/server/customer/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Request a service" };

export default async function Page({ searchParams }: { searchParams: Promise<{ pro?: string }> }) {
  const user = await requireCustomer();
  const { pro } = await searchParams;
  if (!pro || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(pro) || pro.length > 80) notFound();
  const target = await getRequestTarget(pro);
  if (!target) return <div className="space-y-4"><PageHeader title="This professional is not available" sub="They may have been unlisted. Browse other professionals instead." /><Link href="/explore" className="inline-flex h-12 items-center rounded-control bg-forest px-6 font-bold text-white">Explore professionals</Link></div>;
  const supabase = await createClient();
  const { data: p } = await supabase.from("profiles").select("location_id").eq("id", user.id).maybeSingle();
  const [states, label] = await Promise.all([listLocations(null), p?.location_id ? getLocationLabel(p.location_id) : Promise.resolve(null)]);
  return (
    <div className="max-w-2xl space-y-6">
      <Link href={`/professionals/${target.pro.slug}`} className="inline-flex h-11 items-center text-sm font-bold text-forest">Back to profile</Link>
      <PageHeader title="Request a service" sub="Tell the professional what you need. They reply with a quotation you can accept or decline." />
      <div className="flex items-center gap-3 rounded-card bg-surface p-4 shadow-soft"><Avatar name={target.pro.display_name} path={target.pro.avatar_path} className="h-12 w-12 text-base" /><div><p className="font-extrabold">{target.pro.display_name}</p><p className="text-sm text-ink-muted">{target.pro.primary_category_name}</p></div></div>
      <RequestForm professionalId={target.pro.id} services={target.services} states={states} defaultLocationId={p?.location_id} defaultLocationLabel={label} />
    </div>
  );
}
