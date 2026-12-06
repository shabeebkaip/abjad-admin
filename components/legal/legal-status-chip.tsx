import { CheckCircle2, CircleDashed, PencilLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { LegalStatusKind } from "@/lib/api/admin-legal";

export function LegalStatusChip({ kind, version }: { kind: LegalStatusKind; version?: number }) {
  if (kind === "published")
    return (
      <Badge variant="outline" className="gap-1 text-xs bg-emerald-50 text-emerald-700 border-emerald-200">
        <CheckCircle2 className="h-3 w-3" /> Published v{version}
      </Badge>
    );
  if (kind === "changes")
    return (
      <Badge variant="outline" className="gap-1 text-xs bg-amber-50 text-amber-800 border-amber-200">
        <PencilLine className="h-3 w-3" /> Published v{version} + draft changes
      </Badge>
    );
  if (kind === "draft-only")
    return (
      <Badge variant="outline" className="gap-1 text-xs bg-amber-50 text-amber-800 border-amber-200">
        <PencilLine className="h-3 w-3" /> Draft, not published
      </Badge>
    );
  return (
    <Badge variant="outline" className="gap-1 text-xs bg-slate-100 text-slate-700 border-slate-200">
      <CircleDashed className="h-3 w-3" /> Unpublished
    </Badge>
  );
}
