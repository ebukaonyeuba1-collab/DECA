import { describe, expect, it } from "vitest";
import { CUSTOMER_NAV, customerActions, describeBookingEvent, disputeSchema, isActiveCustomerNav, nextActions, parseBookingGroup, preferredStart, progress, requestSchema, reviewSchema } from "./customer";

const u = "00000000-0000-4000-8000-000000000001";
describe("customer navigation and next actions", () => {
  it("covers overview, bookings, saved, messages and profile, with no bottom-bar dependency", () => {
    expect(CUSTOMER_NAV.map((n) => n.key)).toEqual(["overview", "bookings", "saved", "messages", "profile"]);
    expect(isActiveCustomerNav("/account/bookings/abc", "/account/bookings")).toBe(true);
    expect(isActiveCustomerNav("/account/bookings", "/account")).toBe(false);
  });
  it("lists only what needs attention", () => {
    expect(nextActions({})).toEqual([]);
    expect(nextActions({ quotes_to_review: 2, unreviewed: 1 }).map((a) => a.count)).toEqual([2, 1]);
  });
  it("falls back to active for unknown groups", () => { expect(parseBookingGroup("nope")).toBe("active"); expect(parseBookingGroup("completed")).toBe("completed"); });
});
describe("what a customer may do", () => {
  it("approves only a sent quote, confirms only when asked, reviews only completed jobs once", () => {
    expect(customerActions("awaiting_approval", { quoteStatus: "sent" }).approveOrReject).toBe(true);
    expect(customerActions("awaiting_approval", { quoteStatus: "draft" }).approveOrReject).toBe(false);
    expect(customerActions("in_progress", {}).confirmCompletion).toBe(false);
    expect(customerActions("awaiting_customer_confirmation", {}).confirmCompletion).toBe(true);
    expect(customerActions("completed", { hasReview: false }).review).toBe(true);
    expect(customerActions("completed", { hasReview: true }).review).toBe(false);
    expect(customerActions("scheduled", {}).review).toBe(false);
  });
  it("cannot cancel a finished or running job, and reports a problem once", () => {
    for (const s of ["in_progress", "completed", "cancelled", "disputed", "refunded"] as const) expect(customerActions(s, {}).cancel).toBe(false);
    for (const s of ["quotation_requested", "awaiting_approval", "confirmed", "scheduled"] as const) expect(customerActions(s, {}).cancel).toBe(true);
    expect(customerActions("completed", { hasDispute: true }).reportProblem).toBe(false);
    expect(customerActions("quotation_requested", {}).reportProblem).toBe(false);
  });
});
describe("progress and timeline wording", () => {
  it("places statuses on the bar; stopped jobs have no position", () => {
    expect(progress("quotation_requested").current).toBe(0); expect(progress("awaiting_approval").current).toBe(1); expect(progress("completed").current).toBe(5);
    expect(progress("cancelled").current).toBe(-1); expect(progress("disputed").current).toBe(-1);
  });
  it("describes events in plain language and keeps reasons", () => {
    expect(describeBookingEvent({ actor_role: "customer", to_status: "quotation_requested" })).toBe("You asked for a quotation");
    expect(describeBookingEvent({ actor_role: "professional", to_status: "cancelled", note: "Fully booked" })).toBe("The professional cancelled. Fully booked");
    expect(describeBookingEvent({ actor_role: "system", to_status: "awaiting_approval" })).toBe("Update: quotation is waiting for your decision");
  });
});
describe("customer forms", () => {
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  it("a request needs a title and a real description, and a date that is not in the past", () => {
    expect(requestSchema.safeParse({ professionalId: u, title: "Leaking tap", description: "The kitchen tap leaks all day", preferredDate: tomorrow, preferredTime: "Morning" }).success).toBe(true);
    expect(requestSchema.safeParse({ professionalId: u, title: "Hi", description: "short" }).success).toBe(false);
    expect(requestSchema.safeParse({ professionalId: u, title: "Leaking tap", description: "The kitchen tap leaks all day", preferredDate: "2001-01-01" }).success).toBe(false);
    expect(requestSchema.safeParse({ professionalId: "x", title: "Leaking tap", description: "The kitchen tap leaks all day" }).success).toBe(false);
  });
  it("reviews need 1 to 5 stars", () => {
    expect(reviewSchema.safeParse({ bookingId: u, ratingOverall: "5", body: "Great" }).success).toBe(true);
    for (const bad of ["0", "6", "", "abc"]) expect(reviewSchema.safeParse({ bookingId: u, ratingOverall: bad }).success).toBe(false);
  });
  it("problem reports use known reasons", () => {
    expect(disputeSchema.safeParse({ bookingId: u, reason: "Work not finished" }).success).toBe(true);
    expect(disputeSchema.safeParse({ bookingId: u, reason: "because" }).success).toBe(false);
  });
  it("turns a preferred date and time into a Lagos start", () => {
    expect(preferredStart("2026-12-01", "Afternoon")).toBe("2026-12-01T13:00:00+01:00"); expect(preferredStart("2026-12-01")).toBe("2026-12-01T09:00:00+01:00"); expect(preferredStart()).toBeNull();
  });
});
