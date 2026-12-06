/**
 * The months the demo payroll history covers: from the start of the financial year (April),
 * or further back so there are always at least `minMonths` months, up to last month.
 * Early in the year that reaches into the previous financial year, so features that look back
 * (maternity eligibility needs 80 worked days in the last 12 months) have history to read.
 */
export function demoPayrollMonths(today: string, minMonths = 6): string[] {
  const [ty, tm] = today.split("-").map(Number) as [number, number];
  const fyStart = Date.UTC(tm >= 4 ? ty : ty - 1, 3, 1);
  const thisMonth = Date.UTC(ty, tm - 1, 1);
  const back = Date.UTC(ty, tm - 1 - minMonths, 1);
  const months: string[] = [];
  for (let d = new Date(Math.min(fyStart, back)); d.getTime() < thisMonth; d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7));
  return months;
}
