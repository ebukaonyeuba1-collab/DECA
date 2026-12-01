"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { LocationSelect } from "@/components/onboarding/location-select";
import { priceLabel, type PricingType } from "@/lib/pricing";
import type { FormState } from "@/server/auth/actions";
import { requestService } from "@/server/customer/actions";
import type { LocationOption } from "@/server/discovery/types";

const inp = "h-12 w-full rounded-2xl border-2 border-line bg-surface px-3 text-base";
const lab = "mb-1.5 block text-sm font-bold";
export function RequestForm({ professionalId, services, states, defaultLocationId, defaultLocationLabel }: { professionalId: string; services: { id: string; name: string; pricing_type: PricingType; price_minor: number | null; currency: string }[]; states: LocationOption[]; defaultLocationId?: string | null; defaultLocationLabel?: string | null }) {
  const [state, run, pending] = useActionState(requestService, {} as FormState);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form action={run} className="space-y-5">
      <input type="hidden" name="professionalId" value={professionalId} />
      {services.length > 0 && <div><label htmlFor="r-svc" className={lab}>Which service? (optional)</label><select id="r-svc" name="serviceId" className={inp}><option value="">Not sure yet</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name} ({priceLabel(s.pricing_type, s.price_minor, s.currency)})</option>)}</select></div>}
      <div><label htmlFor="r-title" className={lab}>Job title</label><input id="r-title" name="title" required minLength={3} maxLength={120} className={inp} placeholder="e.g. Leaking kitchen tap" />{state.fieldErrors?.title && <p className="mt-1 text-sm text-danger">{state.fieldErrors.title}</p>}</div>
      <div><label htmlFor="r-desc" className={lab}>What do you need done?</label><textarea id="r-desc" name="description" required minLength={10} maxLength={2000} rows={5} className={`${inp} h-auto py-3`} placeholder="Describe the problem, how long it has been going on, and anything the professional should know." />{state.fieldErrors?.description && <p className="mt-1 text-sm text-danger">{state.fieldErrors.description}</p>}</div>
      <LocationSelect states={states} name="locationId" label="Where is the job?" initialId={defaultLocationId} initialLabel={defaultLocationLabel} />
      <div><label htmlFor="r-addr" className={lab}>Address or landmark (optional)</label><input id="r-addr" name="addressText" maxLength={200} className={inp} />
        <p className="mt-1 text-xs text-ink-muted">Shared only with this professional, for this job.</p></div>
      <div className="grid gap-4 sm:grid-cols-2"><div><label htmlFor="r-date" className={lab}>Preferred date (optional)</label><input id="r-date" name="preferredDate" type="date" min={today} className={inp} />{state.fieldErrors?.preferredDate && <p className="mt-1 text-sm text-danger">{state.fieldErrors.preferredDate}</p>}</div>
        <div><label htmlFor="r-time" className={lab}>Time of day</label><select id="r-time" name="preferredTime" className={inp}><option value="">Any time</option><option>Morning</option><option>Afternoon</option><option>Evening</option></select></div></div>
      {state.error && <p role="alert" className="text-sm font-semibold text-danger">{state.error}</p>}
      <Button type="submit" className="w-full sm:w-auto" disabled={pending}>{pending ? "Sending…" : "Send request"}</Button>
      <p className="text-xs text-ink-muted">The professional will review your request and reply with a quotation. You are not committed until you approve it.</p>
    </form>
  );
}
