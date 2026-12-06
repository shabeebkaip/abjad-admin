"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Info } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { previewLegalDoc } from "@/lib/api/admin-legal";
import type { LegalDir, LegalLocale, LegalSlug } from "@/lib/types";

/** Right-hand preview: sends the CURRENT editor content to POST /preview (nothing saved). */
export function LegalPreviewSheet({ open, onOpenChange, slug, locale, title, html, dir }: {
  open: boolean; onOpenChange: (v: boolean) => void; slug: LegalSlug; locale: LegalLocale;
  title: string; html: string; dir: LegalDir;
}) {
  const [state, setState] = useState<{ title: string; html: string; dir: LegalDir } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const run = useCallback(async () => {
    setLoading(true); setError("");
    try { setState(await previewLegalDoc(slug, { title, html, dir, locale })); }
    catch (e) { setError(e instanceof Error ? e.message : "Preview failed"); }
    finally { setLoading(false); }
  }, [slug, title, html, dir, locale]);

  // Fetch each time the sheet opens (not on every keystroke while open).
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  useEffect(() => { if (open) run(); }, [open]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-3xl overflow-y-auto">
        <SheetHeader><SheetTitle>Preview (what visitors will see)</SheetTitle></SheetHeader>
        <div className="px-4 pb-8 space-y-4">
          <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
            <Info className="h-4 w-4 shrink-0" /> Preview only. Nothing is public until you publish.
          </div>
          {loading && (
            <div className="space-y-3" aria-busy="true">
              <Skeleton className="h-8 w-2/3" />
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-4 w-full" />)}
            </div>
          )}
          {error && !loading && (
            <div role="alert" className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-100 p-3 text-sm text-red-600">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
              <Button variant="outline" size="sm" className="ml-auto" onClick={run}>Retry</Button>
            </div>
          )}
          {state && !loading && !error && (
            <div dir={state.dir} lang={locale}>
              <h1 className="text-3xl font-extrabold text-gray-950 tracking-tight">{state.title}</h1>
              <p className="mt-2 mb-8 text-sm text-gray-500 pb-4 border-b border-gray-200">Draft preview - not published</p>
              {/* html is sanitised server-side by the preview endpoint */}
              <article className="legal-prose" dangerouslySetInnerHTML={{ __html: state.html }} />
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
