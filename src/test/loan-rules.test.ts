import { describe, expect, it } from "vitest";

import { allowedActions, validateLoanRequest } from "@/lib/loan-rules";

const to = (status: string, role: "owner" | "borrower") =>
  allowedActions(status, role).map((a) => a.to);

describe("loan rules", () => {
  it("lets only the owner approve or refuse a pending request", () => {
    expect(to("pending", "owner")).toEqual(["approved", "rejected"]);
    expect(to("pending", "borrower")).toEqual(["cancelled"]);
  });

  it("lets only the owner confirm the return of a lent book", () => {
    expect(to("approved", "owner")).toEqual(["returned"]);
    expect(to("approved", "borrower")).toEqual([]);
  });

  it("offers nothing once a loan is closed", () => {
    for (const status of ["rejected", "cancelled", "returned"]) {
      expect(to(status, "owner")).toEqual([]);
      expect(to(status, "borrower")).toEqual([]);
    }
  });

  it("requires how long, what for and the agreement to care for the book", () => {
    const ok = { days: 15, purpose: "Ler nas férias", agreed: true };
    expect(validateLoanRequest(ok)).toBeNull();
    expect(validateLoanRequest({ ...ok, agreed: false })).not.toBeNull();
    expect(validateLoanRequest({ ...ok, purpose: "   " })).not.toBeNull();
    expect(validateLoanRequest({ ...ok, days: 0 })).not.toBeNull();
    expect(validateLoanRequest({ ...ok, days: 366 })).not.toBeNull();
  });
});
