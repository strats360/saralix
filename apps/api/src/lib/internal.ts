import type { Session } from "../env";

/**
 * Internal requests made on someone's behalf (the MCP server calling the app's own endpoints).
 * The caller registers the person here under a random one-time key and sends it in a header;
 * loadSession swaps it for the session. The key only exists in this isolate's memory for the
 * length of one request, so it can't be guessed or replayed from outside.
 */
export const INTERNAL_HEADER = "x-saralix-internal";
const live = new Map<string, { session: Session; expires: number }>();

export function openInternal(session: Session) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const key = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  live.set(key, { session, expires: Date.now() + 60_000 });
  return { key, close: () => void live.delete(key) };
}

export function internalSession(key: string | undefined): Session | null {
  if (!key) return null;
  const hit = live.get(key);
  if (!hit) return null;
  if (hit.expires < Date.now()) {
    live.delete(key);
    return null;
  }
  return hit.session;
}
