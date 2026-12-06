"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle, AlignLeft, AlignRight, Check, ChevronLeft, Eye, History, Loader2, Save, Send,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  LEGAL_DOCS, fmtDate, getLegalDoc, isHtmlEmpty, legalName, legalStatus, personName,
  publishLegalDoc, saveLegalDraft,
} from "@/lib/api/admin-legal";
import { LegalEditor } from "@/components/legal/legal-editor";
import { LegalStatusChip } from "@/components/legal/legal-status-chip";
import { LegalPreviewSheet } from "@/components/legal/legal-preview-sheet";
import { LegalPublishDialog } from "@/components/legal/legal-publish-dialog";
import { LegalHistoryDrawer } from "@/components/legal/legal-history-drawer";
import type { LegalDir, LegalDocDetail, LegalLocale, LegalSlug } from "@/lib/types";

const LOCALES: LegalLocale[] = ["en", "ar"];
const LOCALE_NAME: Record<LegalLocale, string> = { en: "English", ar: "Arabic (العربية)" };
const AUTOSAVE_MS = 3000;
const RETRY_MS = [5000, 15000, 30000];

type Vals = Record<LegalLocale, { title: string; html: string; dir: LegalDir }>;
type Flags = Record<LegalLocale, boolean>;
type SaveState = "clean" | "dirty" | "saving" | "saved" | "failed";

const fromDetail = (d: LegalDocDetail): Vals => ({
  en: { title: d.en.draft.title ?? "", html: d.en.draft.html ?? "", dir: d.en.draft.dir ?? "ltr" },
  ar: { title: d.ar.draft.title ?? "", html: d.ar.draft.html ?? "", dir: d.ar.draft.dir ?? "rtl" },
});

