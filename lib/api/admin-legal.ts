/** Legal documents admin API (LEGAL_DOCS_PLAN M1 contract). */
import { api } from "../api-client";
import type {
  LegalDocDetail, LegalDir, LegalHistoryItem, LegalListRow, LegalLocale,
  LegalSlug, LegalVersionDetail,
} from "../types";

export const LEGAL_DOCS: { slug: LegalSlug; name: string }[] = [
  { slug: "teacher-terms", name: "Teacher Terms" },
  { slug: "school-terms",  name: "School Terms" },
  { slug: "privacy",       name: "Privacy Policy" },
  { slug: "cookies",       name: "Cookie Notice" },
];
export const legalName = (slug: string) => LEGAL_DOCS.find((d) => d.slug === slug)?.name ?? slug;

export async function listLegalDocs() {
  return (await api.get<LegalListRow[]>("/admin/legal-docs")).data!;
}
export async function getLegalDoc(slug: LegalSlug) {
  return (await api.get<LegalDocDetail>(`/admin/legal-docs/${slug}`)).data!;
}
export async function saveLegalDraft(
  slug: LegalSlug, locale: LegalLocale, body: { title: string; html: string; dir: LegalDir },
) {
  return (await api.put<{ html: string; dir: LegalDir; updatedAt: string }>(
    `/admin/legal-docs/${slug}/${locale}/draft`, body)).data!;
}
export async function previewLegalDoc(
  slug: LegalSlug, body: { title: string; html: string; dir: LegalDir; locale: LegalLocale },
) {
  return (await api.post<{ title: string; html: string; dir: LegalDir }>(
    `/admin/legal-docs/${slug}/preview`, body)).data!;
}
export async function publishLegalDoc(slug: LegalSlug, body: { effectiveDate?: string; changeNote?: string }) {
  return (await api.post<{ label: string; versionNumber: number }>(
    `/admin/legal-docs/${slug}/publish`, body)).data!;
}
export async function getLegalHistory(slug: LegalSlug) {
  return (await api.get<LegalHistoryItem[]>(`/admin/legal-docs/${slug}/history`)).data!;
}
export async function getLegalVersion(slug: LegalSlug, n: number) {
  return (await api.get<LegalVersionDetail>(`/admin/legal-docs/${slug}/versions/${n}`)).data!;
}
export async function restoreLegalVersion(slug: LegalSlug, n: number) {
  return (await api.post<{ restoredFrom: string }>(`/admin/legal-docs/${slug}/versions/${n}/restore`)).data!;
}

/** True when the html has no visible content (empty paragraph, no hr/table). */
export function isHtmlEmpty(html: string): boolean {
  if (/<(hr|table)\b/i.test(html)) return false;
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim() === "";
}

export function personName(p?: { firstName?: string; lastName?: string; email?: string } | string | null): string {
  if (!p) return "";
  if (typeof p === "string") return p;
  return [p.firstName, p.lastName].filter(Boolean).join(" ") || p.email || "";
}

/** `utc`: for date-only values stored at midnight UTC (effective date), so the day never shifts with the viewer's zone. */
export function fmtDate(iso?: string, utc = false): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", ...(utc ? { timeZone: "UTC" } : {}) });
}

export type LegalStatusKind = "unpublished" | "published" | "changes" | "draft-only";
export function legalStatus(published: { versionNumber: number } | null, hasDraft: boolean, hasChanges: boolean) {
  const kind: LegalStatusKind = published
    ? (hasChanges ? "changes" : "published")
    : (hasDraft ? "draft-only" : "unpublished");
  return { kind, version: published?.versionNumber };
}
