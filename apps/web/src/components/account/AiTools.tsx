import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bot, Copy } from "lucide-react";
import { AI_TOKEN_DAYS, AI_TOKEN_SCOPE_LABEL, type AiTokenScope, type AiToolsPolicy } from "@hrms/shared";
import { api, errorMessage } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { confirmAction } from "@/components/ui/confirm";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import { PillTabs } from "@/components/ui/tabs";
import { Tag } from "@/components/ui/tag";

export interface AiToken { id: string; name: string; tokenHint: string; scopes: AiTokenScope[]; expiresAt: string; lastUsedAt: string | null; lastClient: string | null; revokedAt: string | null; createdAt: string; live: boolean; person?: string; email?: string }
const copy = (s: string) => navigator.clipboard?.writeText(s).then(() => toast.success("Copied"), () => {});
export const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "Never");

/** Account → AI tools: connect Claude or another AI assistant to Saralix with a personal token. */
export function MyAiToolsCard() {
  const { has } = useSession();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["ai-tokens"], queryFn: () => api.get<{ endpoint: string; policy: AiToolsPolicy; rows: AiToken[] }>("/ai-tokens"), enabled: has("addon.work_tools") });
  const [making, setMaking] = useState(false);
  const [f, setF] = useState({ name: "", write: false, pay: false, days: 30 as (typeof AI_TOKEN_DAYS)[number] });
  const [made, setMade] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => api.post<AiToken & { token: string }>("/ai-tokens", { name: f.name, days: f.days, scopes: ["read", ...(f.write ? ["write"] : []), ...(f.pay ? ["pay"] : [])] }),
    onSuccess: (r) => (setMaking(false), setMade(r.token), setF({ name: "", write: false, pay: false, days: 30 }), qc.invalidateQueries({ queryKey: ["ai-tokens"] })),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const revoke = useMutation({ mutationFn: (t: AiToken) => api.del(`/ai-tokens/${t.id}`), onSuccess: () => (toast.success("Revoked. It stopped working straight away."), qc.invalidateQueries({ queryKey: ["ai-tokens"] })), onError: (e) => toast.error(errorMessage(e)) });
  if (!has("addon.work_tools") || !q.data) return null;
  const { policy, endpoint } = q.data;
  const live = q.data.rows.filter((t) => t.live);
  return (
    <Card className="gap-3">
      <CardHeader icon={<Bot size={18} />} title="AI tools" sub="Let an AI assistant such as Claude look things up and help you in Saralix, as you." actions={policy.enabled ? <Button onClick={() => setMaking(true)}>New token</Button> : null} />
      {!policy.enabled ? <Notice tone="sel">Your company hasn't turned on AI tools. An admin can switch them on under Settings → AI tools.</Notice> : (
        <div className="text-muted text-[13px]">
          The assistant sees and does only what you can in Saralix, nothing more. Keep tokens private, like a password. Anyone with one can act as you until it expires or you revoke it.
        </div>
      )}
      {live.length ? (
        <div className="flex flex-col divide-y divide-[var(--color-divider)]">
          {live.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-2 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium">{t.name} <span className="text-muted num font-normal">…{t.tokenHint}</span></div>
                <div className="text-muted text-[12px]">Expires {when(t.expiresAt)} · last used {when(t.lastUsedAt)}{t.lastClient ? ` by ${t.lastClient}` : ""}</div>
              </div>
              {t.scopes.map((s) => <Tag key={s} tone={s === "read" ? "neutral" : "warn"}>{s === "read" ? "Look up" : s === "write" ? "Actions" : "Pay"}</Tag>)}
              <Button size="sm" variant="ghost" onClick={async () => { if (await confirmAction({ title: `Revoke "${t.name}"?`, body: "Any AI tool using it stops working straight away.", confirmLabel: "Revoke", danger: true })) revoke.mutate(t); }}>Revoke</Button>
            </div>
          ))}
        </div>
      ) : null}
      <Dialog open={making} onOpenChange={setMaking} title="New AI tool token" footer={<><Button onClick={() => setMaking(false)}>Cancel</Button><Button variant="primary" disabled={f.name.trim().length < 2} loading={create.isPending} onClick={() => create.mutate()}>Make token</Button></>}>
        <div className="flex flex-col gap-3">
          <Field label="Name" hint="So you can tell your tokens apart."><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Claude on my laptop" maxLength={60} /></Field>
          <div className="flex flex-col gap-2">
            <div className="text-[13px] font-medium">What it can do</div>
            <Checkbox checked disabled onChange={() => {}} label={AI_TOKEN_SCOPE_LABEL.read} />
            {policy.allowWrite ? <Checkbox checked={f.write} onChange={(v) => setF({ ...f, write: v })} label={AI_TOKEN_SCOPE_LABEL.write} /> : null}
            {policy.allowPay ? <Checkbox checked={f.pay} onChange={(v) => setF({ ...f, pay: v })} label={AI_TOKEN_SCOPE_LABEL.pay} /> : null}
            <div className="text-muted text-[12px]">Only give it what you need. You can always make another token.</div>
          </div>
          <Field label="Expires after"><Select value={String(f.days)} onChange={(e) => setF({ ...f, days: Number(e.target.value) as (typeof AI_TOKEN_DAYS)[number] })}>{AI_TOKEN_DAYS.map((d) => <option key={d} value={d}>{d} days</option>)}</Select></Field>
        </div>
      </Dialog>
      <Dialog open={!!made} onOpenChange={(o) => !o && setMade(null)} title="Your token" description="Copy it now. For your safety we can't show it again." width={600} footer={<Button variant="primary" onClick={() => setMade(null)}>Done</Button>}>
        {made ? <Connect token={made} endpoint={endpoint} /> : null}
      </Dialog>
    </Card>
  );
}

/** How to add Saralix to common AI tools. */
function Connect({ token, endpoint }: { token: string; endpoint: string }) {
  const [tab, setTab] = useState<"code" | "desktop" | "other">("code");
  const code = `claude mcp add --transport http saralix ${endpoint} --header "Authorization: Bearer ${token}"`;
  const json = JSON.stringify({ mcpServers: { saralix: { command: "npx", args: ["-y", "mcp-remote", endpoint, "--header", "Authorization:${SARALIX_TOKEN}"], env: { SARALIX_TOKEN: `Bearer ${token}` } } } }, null, 2);
  const Block = ({ text }: { text: string }) => (
    <div className="relative">
      <pre className="m-0 max-h-[220px] overflow-auto whitespace-pre-wrap break-all rounded-[var(--radius-md)] bg-[var(--tint-1)] p-3 pe-12 font-mono text-[12px]">{text}</pre>
      <Button size="sm" className="absolute end-2 top-2" aria-label="Copy" onClick={() => copy(text)}><Copy size={14} /></Button>
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      <Block text={token} />
      <PillTabs value={tab} onChange={setTab} tabs={[{ value: "code", label: "Claude Code" }, { value: "desktop", label: "Claude Desktop" }, { value: "other", label: "Other tools" }]} />
      {tab === "code" ? (
        <><div className="text-[13px]">Run this in a terminal:</div><Block text={code} /></>
      ) : tab === "desktop" ? (
        <><div className="text-[13px]">In Claude Desktop, open Settings → Developer → Edit Config, add this to the file, then restart Claude:</div><Block text={json} /></>
      ) : (
        <div className="flex flex-col gap-2 text-[13px]">
          <div>Any AI tool that supports remote MCP servers over HTTP with a custom header:</div>
          <Block text={`URL: ${endpoint}\nHeader: Authorization: Bearer ${token}`} />
        </div>
      )}
    </div>
  );
}
