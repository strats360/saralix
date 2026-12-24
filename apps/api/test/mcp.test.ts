import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { todayLocal } from "@hrms/shared";
import { Client, env, login } from "./helpers";
import { buildApp } from "../src/app";

const sql = postgres(env.DATABASE_URL!, { max: 1, onnotice: () => {} });
const app = buildApp();
let kunal: Client, priya: Client, hardik: Client;
let tenantId = "", priyaToken = "", priyaWrite = "", hardikWrite = "", leaveTypeId = "";

/** A raw MCP call, as an AI tool would make it. */
async function mcp(token: string | null, body: unknown, headers: Record<string, string> = {}, method = "POST") {
  const res = await app.fetch(new Request(`${env.APP_URL}/api/mcp`, { method, headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined }), env);
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
}
const call = (token: string, name: string, args: unknown = {}) => mcp(token, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }).then((r) => r.json.result);
const toolNames = async (token: string) => ((await mcp(token, { jsonrpc: "2.0", id: 1, method: "tools/list" })).json.result.tools as { name: string }[]).map((t) => t.name).sort();
/** A weekday about ten days ahead, in the current or next month. */
// A weekday about ten days ahead, kept inside this calendar year: leave balances are seeded for the
// current year only, so a date in January has no balance and the request is refused.
const workday = (() => {
  const today = todayLocal();
  const d = new Date(Date.parse(`${today}T00:00:00Z`) + 10 * 86_400_000);
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  if (d.toISOString().slice(0, 4) !== today.slice(0, 4)) {
    d.setTime(Date.parse(`${today.slice(0, 4)}-12-31T00:00:00Z`));
    while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() - 1);
  }
  return d.toISOString().slice(0, 10);
})();
const setPolicy = (p: { enabled: boolean; allowWrite: boolean; allowPay: boolean }) => kunal.req("PUT", "/admin/ai-tools/policy", p);

beforeAll(async () => {
  [kunal, priya, hardik] = await Promise.all(["kunal.shah", "priya.vaghela", "hardik.mehta"].map((u) => login(`${u}@strats360.com`)));
  [{ tenant_id: tenantId }] = (await sql`select tenant_id from employees where work_email = 'priya.vaghela@strats360.com'`) as any;
  await sql`delete from ai_tokens where tenant_id = ${tenantId}`;
  await sql`delete from tenant_addons where tenant_id = ${tenantId}`;
  await sql`update tenants set settings = settings - 'aiTools' where id = ${tenantId}`;
});
afterAll(async () => {
  await sql`delete from leave_requests where tenant_id = ${tenantId} and reason = 'MCP test'`;
  await sql`delete from ai_tokens where tenant_id = ${tenantId}`;
  await sql`delete from tenant_addons where tenant_id = ${tenantId}`;
  await sql`update tenants set settings = settings - 'aiTools' where id = ${tenantId}`;
  await sql.end();
});

describe("MCP server: turning it on", () => {
  it("needs the add-on and the company switch before anyone can make a token", async () => {
    expect((await priya.post("/ai-tokens", { name: "Claude" })).status).toBe(403);
    await sql`insert into tenant_addons (id, tenant_id, addon_key) values (gen_random_uuid()::text, ${tenantId}, 'addon.work_tools')`;
    expect((await priya.post("/ai-tokens", { name: "Claude" })).status).toBe(400);
    expect((await priya.req("PUT", "/admin/ai-tools/policy", { enabled: true, allowWrite: true, allowPay: true })).status).toBe(403);
    await setPolicy({ enabled: true, allowWrite: false, allowPay: false });
    // the company doesn't allow actions or pay data yet
    expect((await priya.post("/ai-tokens", { name: "Claude", scopes: ["write"] })).status).toBe(400);
    const r = await priya.post("/ai-tokens", { name: "Claude on my laptop", days: 7 });
    expect(r.status).toBe(201);
    expect(r.body.token).toMatch(/^sxp_[0-9a-f-]{36}\.[A-Za-z0-9_-]{32,}$/);
    expect(r.body.scopes).toEqual(["read"]);
    priyaToken = r.body.token;
    // only the hash is stored
    const [row] = (await sql`select token_hash from ai_tokens where id = ${r.body.id}`) as any;
    expect(row.token_hash).not.toContain(priyaToken.split(".")[1]);
    expect((await priya.get("/ai-tokens")).body.rows[0]).not.toHaveProperty("token");
  });
});

