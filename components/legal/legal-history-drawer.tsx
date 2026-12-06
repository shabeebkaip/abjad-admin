"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDate, getLegalHistory, getLegalVersion, personName, restoreLegalVersion } from "@/lib/api/admin-legal";
import type { LegalHistoryItem, LegalLocale, LegalSlug, LegalVersionDetail } from "@/lib/types";

export function LegalHistoryDrawer({ open, onOpenChange, slug, refreshKey, onRestored }: {
  open: boolean; onOpenChange: (v: boolean) => void; slug: LegalSlug;
  /** bump to refetch (e.g. after publish) */
  refreshKey: number;
  onRestored: (label: string) => void;
}) {
  const [items, setItems] = useState<LegalHistoryItem[] | null>(null);
  const [error, setError] = useState("");
  const [viewing, setViewing] = useState<LegalVersionDetail | null>(null);
  const [viewLocale, setViewLocale] = useState<LegalLocale>("en");
  const [viewBusy, setViewBusy] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<LegalHistoryItem | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreErr, setRestoreErr] = useState("");

  const load = useCallback(async () => {
    setItems(null); setError("");
    try { setItems(await getLegalHistory(slug)); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to load history"); }
  }, [slug]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch when drawer opens
  useEffect(() => { if (open) load(); }, [open, refreshKey, load]);

  async function view(n: number) {
    setViewBusy(n); setError("");
    try { setViewing(await getLegalVersion(slug, n)); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed to load version"); }
    finally { setViewBusy(null); }
  }
  async function restore() {
    if (!confirm) return;
    setRestoring(true); setRestoreErr("");
    try {
      const r = await restoreLegalVersion(slug, confirm.versionNumber);
      setConfirm(null); onOpenChange(false); onRestored(r.restoredFrom ?? confirm.label);
    } catch (e) { setRestoreErr(e instanceof Error ? e.message : "Restore failed"); }
    finally { setRestoring(false); }
  }

  const snap = viewing?.[viewLocale];
  return (
    <>
      <Sheet open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setViewing(null); }}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader><SheetTitle>Version history</SheetTitle></SheetHeader>
          <div className="px-4 pb-8 space-y-3">
            {error && (
              <div role="alert" className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-100 p-3 text-sm text-red-600">
                <AlertCircle className="h-4 w-4 shrink-0" /> {error}
                <Button variant="outline" size="sm" className="ml-auto" onClick={load}>Retry</Button>
              </div>
            )}
            {viewing && snap ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setViewing(null)}><ArrowLeft className="h-3.5 w-3.5" /> Back</Button>
                  <div role="group" aria-label="Language" className="flex gap-1">
                    {(["en", "ar"] as const).map((l) => (
                      <Button key={l} size="sm" variant={viewLocale === l ? "default" : "outline"} aria-pressed={viewLocale === l}
                        onClick={() => setViewLocale(l)}>{l.toUpperCase()}</Button>
                    ))}
                  </div>
                </div>
                <p className="rounded-xl bg-slate-100 p-2 text-xs text-slate-700">Version {viewing.versionNumber}, read-only</p>
                <div dir={snap.dir} lang={viewLocale}>
                  <h2 className="text-xl font-extrabold text-gray-950 mb-4">{snap.title}</h2>
                  <article className="legal-prose" dangerouslySetInnerHTML={{ __html: snap.html }} />
                </div>
              </div>
            ) : items === null && !error ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)
            ) : items && items.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">No versions yet. Published versions appear here.</p>
            ) : (
              items?.map((h, i) => (
                <div key={h.versionNumber} className="rounded-xl border border-slate-100 p-3 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">v{h.versionNumber}</span>
                    {i === 0 && <Badge variant="outline" className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200">Live</Badge>}
                  </div>
                  <p className="text-xs text-slate-500">Effective {fmtDate(h.effectiveDate, true)}</p>
                  <p className="text-xs text-slate-500">Published {fmtDate(h.publishedAt)}{personName(h.publishedBy) && ` by ${personName(h.publishedBy)}`}</p>
                  {h.changeNote && <p className="text-sm text-slate-700 line-clamp-2">{h.changeNote}</p>}
                  <div className="flex gap-2 pt-1">
                    <Button variant="outline" size="sm" disabled={viewBusy === h.versionNumber} onClick={() => view(h.versionNumber)}>
                      {viewBusy === h.versionNumber && <Loader2 className="h-3 w-3 animate-spin" />} View
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => { setRestoreErr(""); setConfirm(h); }}>Restore to draft</Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={!!confirm} onOpenChange={(v) => { if (!v && !restoring) setConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore v{confirm?.versionNumber} into the draft?</AlertDialogTitle>
            <AlertDialogDescription>
              This replaces the current draft in both languages. It does not publish anything. You must publish to make it live. Unsaved edits will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {restoreErr && <p role="alert" className="text-sm text-red-600">{restoreErr}</p>}
          <AlertDialogFooter>
            <Button variant="outline" autoFocus disabled={restoring} onClick={() => setConfirm(null)}>Cancel</Button>
            <Button disabled={restoring} onClick={restore} className="bg-[#0D2542] text-white hover:bg-[#081a30]">
              {restoring ? "Replacing..." : "Replace draft"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
