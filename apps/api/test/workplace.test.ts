import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { todayLocal } from "@hrms/shared";
import { Client, env, login } from "./helpers";

const plus = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Expected delivery 70 days ahead; the leave can start 8 weeks before and lasts 26 weeks. */
const DELIVERY = plus(todayLocal(), 70);
const START = plus(DELIVERY, -56);
const END = plus(START, 181);
/** Leave that runs past 31 December is split into one request per year. */
const YEAR_END = `${START.slice(0, 4)}-12-31`;
const SPLIT = END > YEAR_END ? [[START, YEAR_END, "approved"], [`${Number(START.slice(0, 4)) + 1}-01-01`, END, "approved"]] : [[START, END, "approved"]];

const sql = postgres(env.DATABASE_URL!, { max: 1, onnotice: () => {} });
let kunal: Client;
let priyaId = "", kunalId = "", tid = "";
let profile: unknown;

beforeAll(async () => {
  kunal = await login("kunal.shah@strats360.com");
  [{ tid }] = (await sql`select tenant_id as tid from employees where work_email = 'kunal.shah@strats360.com'`) as any;
  // a woman with payroll history and no leave in the dates used below
  [{ id: priyaId, p: profile }] = (await sql`select e.id, e.country_profile as p from employees e
    where e.tenant_id = ${tid} and e.gender = 'female' and e.status = 'active'
      and exists (select 1 from payroll_items i where i.employee_id = e.id)
      and not exists (select 1 from leave_requests r where r.employee_id = e.id and r.status in ('pending','approved') and r.end_date >= ${START} and r.start_date <= ${plus(END, 1)})
    order by e.employee_code limit 1`) as any;
  [{ id: kunalId }] = (await sql`select id from employees where work_email = 'kunal.shah@strats360.com'`) as any;
});
afterAll(async () => {
  const types = (await sql`select id from leave_types where tenant_id = ${tid} and code in ('ML','MLE')`) as any[];
  for (const t of types) {
    await sql`delete from leave_requests where leave_type_id = ${t.id}`;
    await sql`delete from leave_balances where leave_type_id = ${t.id}`;
    await sql`delete from leave_types where id = ${t.id}`;
  }
  await sql`update employees set country_profile = ${profile === null ? null : sql.json(profile as any)} where id = ${priyaId}`;
  await sql.end();
});

describe("maternity benefit", () => {
  it("works out eligibility and pay from attendance and payroll", async () => {
    const r = await kunal.get(`/admin/compliance/workplace/maternity/${priyaId}?event=delivery&eventDate=${DELIVERY}&survivingChildren=0`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.daysWorkedLast12Months).toBeGreaterThanOrEqual(80);
    expect(r.body).toMatchObject({ eligible: true, weeks: 26, startDate: START, days: 182 });
    expect(r.body.averageDailyWage).toBeGreaterThan(0);
    expect((await kunal.get(`/admin/compliance/workplace/maternity/${kunalId}?event=delivery&eventDate=${DELIVERY}`)).status).toBe(400);
  });

  it("grants the leave, split at the year end when it crosses one", async () => {
    const g = await kunal.post(`/admin/compliance/workplace/maternity/${priyaId}`, { event: "delivery", eventDate: DELIVERY, survivingChildren: 0 });
    expect(g.status, JSON.stringify(g.body)).toBe(201);
    expect(g.body.requests).toHaveLength(SPLIT.length);
    const reqs = (await sql`select r.start_date::text as s, r.end_date::text as e, r.status, t.code from leave_requests r join leave_types t on t.id = r.leave_type_id where r.employee_id = ${priyaId} and t.code in ('ML','MLE') order by r.start_date`) as any[];
    expect(reqs.map((r) => [r.s, r.e, r.status])).toEqual(SPLIT);
  });
});

describe("night shifts and health checks", () => {
  it("lists women on night shifts without consent, and checks due from 40", async () => {
    const n = await kunal.get("/admin/compliance/workplace/night-shifts");
    expect(n.status).toBe(200);
    expect(n.body).toHaveProperty("missing");
    const h = await kunal.get("/admin/compliance/workplace/health-checks");
    expect(h.status).toBe(200);
    for (const r of h.body.rows) expect(r.age).toBeGreaterThanOrEqual(40);
  });
});
