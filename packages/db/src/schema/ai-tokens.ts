import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { tenantIdColumn as tenantId } from "./org";
import { user } from "./auth";
import { id, timestamps } from "./_helpers";

/**
 * Personal access tokens for AI tools (MCP). Each belongs to one person in one company and
 * works with that person's own permissions. Only a hash of the secret is kept.
 */
export const aiTokens = pgTable(
  "ai_tokens",
  {
    id: id(),
    tenantId: tenantId(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull(),
    tokenHint: text("token_hint").notNull(),
    scopes: text("scopes").array().notNull().default(["read"]),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    /** The AI tool that last connected, as it named itself (for the person's own reference). */
    lastClient: text("last_client"),
    /** Rate limiting: calls in the current minute and day. */
    minuteStart: timestamp("minute_start", { withTimezone: true }),
    minuteCount: integer("minute_count").notNull().default(0),
    dayStart: timestamp("day_start", { withTimezone: true }),
    dayCount: integer("day_count").notNull().default(0),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: text("revoked_by"),
    ...timestamps,
  },
  (t) => [index("ai_tokens_user_idx").on(t.tenantId, t.userId)],
);
