import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireRole, type SessionUser } from "@/server/auth/session";
import type { BookingGroup, CustomerDashboard } from "@/lib/customer";
import type { PricingType } from "@/lib/pricing";
import type { ProfessionalCardData } from "@/server/discovery/types";

export async function requireCustomer(): Promise<SessionUser> { return requireRole(["customer"]); }

export async function getCustomerDashboard(): Promise<CustomerDashboard> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("customer_dashboard");
  if (error) throw new Error(`dashboard: ${error.message}`);
  return (data ?? {}) as CustomerDashboard;
}
export type BookingRow = { id: string; reference: string; status: string; title: string; created_at: string; scheduled_start: string | null; agreed_amount_minor: number | null; currency: string; professional_name: string; professional_slug: string | null; professional_avatar: string | null; quote_total_minor: number | null; quote_status: string | null; has_review: boolean; has_dispute: boolean; total_count: number };
export async function listCustomerBookings(group: BookingGroup, page: number, pageSize = 20) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("customer_bookings", { p_group: group, p_limit: pageSize, p_offset: (page - 1) * pageSize });
  if (error) throw new Error(`bookings: ${error.message}`);
  const rows = (data ?? []) as BookingRow[];
  return { rows, total: Number(rows[0]?.total_count ?? 0) };
}

export type BookingDetail = {
  booking: { id: string; reference: string; status: string; title: string; description: string | null; address_text: string | null; scheduled_start: string | null; agreed_amount_minor: number | null; currency: string; created_at: string; completed_at: string | null; cancel_reason: string | null; cancelled_by: string | null; conversation_id: string | null };
  professional: { name: string; slug: string | null; avatar_path: string | null };
  quotation: { id: string; number: string; status: string; version: number; total_minor: number; currency: string; valid_until: string | null; job_description: string | null; scope_of_work: string | null; terms: string | null; estimated_completion_on: string | null; proposed_start: string | null; sent_at: string | null; items: { kind: string; description: string; quantity: number; unit_price_minor: number; amount_minor: number }[] } | null;
  events: { from_status: string | null; to_status: string; actor_role: string; note: string | null; created_at: string }[];
  updates: { message: string | null; created_at: string }[];
  dispute: { reference: string; status: string; reason: string; resolution_notes: string | null; created_at: string } | null;
  review: { rating_overall: number; body: string | null; created_at: string } | null;
};
export async function getBookingDetail(id: string): Promise<BookingDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("customer_booking_detail", { p_booking: id });
  if (error) throw new Error(`booking: ${error.message}`);
  return (data ?? null) as BookingDetail | null;
}

export async function getSavedProfessionals(): Promise<ProfessionalCardData[]> {
  const supabase = await createClient();
  const { data: saved } = await supabase.from("saved_professionals").select("professional_id,created_at").order("created_at", { ascending: false });
  const ids = ((saved ?? []) as { professional_id: string }[]).map((s) => s.professional_id);
  if (ids.length === 0) return [];
  const { data } = await supabase.from("public_professionals").select("id,slug,display_name,headline,years_experience,primary_category_slug,primary_category_name,avatar_path,business_name,rating_avg,review_count,completed_jobs,is_sponsored,identity_verified,credentials_verified,experience_verified").in("id", ids);
  const order = new Map(ids.map((id, i) => [id, i]));
  return ((data ?? []) as ProfessionalCardData[]).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));   // unlisted professionals simply drop out of the saved list
}

export async function listCustomerConversations(userId: string) {
  const supabase = await createClient();
  const [convs, parts, msgs] = await Promise.all([
    supabase.from("conversations").select("id,professional_id,last_message_at").eq("customer_id", userId).order("last_message_at", { ascending: false }).limit(50),
    supabase.from("conversation_participants").select("conversation_id,last_read_at").eq("user_id", userId),
    supabase.from("messages").select("conversation_id,sender_id,created_at,body").is("deleted_at", null).order("created_at", { ascending: false }).limit(500),
  ]);
  const rows = (convs.data ?? []) as { id: string; professional_id: string; last_message_at: string }[];
  // the other party's display name comes from the conversation_parties view (no contact details)
  const { data: bks } = rows.length ? await supabase.from("bookings").select("conversation_id,professional_id,title").in("conversation_id", rows.map((r) => r.id)).order("created_at", { ascending: false }) : { data: [] };
  const read = new Map(((parts.data ?? []) as { conversation_id: string; last_read_at: string | null }[]).map((p) => [p.conversation_id, p.last_read_at]));
  const messages = (msgs.data ?? []) as { conversation_id: string; sender_id: string; created_at: string; body: string }[];
  const titles = new Map(((bks ?? []) as { conversation_id: string; title: string }[]).map((b) => [b.conversation_id, b.title]));
  const names = await professionalNames(rows.map((r) => r.id));
  return rows.map((r) => { const mine = messages.filter((m) => m.conversation_id === r.id); const lr = read.get(r.id);
    return { ...r, professionalName: names.get(r.id) ?? "Professional", topic: titles.get(r.id) ?? null, unread: mine.filter((m) => m.sender_id !== userId && (!lr || m.created_at > lr)).length, preview: mine[0]?.body ?? null }; });
}
async function professionalNames(conversationIds: string[]): Promise<Map<string, string>> {
  if (conversationIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data: parts } = await supabase.from("conversation_participants").select("conversation_id,user_id").in("conversation_id", conversationIds);
  const ids = [...new Set(((parts ?? []) as { user_id: string }[]).map((p) => p.user_id))];
  const { data: people } = await supabase.from("conversation_parties").select("id,display_name,role").in("id", ids);
  const byUser = new Map(((people ?? []) as { id: string; display_name: string; role: string }[]).filter((p) => p.role === "professional").map((p) => [p.id, p.display_name]));
  const out = new Map<string, string>();
  for (const p of (parts ?? []) as { conversation_id: string; user_id: string }[]) if (byUser.has(p.user_id)) out.set(p.conversation_id, byUser.get(p.user_id)!);
  return out;
}

/** The professional a customer is about to ask, from the public views only. */
export async function getRequestTarget(slug: string) {
  const supabase = await createClient();
  const { data: pro } = await supabase.from("public_professionals").select("id,slug,display_name,primary_category_name,avatar_path").eq("slug", slug).maybeSingle();
  if (!pro) return null;
  const { data: services } = await supabase.from("public_professional_services").select("id,name,pricing_type,price_minor,currency").eq("professional_id", (pro as { id: string }).id).order("name");
  return { pro: pro as { id: string; slug: string; display_name: string; primary_category_name: string | null; avatar_path: string | null }, services: (services ?? []) as { id: string; name: string; pricing_type: PricingType; price_minor: number | null; currency: string }[] };
}
export function toLogin(next: string): never { redirect(`/login?next=${encodeURIComponent(next)}`); }
