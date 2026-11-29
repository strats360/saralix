import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import type { AiToolsPolicy } from "@hrms/shared";
import { api, errorMessage } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, TableCard } from "@/components/ui/card";
import { confirmAction } from "@/components/ui/confirm";
import { DataTable } from "@/components/ui/data-table";
import { Checkbox } from "@/components/ui/field";
import { Empty, ErrorState, Loading, Notice } from "@/components/ui/page";
import { Tag } from "@/components/ui/tag";
import { when, type AiToken } from "@/components/account/AiTools";

/** Settings → AI tools: whether people may connect AI assistants, what they may do, and every token. */
export default function AiTools() {
  const { has, can } = useSession();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["ai-tools-admin"], queryFn: () => api.get<{ endpoint: string; policy: AiToolsPolicy; rows: AiToken[] }>("/admin/ai-tools"), enabled: has("addon.work_tools") });
  const [p, setP] = useState<AiToolsPolicy | null>(null);
  const policy = p ?? q.data?.policy ?? null;
  const save = useMutation({ mutationFn: (b: AiToolsPolicy) => api.put("/admin/ai-tools/policy", b), onSuccess: () => (toast.success("Saved"), setP(null), qc.invalidateQueries({ queryKey: ["ai-tools-admin"] }), qc.invalidateQueries({ queryKey: ["ai-tokens"] })), onError: (e) => toast.error(errorMessage(e)) });
  const revoke = useMutation({ mutationFn: (t: AiToken) => api.del(`/admin/ai-tools/tokens/${t.id}`), onSuccess: () => (toast.success("Revoked"), qc.invalidateQueries({ queryKey: ["ai-tools-admin"] })), onError: (e) => toast.error(errorMessage(e)) });
  const columns = useMemo<ColumnDef<AiToken>[]>(
    () => [
      { id: "person", header: "Person", accessorKey: "person", cell: ({ row: { original: t } }) => <div><div className="font-medium">{t.person}</div><div className="text-muted text-[12px]">{t.email}</div></div> },
      { id: "name", header: "Token", accessorKey: "name", cell: ({ row: { original: t } }) => <div><div>{t.name} <span className="text-muted num">…{t.tokenHint}</span></div><div className="text-muted text-[12px]">{t.lastClient ?? "Not used yet"}</div></div> },
      { id: "scopes", header: "Access", cell: ({ row: { original: t } }) => <div className="flex flex-wrap gap-1">{t.scopes.map((s) => <Tag key={s} tone={s === "read" ? "neutral" : "warn"}>{s === "read" ? "Look up" : s === "write" ? "Actions" : "Pay"}</Tag>)}</div> },
      { id: "used", header: "Last used", accessorKey: "lastUsedAt", cell: ({ getValue }) => when(getValue<string | null>()) },
      { id: "state", header: "Status", cell: ({ row: { original: t } }) => (t.revokedAt ? <Tag tone="outline">Revoked</Tag> : t.live ? <Tag tone="ok">Live until {new Date(t.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</Tag> : <Tag tone="outline">Expired</Tag>) },
      { id: "act", header: "", cell: ({ row: { original: t } }) => (t.live && can("users", "configure") ? <Button size="sm" variant="ghost" onClick={async () => { if (await confirmAction({ title: `Revoke ${t.person}'s token "${t.name}"?`, body: "Their AI tool stops working straight away.", confirmLabel: "Revoke", danger: true })) revoke.mutate(t); }}>Revoke</Button> : null) },
    ],
    [can, revoke],
  );
  if (!has("addon.work_tools")) return <Card><Empty title="AI tools are part of the Sign in and work tools add-on" sub="Switch it on under Settings → Billing & invoices." /></Card>;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data || !policy) return <Loading />;
  const dirty = !!p && JSON.stringify(p) !== JSON.stringify(q.data.policy);
  const edit = can("users", "configure");
  return (
    <>
      <Card className="gap-3">
        <CardHeader title="AI tools" sub="People can connect AI assistants such as Claude to Saralix with their own token. The assistant works as that person, with their permissions, and every call is in the audit log." />
        <Checkbox checked={policy.enabled} disabled={!edit} onChange={(v) => setP({ ...policy, enabled: v, ...(v ? {} : { allowWrite: false, allowPay: false }) })} label="Let people connect AI tools" />
        <div className="ms-7 flex flex-col gap-2">
          <Checkbox checked={policy.allowWrite} disabled={!edit || !policy.enabled} onChange={(v) => setP({ ...policy, allowWrite: v })} label="Allow actions: applying for, cancelling and approving leave" />
          <Checkbox checked={policy.allowPay} disabled={!edit || !policy.enabled} onChange={(v) => setP({ ...policy, allowPay: v })} label="Allow salary and payslip amounts" />
        </div>
        <div className="text-muted text-[12.5px]">Changes apply to every token at once. Turning AI tools off stops them all straight away. Bank details, ID numbers, documents and personal contact details are never shared with AI tools.</div>
        {edit ? <div><Button variant="primary" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate(policy)}>Save</Button></div> : null}
        <Notice tone="sel">Server address for AI tools: <span className="font-mono">{q.data.endpoint}</span>. People make their own token under Sign-in and security.</Notice>
      </Card>
      <TableCard>
        <DataTable data={q.data.rows} columns={columns} getRowId={(r) => r.id} storageKey="ai-tokens" empty="Nobody has made a token yet." />
      </TableCard>
    </>
  );
}