export default function LegalEditorPage() {
  const { slug: rawSlug } = useParams<{ slug: string }>();
  const router = useRouter();
  const known = LEGAL_DOCS.some((d) => d.slug === rawSlug);
  const slug = rawSlug as LegalSlug;
  const name = legalName(slug);

  const [detail, setDetail] = useState<LegalDocDetail | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(known);
  const [vals, setVals] = useState<Vals | null>(null);
  const valsRef = useRef<Vals | null>(null);
  const [dirty, setDirty] = useState<Flags>({ en: false, ar: false });
  const dirtyRef = useRef<Flags>({ en: false, ar: false });
  const rev = useRef<Record<LegalLocale, number>>({ en: 0, ar: 0 });
  const [touched, setTouched] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [tab, setTab] = useState<LegalLocale>("en");
  const [save, setSave] = useState<SaveState>("clean");
  const [saveMsg, setSaveMsg] = useState("");
  const [savedAt, setSavedAt] = useState<string>("");
  const [words, setWords] = useState<Record<LegalLocale, number>>({ en: 0, ar: 0 });
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const [leaveHref, setLeaveHref] = useState<string | null>(null);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retries = useRef(0);
  const inflight = useRef<Promise<boolean> | null>(null);
  const saveRef = useRef<() => Promise<boolean>>(async () => true);

  const applyDetail = useCallback((d: LegalDocDetail) => {
    const v = fromDetail(d);
    valsRef.current = v; setVals(v);
    dirtyRef.current = { en: false, ar: false }; setDirty({ en: false, ar: false });
    setSave("clean"); setTouched(false);
    setEditorKey((k) => k + 1);
    setDetail(d);
  }, []);

  const load = useCallback(async () => {
    if (!known) return;
    setLoading(true); setLoadErr("");
    try { applyDetail(await getLegalDoc(slug)); }
    catch (e) { setLoadErr(e instanceof Error ? e.message : "Failed to load document"); }
    finally { setLoading(false); }
  }, [known, slug, applyDetail]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount, same pattern as other admin pages
  useEffect(() => { load(); }, [load]);

  const anyDirty = dirty.en || dirty.ar;

  const runSave = useCallback(async (): Promise<boolean> => {
    const locs = LOCALES.filter((l) => dirtyRef.current[l]);
    if (!locs.length || !valsRef.current) return true;
    setSave("saving");
    try {
      for (const l of locs) {
        const v = valsRef.current[l];
        if (!v.title.trim()) throw new Error(`Add a page title (${LOCALE_NAME[l]}) to save`);
        const sent = rev.current[l];
        const r = await saveLegalDraft(slug, l, { title: v.title.trim(), html: v.html, dir: v.dir });
        if (rev.current[l] === sent) dirtyRef.current[l] = false;
        setSavedAt(r.updatedAt);
      }
      setDirty({ ...dirtyRef.current });
      retries.current = 0;
      const still = LOCALES.some((l) => dirtyRef.current[l]);
      setSave(still ? "dirty" : "saved");
      if (still) timer.current = setTimeout(() => saveRef.current(), AUTOSAVE_MS);
      return true;
    } catch (e) {
      setSaveMsg(e instanceof Error ? e.message : "");
      setSave("failed");
      const wait = RETRY_MS[Math.min(retries.current++, RETRY_MS.length - 1)];
      timer.current = setTimeout(() => saveRef.current(), wait);
      return false;
    }
  }, [slug]);

  // A save requested while one is in flight waits for it, then saves whatever is
  // still dirty (so publish never fails just because an autosave was mid-request).
  const saveAll = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    while (inflight.current) await inflight.current;
    const p = runSave();
    inflight.current = p;
    try { return await p; } finally { if (inflight.current === p) inflight.current = null; }
  }, [runSave]);

  useEffect(() => { saveRef.current = saveAll; }, [saveAll]);

  const markDirty = useCallback((l: LegalLocale) => {
    rev.current[l]++;
    dirtyRef.current[l] = true;
    setDirty({ ...dirtyRef.current });
    setTouched(true);
    setSave((s) => (s === "saving" || s === "failed" ? s : "dirty"));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => saveRef.current(), AUTOSAVE_MS);
  }, []);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function patch(l: LegalLocale, p: Partial<Vals[LegalLocale]>) {
    if (!valsRef.current) return;
    valsRef.current = { ...valsRef.current, [l]: { ...valsRef.current[l], ...p } };
    setVals(valsRef.current);
    markDirty(l);
  }

  // Ctrl/Cmd+S saves the draft.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveAll(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [saveAll]);

  // Unsaved-changes guard: browser unload + in-app link clicks (sidebar, back link).
  useEffect(() => {
    if (!anyDirty && save !== "failed") return;
    const before = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      e.preventDefault(); e.stopPropagation();
      setLeaveHref(url.pathname + url.search);
    };
    window.addEventListener("beforeunload", before);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", before);
      document.removeEventListener("click", click, true);
    };
  }, [anyDirty, save]);

  const published = detail ? (detail.en.published ?? detail.ar.published) : null;
  const differsFromPublished = detail
    ? LOCALES.some((l) => {
        const p = detail[l].published, d = detail[l].draft;
        return !!p && (p.html !== d.html || p.title !== d.title || p.dir !== d.dir);
      })
    : false;
  const hasDraft = !!vals && LOCALES.some((l) => vals[l].title || !isHtmlEmpty(vals[l].html));
  const status = legalStatus(published, hasDraft, touched || differsFromPublished);

  const blockers = vals
    ? LOCALES.flatMap((l) => [
        ...(vals[l].title.trim() ? [] : [{ locale: l, what: "title" }]),
        ...(isHtmlEmpty(vals[l].html) ? [{ locale: l, what: "text" }] : []),
      ])
    : [];

  async function doPublish(o: { effectiveDate: string; changeNote: string }) {
    if (!(await saveAll())) throw new Error("The draft could not be saved. Fix that and try again.");
    const r = await publishLegalDoc(slug, {
      effectiveDate: o.effectiveDate, ...(o.changeNote ? { changeNote: o.changeNote } : {}),
    });
    setPublishOpen(false);
    setNotice({ ok: true, text: `Published ${r.label}. Live within about a minute.` });
    setHistoryKey((k) => k + 1);
    // Refresh meta only; keep the editors (and cursor) untouched.
    try { const d = await getLegalDoc(slug); setDetail(d); setTouched(false); } catch { /* chip refreshes on reload */ }
  }

  function leave(href: string) { dirtyRef.current = { en: false, ar: false }; setDirty({ en: false, ar: false }); setSave("clean"); setLeaveHref(null); router.push(href); }

  if (!known)
    return (
      <div className="space-y-3 py-12 text-center">
        <h1 className="text-xl font-bold text-slate-900">Document not found</h1>
        <Link href="/legal-docs" className="text-sm underline">Back to Legal Documents</Link>
      </div>
    );

  const indicator =
    save === "saving" ? <><Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> Saving...</>
    : save === "dirty" ? <><span className="h-2 w-2 rounded-full bg-amber-500" /> <span className="text-amber-700">Unsaved changes</span></>
    : save === "failed" ? <><AlertCircle className="h-3.5 w-3.5" /> <span>{saveMsg || "Could not save. Retrying..."}</span>
        <button type="button" className="underline" onClick={() => { retries.current = 0; saveAll(); }}>Retry now</button></>
    : save === "saved" ? <><Check className="h-3.5 w-3.5" /> <span className="text-emerald-700">Draft saved {new Date(savedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span></>
    : <><Check className="h-3.5 w-3.5" /> All changes saved</>;

  const lastSaver = detail ? personName(detail[tab].draft.updatedBy) : "";
  const lastAt = savedAt || detail?.[tab].draft.updatedAt;

  return (
    <div className="space-y-5 pb-8 max-w-5xl mx-auto">
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="h-1 w-full" style={{ background: "linear-gradient(90deg, #444882 0%, #00ACD3 60%, #24BFBF 100%)" }} />
        <div className="px-6 py-5 space-y-3">
          <Link href="/legal-docs" className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
            <ChevronLeft className="h-3.5 w-3.5" /> Legal Documents
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">{name}</h1>
            {detail && <LegalStatusChip kind={status.kind} version={status.version} />}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p aria-live="polite" role="status"
              className={`inline-flex items-center gap-1.5 text-xs ${save === "failed" ? "text-red-600" : "text-slate-500"}`}>
              {vals && indicator}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" size="sm" className="h-9 rounded-xl" onClick={() => setHistoryOpen(true)}>
                <History className="h-3.5 w-3.5" /> History
              </Button>
              <Button variant="outline" size="sm" className="h-9 rounded-xl" disabled={!vals || !anyDirty || save === "saving"} onClick={() => saveAll()}>
                <Save className="h-3.5 w-3.5" /> Save draft
              </Button>
              <Button variant="outline" size="sm" className="h-9 rounded-xl" disabled={!vals} onClick={() => setPreviewOpen(true)}>
                <Eye className="h-3.5 w-3.5" /> Preview
              </Button>
              <Button size="sm" className="h-9 rounded-xl bg-[#0D2542] text-white hover:bg-[#081a30] max-sm:w-full" disabled={!vals} onClick={() => setPublishOpen(true)}>
                <Send className="h-3.5 w-3.5" /> Publish
              </Button>
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div role="status" className={`flex items-center gap-2 rounded-xl p-3 text-sm ${notice.ok ? "bg-emerald-50 border border-emerald-100 text-emerald-700" : "bg-amber-50 border border-amber-200 text-amber-800"}`}>
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice.text}
          <button onClick={() => setNotice(null)} className="ml-auto text-xs underline">dismiss</button>
        </div>
      )}

      {loadErr && (
        <div role="alert" className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-100 p-3 text-sm text-red-600">
          <AlertCircle className="h-4 w-4 shrink-0" /> {loadErr}
          <Button variant="outline" size="sm" className="ml-auto" onClick={load}>Retry</Button>
        </div>
      )}

      {loading && (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <div className="space-y-2 rounded-xl border border-slate-100 bg-white p-8">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-4 w-full" />)}
          </div>
        </div>
      )}

      {vals && !loadErr && (
        <>
          <div role="tablist" aria-label="Language" className="flex gap-1">
            {LOCALES.map((l) => {
              const empty = !vals[l].title.trim() || isHtmlEmpty(vals[l].html);
              return (
                <button key={l} type="button" role="tab" id={`tab-${l}`} aria-selected={tab === l} aria-controls={`panel-${l}`}
                  tabIndex={tab === l ? 0 : -1}
                  onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { const o = tab === "en" ? "ar" : "en"; setTab(o); document.getElementById(`tab-${o}`)?.focus(); } }}
                  onClick={() => setTab(l)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium border focus-visible:ring-2 focus-visible:ring-[#0D2542] outline-none ${tab === l ? "bg-white border-slate-200 text-slate-900 shadow-sm" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
                  {LOCALE_NAME[l]}
                  {dirty[l] && <><span className="h-2 w-2 rounded-full bg-amber-500" /><span className="sr-only">unsaved changes</span></>}
                  {empty && <><AlertCircle className="h-3.5 w-3.5 text-red-600" /><span className="sr-only">empty, blocks publishing</span></>}
                </button>
              );
            })}
          </div>

          {LOCALES.map((l) => (
            <div key={l} role="tabpanel" id={`panel-${l}`} aria-labelledby={`tab-${l}`} hidden={tab !== l} className="space-y-5">
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-wrap items-end gap-5">
                <div className="flex-1 min-w-64 space-y-1.5">
                  <Label htmlFor={`title-${l}`} className="text-xs text-slate-500">Page title</Label>
                  <Input id={`title-${l}`} maxLength={200} value={vals[l].title} dir={vals[l].dir}
                    onChange={(e) => patch(l, { title: e.target.value })} className="h-9 rounded-xl bg-slate-50 border-slate-200" />
                </div>
                <div className="space-y-1.5">
                  <span id={`dir-${l}`} className="text-xs text-slate-500 block">Direction</span>
                  <div role="group" aria-labelledby={`dir-${l}`} className="inline-flex gap-1">
                    {(["ltr", "rtl"] as const).map((d) => (
                      <Button key={d} type="button" size="sm" variant={vals[l].dir === d ? "default" : "outline"} aria-pressed={vals[l].dir === d}
                        className="h-9 rounded-xl" onClick={() => vals[l].dir !== d && patch(l, { dir: d })}>
                        {d === "ltr" ? <AlignLeft className="h-3.5 w-3.5" /> : <AlignRight className="h-3.5 w-3.5" />} {d.toUpperCase()}
                      </Button>
                    ))}
                  </div>
                </div>
                <p className="w-full text-xs text-slate-400">Arabic should stay RTL. Change only if this text is mostly English.</p>
              </div>

              <LegalEditor
                key={`${l}-${editorKey}`}
                initialHtml={vals[l].html}
                dir={vals[l].dir}
                label={`Document body (${l === "en" ? "English" : "Arabic"})`}
                banner={save === "failed" && tab === l ? (
                  <p role="alert" className="flex flex-wrap items-center gap-2 border-t border-red-100 bg-red-50 px-3 py-1.5 text-xs text-red-700">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" /> <span>Not saved: {saveMsg || "could not reach the server"}. Retrying automatically.</span>
                    <button type="button" className="underline" onClick={() => { retries.current = 0; saveAll(); }}>Retry now</button>
                  </p>
                ) : null}
                onChange={(html) => patch(l, { html })}
                onWords={(n) => setWords((w) => (w[l] === n ? w : { ...w, [l]: n }))}
              />

              <p className="text-xs text-slate-400 flex flex-wrap gap-x-4">
                <span>{words[l]} words</span>
                {lastAt && tab === l && <span>Last saved {fmtDate(lastAt)} {new Date(lastAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}{lastSaver && ` by ${lastSaver}`}</span>}
              </p>
            </div>
          ))}

          <LegalPreviewSheet open={previewOpen} onOpenChange={setPreviewOpen} slug={slug} locale={tab}
            title={vals[tab].title} html={vals[tab].html} dir={vals[tab].dir} />
          <LegalPublishDialog open={publishOpen} onOpenChange={setPublishOpen} name={name} slug={slug}
            currentVersion={published?.versionNumber ?? null} blockers={blockers} onFix={setTab} onPublish={doPublish} />
        </>
      )}

      <LegalHistoryDrawer open={historyOpen} onOpenChange={setHistoryOpen} slug={slug} refreshKey={historyKey}
        onRestored={async (label) => {
          setNotice({ ok: true, text: `Restored ${label} into the draft. Not published yet.` });
          await load();
        }} />

      <AlertDialog open={!!leaveHref} onOpenChange={(v) => !v && setLeaveHref(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>Your changes have not been saved yet.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button variant="outline" autoFocus onClick={() => setLeaveHref(null)}>Stay</Button>
            <Button variant="outline" onClick={async () => { const href = leaveHref!; if (await saveAll()) leave(href); else setLeaveHref(null); }}>Save and leave</Button>
            <Button variant="destructive" onClick={() => leave(leaveHref!)}>Leave</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
