import { Hono, type Context } from "hono";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { aiTokens, tenants, user } from "@hrms/db";
import { AI_TOKEN_MAX, aiTokenSchema, aiToolsPolicySchema, effectiveScopes, randomToken, readAiToolsPolicy, sha256Hex } from "@hrms/shared";
import type { AppEnv } from "../env";
import { requirePerm } from "../lib/context";
import { v } from "../lib/validate";
import { badRequest, notFound } from "../lib/errors";
import { audit } from "../lib/audit";

type Token = typeof aiTokens.$inferSelect;
const tid = (c: Context<AppEnv>) => c.get("tenant").tenantId;
const view = (t: Token) => ({ id: t.id, name: t.name, tokenHint: t.tokenHint, scopes: t.scopes, expiresAt: t.expiresAt, lastUsedAt: t.lastUsedAt, lastClient: t.lastClient, revokedAt: t.revokedAt, createdAt: t.createdAt, live: !t.revokedAt && t.expiresAt > new Date() });

async function policyOf(c: Context<AppEnv>) {
  const [t] = await c.get("db").select({ settings: tenants.settings }).from(tenants).where(eq(tenants.id, tid(c)));
  return readAiToolsPolicy(t?.settings);
}

/* ---------------- my own tokens ---------------- */

export const myAiTokenRoutes = new Hono<AppEnv>();

myAiTokenRoutes.get("/", async (c) => {
  const rows = await c.get("db").select().from(aiTokens).where(and(eq(aiTokens.tenantId, tid(c)), eq(aiTokens.userId, c.get("session")!.userId))).orderBy(desc(aiTokens.createdAt)).limit(50);
  return c.json({ endpoint: `${c.env.APP_URL}/api/mcp`, policy: await policyOf(c), rows: rows.map(view) });
});

/** The secret is shown once, here. */
myAiTokenRoutes.post("/", v("json", aiTokenSchema), async (c) => {
  if (c.get("tenant").readOnly) throw badRequest("Not in the support view");
  const b = c.req.valid("json");
  const policy = await policyOf(c);
  if (!policy.enabled) throw badRequest("Your company hasn't turned on AI tools. Ask an admin.");
  const allowed = effectiveScopes(b.scopes, policy);
  if (allowed.length !== b.scopes.length) throw badRequest("Your company doesn't allow that access for AI tools.");
  const db = c.get("db");
  const uid = c.get("session")!.userId;
  const [{ n }] = (await db.select({ n: sql<number>`count(*)::int` }).from(aiTokens).where(and(eq(aiTokens.tenantId, tid(c)), eq(aiTokens.userId, uid), isNull(aiTokens.revokedAt), gt(aiTokens.expiresAt, new Date())))) as [{ n: number }];
  if (n >= AI_TOKEN_MAX) throw badRequest(`You have ${AI_TOKEN_MAX} live tokens. Revoke one you no longer use first.`);
  const id = crypto.randomUUID();
  const secret = randomToken(32);
  const [t] = await db.insert(aiTokens).values({ id, tenantId: tid(c), userId: uid, name: b.name, scopes: b.scopes, tokenHash: await sha256Hex(secret), tokenHint: secret.slice(-4), expiresAt: new Date(Date.now() + b.days * 86_400_000) }).returning();
  await audit(c, { action: "ai_tools.token_create", entity: "ai_token", entityId: id, summary: `Made an AI tool token "${b.name}" (${b.scopes.join(", ")}, ${b.days} days)` });
  return c.json({ ...view(t!), token: `sxp_${id}.${secret}` }, 201);
});

myAiTokenRoutes.delete("/:id", async (c) => {
  const uid = c.get("session")!.userId;
  const [t] = await c.get("db").update(aiTokens).set({ revokedAt: new Date(), revokedBy: uid }).where(and(eq(aiTokens.id, c.req.param("id")), eq(aiTokens.tenantId, tid(c)), eq(aiTokens.userId, uid), isNull(aiTokens.revokedAt))).returning();
  if (!t) throw notFound("Token");
  await audit(c, { action: "ai_tools.token_revoke", entity: "ai_token", entityId: t.id, summary: `Revoked AI tool token "${t.name}"` });
  return c.json({ ok: true });
});

/* ---------------- company admins ---------------- */

export const aiToolsAdminRoutes = new Hono<AppEnv>();

aiToolsAdminRoutes.get("/", requirePerm("users", "view"), async (c) => {
  const rows = await c
    .get("db")
    .select({ t: aiTokens, person: user.name, email: user.email })
    .from(aiTokens)
    .innerJoin(user, eq(user.id, aiTokens.userId))
    .where(eq(aiTokens.tenantId, tid(c)))
    .orderBy(desc(aiTokens.createdAt))
    .limit(500);
  return c.json({ endpoint: `${c.env.APP_URL}/api/mcp`, policy: await policyOf(c), rows: rows.map((r) => ({ ...view(r.t), person: r.person, email: r.email })) });
});

aiToolsAdminRoutes.put("/policy", requirePerm("users", "configure"), v("json", aiToolsPolicySchema), async (c) => {
  const b = c.req.valid("json");
  await c.get("db").update(tenants).set({ settings: sql`${tenants.settings} || ${JSON.stringify({ aiTools: b })}::jsonb` }).where(eq(tenants.id, tid(c)));
  await audit(c, { action: "settings.ai_tools", entity: "tenant", entityId: tid(c), summary: !b.enabled ? "Turned off AI tools" : `AI tools on${b.allowWrite ? ", with actions" : ", look up only"}${b.allowPay ? ", with pay data" : ""}`, data: b });
  return c.json(b);
});

aiToolsAdminRoutes.delete("/tokens/:id", requirePerm("users", "configure"), async (c) => {
  const [t] = await c.get("db").update(aiTokens).set({ revokedAt: new Date(), revokedBy: c.get("session")!.userId }).where(and(eq(aiTokens.id, c.req.param("id")), eq(aiTokens.tenantId, tid(c)), isNull(aiTokens.revokedAt))).returning();
  if (!t) throw notFound("Token");
  await audit(c, { action: "ai_tools.token_revoke", entity: "ai_token", entityId: t.id, summary: `An admin revoked AI tool token "${t.name}"` });
  return c.json({ ok: true });
});
