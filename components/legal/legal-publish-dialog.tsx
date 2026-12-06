"use client";

import { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import type { LegalLocale } from "@/lib/types";

// Today's calendar date in Saudi Arabia (YYYY-MM-DD).
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });

export function LegalPublishDialog({ open, onOpenChange, name, currentVersion, slug, blockers, onFix, onPublish }: {
  open: boolean; onOpenChange: (v: boolean) => void; name: string; slug: string;
  currentVersion: number | null;
  /** Locales whose title or body is empty. */
  blockers: { locale: LegalLocale; what: string }[];
  onFix: (l: LegalLocale) => void;
  onPublish: (o: { effectiveDate: string; changeNote: string }) => Promise<void>;
}) {
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const next = (currentVersion ?? 0) + 1;

  async function go() {
    setBusy(true); setError("");
    try {
      // Chosen KSA date as midnight UTC, so it renders as the same day everywhere.
      await onPublish({ effectiveDate: `${date}T00:00:00.000Z`, changeNote: note.trim() });
      setReviewed(false); setNote("");
    } catch (e) { setError(e instanceof Error ? e.message : "Publish failed"); }
    finally { setBusy(false); }
  }

  return (
    <AlertDialog open={open} onOpenChange={(v) => { if (!busy) onOpenChange(v); }}>
      <AlertDialogContent>
        {blockers.length > 0 ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Cannot publish yet</AlertDialogTitle>
              <AlertDialogDescription>Both languages need a title and body before publishing.</AlertDialogDescription>
            </AlertDialogHeader>
            <ul className="space-y-2 text-sm">
              {blockers.map((b) => (
                <li key={b.locale + b.what} className="flex items-center justify-between gap-2">
                  <span>{b.locale === "ar" ? "Arabic" : "English"} {b.what} is empty</span>
                  <Button variant="outline" size="sm" onClick={() => { onFix(b.locale); onOpenChange(false); }}>Fix</Button>
                </li>
              ))}
            </ul>
            <AlertDialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button></AlertDialogFooter>
          </>
        ) : (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Publish {name}?</AlertDialogTitle>
              <AlertDialogDescription className="sr-only">Publish the current draft in both languages.</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-4 text-sm">
              <p>
                New version: <span className="font-mono font-bold">{slug}.v{next}</span>
                {currentVersion ? <span className="text-slate-500"> (replaces v{currentVersion})</span> : null}
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="legal-eff" className="text-xs text-slate-500">Effective date</Label>
                <input id="legal-eff" type="date" value={date} onChange={(e) => setDate(e.target.value)}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm block" />
                <p className="text-xs text-slate-400">Shown on the public page. Publishing is still immediate.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="legal-note" className="text-xs text-slate-500">Change note (internal, optional)</Label>
                <Textarea id="legal-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className="rounded-xl" />
                <p className="text-xs text-slate-400 text-end">{note.length}/500</p>
              </div>
              <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <p>This goes live for both English and Arabic within about a minute. Published versions cannot be deleted or edited. You can only publish a newer version.</p>
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
                I have reviewed the Arabic and English text
              </label>
              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            </div>
            <AlertDialogFooter>
              <Button variant="outline" autoFocus disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button disabled={!reviewed || busy || !date} onClick={go} className="bg-[#0D2542] text-white hover:bg-[#081a30]">
                {busy ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Publishing...</> : `Publish v${next}`}
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
