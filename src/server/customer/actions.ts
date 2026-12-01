"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/server/auth/session";
import type { FormState } from "@/server/auth/actions";
import { disputeSchema, preferredStart, requestSchema, reviewSchema } from "@/lib/customer";
import { dbMessage, parseForm } from "@/server/onboarding/common";

const refresh = (id?: string) => { revalidatePath("/account", "layout"); if (id) revalidatePath(`/account/bookings/${id}`); };
const idOnly = z.object({ id: z.string().uuid(), reason: z.string().trim().max(300).optional() });

export async function requestService(_: FormState, form: FormData): Promise<FormState> {
  await requireRole(["customer"]);
  const r = parseForm(requestSchema, form); if ("state" in r) return r.state;
  const d = r.data;
  const supabase = await createClient();
  const desc = d.preferredTime ? `${d.description}\n\nPreferred time of day: ${d.preferredTime}` : d.description;
  const { data, error } = await supabase.rpc("request_quotation", { p_professional: d.professionalId, p_service: d.serviceId ?? null, p_title: d.title, p_description: desc, p_location: d.locationId ?? null, p_address: d.addressText ?? null, p_preferred_start: preferredStart(d.preferredDate, d.preferredTime) });
  if (error) return { error: dbMessage(error, "We could not send your request. Please try again.") };
  refresh(); redirect(`/account/bookings/${data as string}?sent=1`);
}

async function rpc(name: "approve_quotation" | "reject_quotation", args: Record<string, unknown>, bookingId: string, ok: string): Promise<FormState> {
  await requireRole(["customer"]);
  const { error } = await (await createClient()).rpc(name, args);
  if (error) return { error: dbMessage(error, "We could not complete that. Please try again.") };
  refresh(bookingId); return { notice: ok, ok: true };
}
export async function approveQuotationAction(_: FormState, form: FormData): Promise<FormState> {
  const p = z.object({ quotationId: z.string().uuid(), bookingId: z.string().uuid() }).safeParse(Object.fromEntries(form)); if (!p.success) return { error: "That quotation could not be found." };
  return rpc("approve_quotation", { p_quotation: p.data.quotationId }, p.data.bookingId, "Quotation approved. The professional can now schedule the job.");
}
export async function rejectQuotationAction(_: FormState, form: FormData): Promise<FormState> {
  const p = z.object({ quotationId: z.string().uuid(), bookingId: z.string().uuid(), reason: z.string().trim().max(300).optional() }).safeParse(Object.fromEntries(form)); if (!p.success) return { error: "That quotation could not be found." };
  return rpc("reject_quotation", { p_quotation: p.data.quotationId, p_reason: p.data.reason || null }, p.data.bookingId, "Quotation declined. The professional can send a new one.");
}
export async function cancelBookingAction(_: FormState, form: FormData): Promise<FormState> {
  await requireRole(["customer"]);
  const p = idOnly.safeParse(Object.fromEntries(form)); if (!p.success) return { error: "That booking could not be found." };
  const { error } = await (await createClient()).rpc("transition_booking", { p_booking: p.data.id, p_to: "cancelled", p_note: p.data.reason || null });
  if (error) return { error: dbMessage(error, "This booking can no longer be cancelled.") };
  refresh(p.data.id); return { notice: "Cancelled.", ok: true };
}
export async function confirmCompletionAction(_: FormState, form: FormData): Promise<FormState> {
  await requireRole(["customer"]);
  const p = idOnly.safeParse(Object.fromEntries(form)); if (!p.success) return { error: "That booking could not be found." };
  const { error } = await (await createClient()).rpc("transition_booking", { p_booking: p.data.id, p_to: "completed", p_note: null });
  if (error) return { error: dbMessage(error, "We could not confirm that yet.") };
  refresh(p.data.id); return { notice: "Thank you. The job is marked complete. You can now leave a review.", ok: true };
}
export async function reportProblemAction(_: FormState, form: FormData): Promise<FormState> {
  await requireRole(["customer"]);
  const r = parseForm(disputeSchema, form); if ("state" in r) return r.state;
  const { error } = await (await createClient()).rpc("raise_dispute", { p_booking: r.data.bookingId, p_reason: r.data.reason, p_description: r.data.description ?? null });
  if (error) return { error: dbMessage(error, "We could not submit your report. Please try again.") };
  refresh(r.data.bookingId); return { notice: "Your report was sent to DECA. We will review the booking and tell you the outcome here.", ok: true };
}
export async function submitReviewAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireRole(["customer"]);
  const r = parseForm(reviewSchema, form); if ("state" in r) return r.state;
  const d = r.data;
  const supabase = await createClient();
  const { data: b } = await supabase.from("bookings").select("professional_id").eq("id", d.bookingId).eq("customer_id", user.id).maybeSingle();
  if (!b) return { error: "That booking could not be found." };
  const ins = await supabase.from("reviews").insert({ booking_id: d.bookingId, customer_id: user.id, professional_id: (b as { professional_id: string }).professional_id, rating_overall: d.ratingOverall, rating_quality: d.ratingQuality ?? null, rating_communication: d.ratingCommunication ?? null, rating_punctuality: d.ratingPunctuality ?? null, rating_value: d.ratingValue ?? null, body: d.body ?? null });
  if (ins.error) return { error: ins.error.code === "23505" ? "You have already reviewed this job." : dbMessage(ins.error, "We could not save your review. Only completed jobs can be reviewed.") };
  refresh(d.bookingId); return { notice: "Thank you for your review.", ok: true };
}
