import { z } from "zod";
import type { BookingStatus } from "./domain";

export const CUSTOMER_NAV = [
  { key: "overview", label: "Overview", href: "/account" },
  { key: "bookings", label: "Bookings", href: "/account/bookings" },
  { key: "saved", label: "Saved", href: "/account/saved" },
  { key: "messages", label: "Messages", href: "/account/messages" },
  { key: "profile", label: "Profile", href: "/account/profile" },
] as const;
export const isActiveCustomerNav = (path: string, href: string) => (href === "/account" ? path === "/account" : path === href || path.startsWith(href + "/"));

export type CustomerDashboard = { requests_open?: number; quotes_to_review?: number; upcoming?: number; in_progress?: number; to_confirm?: number; completed?: number; cancelled?: number; disputed?: number; unreviewed?: number; saved?: number };
export type NextAction = { label: string; href: string; count: number };
/** What needs the customer's attention, most urgent first. Counts come from the database. */
export function nextActions(d: CustomerDashboard): NextAction[] {
  return ([
    { label: "Quotes waiting for your decision", href: "/account/bookings", count: d.quotes_to_review ?? 0 },
    { label: "Jobs waiting for your confirmation", href: "/account/bookings", count: d.to_confirm ?? 0 },
    { label: "Completed jobs you have not reviewed", href: "/account/bookings?group=completed", count: d.unreviewed ?? 0 },
  ] as NextAction[]).filter((a) => a.count > 0);
}

export const BOOKING_GROUPS = [{ key: "active", label: "Active" }, { key: "completed", label: "Completed" }, { key: "cancelled", label: "Cancelled" }, { key: "all", label: "All" }] as const;
export type BookingGroup = (typeof BOOKING_GROUPS)[number]["key"];
export const parseBookingGroup = (v: string | undefined): BookingGroup => BOOKING_GROUPS.find((g) => g.key === v)?.key ?? "active";

/** What a customer may do. Mirrors the database transition table; the database remains the authority. */
export function customerActions(status: BookingStatus, o: { quoteStatus?: string | null; hasReview?: boolean; hasDispute?: boolean }) {
  return {
    approveOrReject: status === "awaiting_approval" && o.quoteStatus === "sent",
    cancel: ["quotation_requested", "awaiting_approval", "confirmed", "awaiting_payment", "scheduled"].includes(status),
    confirmCompletion: status === "awaiting_customer_confirmation",
    reportProblem: ["payment_secured", "scheduled", "in_progress", "awaiting_customer_confirmation", "completed"].includes(status) && !o.hasDispute,
    review: status === "completed" && !o.hasReview,
  };
}

const STEPS: { label: string; statuses: BookingStatus[] }[] = [
  { label: "Requested", statuses: ["pending", "quotation_requested"] },
  { label: "Quote received", statuses: ["quotation_sent", "awaiting_approval"] },
  { label: "Approved", statuses: ["confirmed", "awaiting_payment", "payment_secured"] },
  { label: "Scheduled", statuses: ["scheduled"] },
  { label: "In progress", statuses: ["in_progress", "awaiting_customer_confirmation"] },
  { label: "Completed", statuses: ["completed"] },
];
/** Position on the progress bar. Cancelled, disputed and refunded jobs have no position. */
export function progress(status: BookingStatus): { steps: string[]; current: number } {
  return { steps: STEPS.map((s) => s.label), current: STEPS.findIndex((s) => s.statuses.includes(status)) };
}

const ACTOR: Record<string, string> = { customer: "You", professional: "The professional", admin: "DECA", system: "DECA" };
const TO: Record<string, string> = {
  quotation_requested: "asked for a quotation", quotation_sent: "sent a quotation", awaiting_approval: "quotation is waiting for your decision", confirmed: "approved the quotation",
  awaiting_payment: "payment is awaited", payment_secured: "payment was secured", scheduled: "scheduled the job", in_progress: "started the job",
  awaiting_customer_confirmation: "marked the job ready for your confirmation", completed: "confirmed the job is complete", cancelled: "cancelled", disputed: "reported a problem", refunded: "refunded",
};
export function describeBookingEvent(e: { actor_role: string; to_status: string; note?: string | null }): string {
  const who = ACTOR[e.actor_role] ?? "DECA";
  const sys = e.actor_role === "system";
  const what = TO[e.to_status] ?? e.to_status.replace(/_/g, " ");
  const base = sys ? `Update: ${what}` : `${who} ${what}`;
  return e.note && e.to_status !== "quotation_sent" && e.to_status !== "confirmed" && e.to_status !== "quotation_requested" ? `${base}. ${e.note}` : base;
}

const empty = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const today = () => new Date().toISOString().slice(0, 10);
export const requestSchema = z.object({
  professionalId: z.string().uuid(), serviceId: z.preprocess(empty, z.string().uuid().optional()),
  title: z.string().trim().min(3, "Give the job a short title").max(120),
  description: z.string().trim().min(10, "Describe the job in a few words so the professional can quote").max(2000),
  addressText: z.preprocess(empty, z.string().trim().max(200).optional()), locationId: z.preprocess(empty, z.string().uuid().optional()),
  preferredDate: z.preprocess(empty, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date").refine((d) => d >= today(), "Choose today or a later date").optional()),
  preferredTime: z.preprocess(empty, z.enum(["Morning", "Afternoon", "Evening"]).optional()),
});
export const reviewSchema = z.object({
  bookingId: z.string().uuid(), ratingOverall: z.coerce.number().int().min(1, "Choose a star rating").max(5),
  ratingQuality: z.preprocess(empty, z.coerce.number().int().min(1).max(5).optional()), ratingCommunication: z.preprocess(empty, z.coerce.number().int().min(1).max(5).optional()),
  ratingPunctuality: z.preprocess(empty, z.coerce.number().int().min(1).max(5).optional()), ratingValue: z.preprocess(empty, z.coerce.number().int().min(1).max(5).optional()),
  body: z.preprocess(empty, z.string().trim().max(1000).optional()),
});
export const DISPUTE_REASONS = ["The professional did not show up", "Poor quality of work", "Work not finished", "Unexpected charges", "Other"] as const;
export const disputeSchema = z.object({ bookingId: z.string().uuid(), reason: z.enum(DISPUTE_REASONS, { errorMap: () => ({ message: "Choose what went wrong" }) }), description: z.preprocess(empty, z.string().trim().max(2000).optional()) });
/** Preferred date and time become a Lagos-time start. The time of day is also kept in the description. */
export function preferredStart(date?: string, time?: string): string | null {
  if (!date) return null;
  const hour = time === "Afternoon" ? "13" : time === "Evening" ? "17" : "09";
  return `${date}T${hour}:00:00+01:00`;
}