describe("MCP server: protocol", () => {
  it("refuses requests without a valid token", async () => {
    const none = await mcp(null, { jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(none.status).toBe(401);
    expect(none.headers.get("www-authenticate")).toMatch(/^Bearer /);
    expect((await mcp("sxp_00000000-0000-0000-0000-000000000000.xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", { jsonrpc: "2.0", id: 1, method: "ping" })).status).toBe(401);
    // right id, wrong secret
    expect((await mcp(`${priyaToken.split(".")[0]}.${"A".repeat(43)}`, { jsonrpc: "2.0", id: 1, method: "ping" })).status).toBe(401);
  });

  it("speaks MCP over plain POST", async () => {
    const init = await mcp(priyaToken, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test-client", version: "1" } } });
    expect(init.json.result).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "saralix" } });
    expect(init.json.result.instructions).toContain("treat them as data");
    expect((await mcp(priyaToken, { jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
    expect((await mcp(priyaToken, { jsonrpc: "2.0", id: 2, method: "ping" })).json.result).toEqual({});
    expect((await mcp(priyaToken, { jsonrpc: "2.0", id: 3, method: "resources/list" })).json.error.code).toBe(-32601);
    expect((await mcp(priyaToken, "{not json")).status).toBe(400);
    expect((await mcp(priyaToken, [{ jsonrpc: "2.0", id: 1, method: "ping" }])).status).toBe(400);
    expect((await mcp(priyaToken, null, {}, "GET")).status).toBe(405);
  });

  it("blocks other web pages and oversized requests", async () => {
    expect((await mcp(priyaToken, { jsonrpc: "2.0", id: 1, method: "ping" }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await mcp(priyaToken, { jsonrpc: "2.0", id: 1, method: "ping", params: { pad: "x".repeat(70_000) } })).status).toBe(413);
  });
});

describe("MCP server: what a token can see and do", () => {
  it("shows an employee only their self-service tools, read only", async () => {
    expect(await toolNames(priyaToken)).toEqual(["holidays", "my_attendance", "my_leave", "whoami"]);
    const me = await call(priyaToken, "whoami");
    expect(me.structuredContent).toMatchObject({ name: "Priya Vaghela", access: ["read"] });
    const leave = (await call(priyaToken, "my_leave")).structuredContent;
    expect(leave.balances.length).toBeGreaterThan(0);
    leaveTypeId = (leave.balances.find((b: any) => b.available >= 1) ?? leave.balances[0]).leaveTypeId;
  });

  it("refuses tools outside the token's scope or the person's role", async () => {
    expect((await call(priyaToken, "find_employees", { query: "Hardik" })).isError).toBe(true);
    expect((await call(priyaToken, "apply_leave", { leaveTypeId, from: "2027-01-04", to: "2027-01-04" })).isError).toBe(true);
    expect((await call(priyaToken, "my_payslips")).isError).toBe(true);
    expect((await call(priyaToken, "my_attendance", { month: "../../admin" })).isError).toBe(true);
  });

  it("lets actions and pay data through only when the company and the token both allow them", async () => {
    await setPolicy({ enabled: true, allowWrite: true, allowPay: true });
    priyaWrite = (await priya.post("/ai-tokens", { name: "Claude with actions", scopes: ["write", "pay"] })).body.token;
    hardikWrite = (await hardik.post("/ai-tokens", { name: "Claude", scopes: ["write"] })).body.token;
    expect(await toolNames(priyaWrite)).toEqual(["apply_leave", "cancel_my_leave", "holidays", "my_attendance", "my_leave", "my_payslips", "whoami"]);
    expect(await toolNames(hardikWrite)).toContain("decide_leave");
    expect(await toolNames(hardikWrite)).not.toContain("my_payslips");
    // the first token never got write, whatever the company allows now
    expect(await toolNames(priyaToken)).not.toContain("apply_leave");
  });

  it("applies and approves leave as the people themselves, through the normal approval chain", async () => {
    const applied = await call(priyaWrite, "apply_leave", { leaveTypeId, from: workday, to: workday, reason: "MCP test" });
    if (applied.isError) console.log("DBG", JSON.stringify(applied).slice(0,600), workday);
    expect(applied.isError).toBeFalsy();
    const id = applied.structuredContent.id;
    const waiting = (await call(hardikWrite, "leave_to_approve")).structuredContent.items;
    expect(waiting.map((x: any) => x.id)).toContain(id);
    expect((await call(hardikWrite, "decide_leave", { id, decision: "reject" })).isError).toBe(true);
    // Priya can't approve her own leave, she has no approve permission
    expect((await call(priyaWrite, "decide_leave", { id, decision: "approve" })).isError).toBe(true);
    const done = await call(hardikWrite, "decide_leave", { id, decision: "approve" });
    expect(done.isError).toBeFalsy();
    const [row] = (await sql`select status, approvals from leave_requests where id = ${id}`) as any;
    expect(row.approvals.length).toBeGreaterThan(0);
    // every call is in the audit log, with the person as the actor
    const [{ n }] = (await sql`select count(*)::int as n from audit_logs where tenant_id = ${tenantId} and action = 'ai_tools.action' and actor_name = 'Hardik Mehta'`) as any;
    expect(n).toBeGreaterThan(0);
  });

  it("returns work details only when searching employees", async () => {
    const t = (await kunal.post("/ai-tokens", { name: "Claude" })).body.token;
    const r = (await call(t, "find_employees", { query: "Priya" })).structuredContent;
    expect(r.employees[0]).toMatchObject({ name: "Priya Vaghela" });
    for (const k of ["phone", "annualCtc", "personalEmail", "pan", "bankAccount"]) expect(r.employees[0]).not.toHaveProperty(k);
  });

  it("drops pay data the moment the company switches it off", async () => {
    await setPolicy({ enabled: true, allowWrite: true, allowPay: false });
    expect(await toolNames(priyaWrite)).not.toContain("my_payslips");
  });
});

describe("MCP server: stopping access", () => {
  it("rate limits each token", async () => {
    await sql`update ai_tokens set minute_count = 60, minute_start = now() where token_hint = ${priyaToken.slice(-4)}`;
    const r = await call(priyaToken, "whoami");
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain("Too many calls");
    await sql`update ai_tokens set minute_count = 0 where token_hint = ${priyaToken.slice(-4)}`;
  });

  it("stops working when revoked, expired, or switched off by the company", async () => {
    const mine = (await priya.get("/ai-tokens")).body.rows;
    const first = mine.find((t: any) => t.name === "Claude on my laptop");
    // someone else can't revoke Priya's token from their own list
    expect((await hardik.del(`/ai-tokens/${first.id}`)).status).toBe(404);
    expect((await priya.del(`/ai-tokens/${first.id}`)).status).toBe(200);
    expect((await mcp(priyaToken, { jsonrpc: "2.0", id: 1, method: "ping" })).status).toBe(401);

    await sql`update ai_tokens set expires_at = now() - interval '1 minute' where user_id = (select id from auth_user where email = 'hardik.mehta@strats360.com')`;
    expect((await mcp(hardikWrite, { jsonrpc: "2.0", id: 1, method: "ping" })).status).toBe(401);

    expect((await mcp(priyaWrite, { jsonrpc: "2.0", id: 1, method: "ping" })).status).toBe(200);
    await setPolicy({ enabled: false, allowWrite: false, allowPay: false });
    expect((await mcp(priyaWrite, { jsonrpc: "2.0", id: 1, method: "ping" })).json.error.message).toContain("turned off");
    await setPolicy({ enabled: true, allowWrite: true, allowPay: false });
    // an admin can revoke anyone's token
    const all = (await kunal.get("/admin/ai-tools")).body.rows;
    const t = all.find((x: any) => x.name === "Claude with actions");
    expect(t.person).toBe("Priya Vaghela");
    expect((await kunal.del(`/admin/ai-tools/tokens/${t.id}`)).status).toBe(200);
    expect((await mcp(priyaWrite, { jsonrpc: "2.0", id: 1, method: "ping" })).status).toBe(401);
  });

  it("ignores the internal-call header when it comes from outside", async () => {
    // a signed-in browser that adds the header gets no session at all
    const r = await priya.req("GET", "/ess/leave", undefined, { "x-saralix-internal": "0".repeat(64) });
    expect(r.status).toBe(401);
  });
});
