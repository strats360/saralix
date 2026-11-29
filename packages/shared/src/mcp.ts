import { z } from "zod";

/**
 * Saralix for AI tools (MCP). A person connects an AI assistant (Claude, ChatGPT, Cursor and
 * others) to Saralix with a personal access token. The assistant then works as that person:
 * it sees and does only what they could in the app, and a company admin can turn it off.
 */

/**
 * What a token may do, on top of the person's own permissions.
 * read: look things up. pay: also see salary and payslip amounts. write: take actions such as
 * applying for or approving leave.
 */
export const AI_TOKEN_SCOPES = ["read", "pay", "write"] as const;
export type AiTokenScope = (typeof AI_TOKEN_SCOPES)[number];
export const AI_TOKEN_SCOPE_LABEL: Record<AiTokenScope, string> = {
  read: "Look things up",
  pay: "See salary and payslip amounts",
  write: "Take actions (apply for, cancel and approve leave)",
};

/** Days a token lasts. Short lived on purpose: people make a new one when it runs out. */
export const AI_TOKEN_DAYS = [7, 30, 90] as const;
/** Live tokens one person may have in one company. */
export const AI_TOKEN_MAX = 10;
/** Tool calls one token may make. */
export const AI_TOKEN_RATE = { perMinute: 60, perDay: 2000 } as const;

export const aiTokenSchema = z.object({
  name: z.string().trim().min(2, "Name it after the tool, such as Claude on my laptop").max(60),
  scopes: z
    .array(z.enum(AI_TOKEN_SCOPES))
    .default(["read"])
    .transform((s) => [...new Set<AiTokenScope>(["read", ...s])]),
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30),
});

/** A company's rules for AI tools. Off unless an admin turns it on. */
export interface AiToolsPolicy {
  enabled: boolean;
  /** Whether tokens may take actions, or only look things up. */
  allowWrite: boolean;
  /** Whether tokens may see salary and payslip amounts. */
  allowPay: boolean;
}
export const aiToolsPolicySchema = z.object({ enabled: z.boolean(), allowWrite: z.boolean(), allowPay: z.boolean() });
export const readAiToolsPolicy = (settings: unknown): AiToolsPolicy => {
  const p = (settings as { aiTools?: Partial<AiToolsPolicy> } | null | undefined)?.aiTools;
  return { enabled: p?.enabled === true, allowWrite: p?.allowWrite === true, allowPay: p?.allowPay === true };
};

/** The scopes a token actually has today: what it was given, less what the company allows. */
export function effectiveScopes(scopes: readonly string[], policy: AiToolsPolicy): AiTokenScope[] {
  return AI_TOKEN_SCOPES.filter((s) => scopes.includes(s) && (s === "read" || (s === "write" ? policy.allowWrite : policy.allowPay)));
}

/** Tokens look like sxp_<id>.<secret>. */
export const AI_TOKEN_PATTERN = /^sxp_([0-9a-f-]{36})\.([A-Za-z0-9_-]{32,})$/;

/** MCP protocol versions this server speaks, newest first. */
export const MCP_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
export const pickProtocolVersion = (asked: unknown) => ((MCP_PROTOCOL_VERSIONS as readonly string[]).includes(String(asked)) ? String(asked) : MCP_PROTOCOL_VERSIONS[0]);

