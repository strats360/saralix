import { describe, expect, it } from "vitest";
import { demoPayrollMonths } from "../scripts/seed-months";

describe("demo payroll history", () => {
  it("covers the financial year so far, unchanged from October to March", () => {
    expect(demoPayrollMonths("2026-12-06")).toEqual(["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
    expect(demoPayrollMonths("2027-03-15")[0]).toBe("2026-04");
  });

  it("reaches into last financial year early in the year", () => {
    expect(demoPayrollMonths("2027-04-02")).toEqual(["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]);
    expect(demoPayrollMonths("2027-01-10")).toEqual(["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
  });

  it("always has at least six months, ending last month, for every month of the year", () => {
    for (let m = 1; m <= 12; m++) {
      const today = `2027-${String(m).padStart(2, "0")}-15`;
      const months = demoPayrollMonths(today);
      expect(months.length, today).toBeGreaterThanOrEqual(6);
      const last = new Date(Date.UTC(2027, m - 2, 1)).toISOString().slice(0, 7);
      expect(months.at(-1), today).toBe(last);
      // about 26 paid days a month: comfortably over the 80 days maternity benefit needs
      expect(months.length * 26, today).toBeGreaterThanOrEqual(80);
    }
  });
});
