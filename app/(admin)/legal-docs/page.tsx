"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Scale, RefreshCw, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LEGAL_DOCS, fmtDate, legalStatus, listLegalDocs, personName } from "@/lib/api/admin-legal";
import { LegalStatusChip } from "@/components/legal/legal-status-chip";
import type { LegalListRow } from "@/lib/types";

function timeAgo(iso?: string): string {
  if (!iso) return "-";
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 3600) return `${Math.max(0, Math.floor(secs / 60))}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
}

export default function LegalDocsPage() {
  const [rows, setRows] = useState<LegalListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRows(await listLegalDocs());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load legal documents");
    } finally {
      setLoading(false);
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount, same pattern as other admin pages
  useEffect(() => { load(); }, [load]);

  const docs = LEGAL_DOCS.map((d) => {
    const own = rows.filter((r) => r.slug === d.slug);
    const ar = own.find((r) => r.locale === "ar");
    const en = own.find((r) => r.locale === "en");
    // Publishing is per slug (both locales share one version number).
    const published = ar?.published ?? en?.published ?? null;
    const status = legalStatus(published, own.some((r) => r.hasDraft), own.some((r) => r.hasDraftChanges));
    const edited = own.map((r) => r.draftUpdatedAt).filter(Boolean).sort().pop();
    return { ...d, ar, en, published, status, edited };
  });

  return (
    <div className="space-y-5 pb-8">
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="h-1 w-full" style={{ background: "linear-gradient(90deg, #444882 0%, #00ACD3 60%, #24BFBF 100%)" }} />
        <div className="px-6 py-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl flex items-center justify-center shadow-sm" style={{ background: "linear-gradient(135deg, #444882, #00ACD3)" }}>
              <Scale className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">Legal Documents</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Terms, privacy and cookie text shown on the public website. Publishing updates both languages.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" className="h-9 gap-2 rounded-xl border-slate-200 text-slate-600 hover:bg-slate-50" onClick={load} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-100 p-3 text-sm text-red-600">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
          <button onClick={() => setError("")} className="ml-auto text-xs underline">dismiss</button>
          <button onClick={load} className="text-xs underline font-semibold">Retry</button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="border-slate-100 hover:bg-transparent bg-slate-50/50">
              <TableHead className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide">Document</TableHead>
              <TableHead className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide">Status</TableHead>
              <TableHead className="hidden md:table-cell text-[11px] text-slate-400 font-semibold uppercase tracking-wide">Languages</TableHead>
              <TableHead className="hidden md:table-cell text-[11px] text-slate-400 font-semibold uppercase tracking-wide">Last published</TableHead>
              <TableHead className="hidden md:table-cell text-[11px] text-slate-400 font-semibold uppercase tracking-wide">Draft edited</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i} className="border-slate-100">
                  {Array.from({ length: 6 }).map((_, j) => (
                    <TableCell key={j} className={j > 1 && j < 5 ? "hidden md:table-cell" : ""}><Skeleton className="h-4 w-full" /></TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-sm text-slate-400">
                  {error ? "Could not load documents." : "Legal documents are not set up yet. Contact a developer."}
                </TableCell>
              </TableRow>
            ) : (
              docs.map((d) => (
                <TableRow key={d.slug} className="border-slate-100 hover:bg-slate-50/50 transition-colors">
                  <TableCell>
                    <Link href={`/legal-docs/${d.slug}`} className="font-medium text-slate-900 hover:underline">{d.name}</Link>
                    <p className="text-xs text-slate-400 font-mono mt-0.5">{d.slug}</p>
                  </TableCell>
                  <TableCell><LegalStatusChip kind={d.status.kind} version={d.status.version} /></TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex gap-1.5">
                      {([["AR", d.ar], ["EN", d.en]] as const).map(([l, r]) => (
                        <Badge key={l} variant="outline"
                          className={r?.hasDraft ? "text-[10px] bg-slate-100 text-slate-700 border-slate-200" : "text-[10px] border-dashed text-slate-500"}>
                          {l}{r?.hasDraft ? "" : " empty"}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-sm text-slate-700">
                    {d.published ? (
                      <>
                        {fmtDate(d.published.publishedAt)}
                        {personName(d.published.publishedBy) && ` by ${personName(d.published.publishedBy)}`}
                        <p className="text-xs text-slate-400">Effective {fmtDate(d.published.effectiveDate, true)}</p>
                      </>
                    ) : "-"}
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-xs text-slate-400 tabular-nums">{timeAgo(d.edited)}</TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" className="h-8 rounded-xl" render={<Link href={`/legal-docs/${d.slug}`} />}>
                      Edit
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
