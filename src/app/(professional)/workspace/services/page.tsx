import { PageHeader } from "@/components/workspace/ui";
import { CoverageStep, ServicesStep } from "@/components/onboarding/steps";
import { requireRole } from "@/server/auth/session";
import { requireProfessional } from "@/server/workspace/queries";
import { listCategories, listLocations } from "@/server/discovery/queries";
import { getOnboardingData } from "@/server/onboarding/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Services and areas" };
export default async function Page() {
  await requireProfessional();
  const user = await requireRole(["professional"]);
  const [d, categories, states] = await Promise.all([getOnboardingData(user.id), listCategories(), listLocations(null)]);
  return <div className="space-y-12"><PageHeader title="Services and areas" sub="Prices are indicative; final amounts are agreed in a quotation." /><ServicesStep d={d} categories={categories} manage /><CoverageStep d={d} states={states} manage /></div>;
}
