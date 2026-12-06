"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { Table, TableRow, TableHeader, TableCell } from "@tiptap/extension-table";
import {
  Bold, Italic, Underline as UnderlineIcon, List, ListOrdered, Link2, Table2, Quote,
  Minus, Undo2, Redo2, Plus, Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { LegalDir } from "@/lib/types";

const LINK_RE = /^(https?:\/\/|mailto:|tel:)\S+$/i;

function TB({ label, onClick, active, disabled, children }: {
  label: string; onClick: () => void; active?: boolean; disabled?: boolean; children: React.ReactNode;
}) {
  return (
    <button
      type="button" data-tb aria-label={label} title={label} aria-pressed={active} disabled={disabled}
      // keep editor selection when clicking toolbar buttons
      onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      className={cn(
        "h-9 w-9 pointer-coarse:h-11 pointer-coarse:w-11 inline-flex items-center justify-center rounded-lg border border-transparent text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-[#0D2542] focus-visible:ring-offset-1 outline-none",
        active && "bg-white text-[#0D2542] shadow-sm border-slate-200",
      )}
    >{children}</button>
  );
}
const Sep = () => <div role="separator" aria-orientation="vertical" className="w-px h-5 bg-slate-200 mx-1" />;

function Toolbar({ editor, banner }: { editor: Editor; banner?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState("");
  const [linkErr, setLinkErr] = useState("");

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"),
      ul: e.isActive("bulletList"), ol: e.isActive("orderedList"), quote: e.isActive("blockquote"),
      link: e.isActive("link"), inTable: e.isActive("table"),
      block: e.isActive("heading", { level: 2 }) ? "2" : e.isActive("heading", { level: 3 }) ? "3"
        : e.isActive("heading", { level: 4 }) ? "4" : "p",
      canUndo: e.can().undo(), canRedo: e.can().redo(),
    }),
  });

  // Roving tabindex: one tab stop, arrows/Home/End move within the toolbar.
  const items = () => Array.from(ref.current?.querySelectorAll<HTMLElement>("[data-tb]:not([disabled])") ?? []);
  useEffect(() => {
    const els = items();
    const current = els.find((el) => el.tabIndex === 0) ?? els[0];
    els.forEach((el) => (el.tabIndex = el === current ? 0 : -1));
  });
  function onKeyDown(e: React.KeyboardEvent) {
    const els = items();
    const i = els.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    let n = i;
    if (e.key === "ArrowRight") n = (i + 1) % els.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + els.length) % els.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = els.length - 1;
    else return;
    e.preventDefault();
    els.forEach((el, k) => (el.tabIndex = k === n ? 0 : -1));
    els[n].focus();
  }

  function openLink() {
    setHref((editor.getAttributes("link").href as string) ?? "");
    setLinkErr("");
    setLinkOpen(true);
  }
  function applyLink() {
    const v = href.trim();
    if (!LINK_RE.test(v)) return setLinkErr("Use a full link starting with https://, mailto: or tel:");
    if (editor.state.selection.empty && !editor.isActive("link"))
      return setLinkErr("Select the text to link first.");
    editor.chain().focus().extendMarkRange("link").setLink({ href: v }).run();
    setLinkOpen(false);
  }
  const c = () => editor.chain().focus();

  return (
    <div className="sticky top-0 z-10 bg-slate-50 border-b border-slate-100">
      <div ref={ref} role="toolbar" aria-label="Formatting" aria-orientation="horizontal"
        onKeyDown={onKeyDown} className="px-2 py-1.5 flex flex-wrap items-center gap-1">
        <select
          aria-label="Block style" value={s.block}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "p") c().setParagraph().run();
            else c().setHeading({ level: Number(v) as 2 | 3 | 4 }).run();
          }}
          className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 focus-visible:ring-2 focus-visible:ring-[#0D2542] outline-none"
        >
          <option value="p">Paragraph</option>
          <option value="2">Heading 2</option>
          <option value="3">Heading 3</option>
          <option value="4">Heading 4</option>
        </select>
        <Sep />
        <TB label="Bold (Ctrl+B)" active={s.bold} onClick={() => c().toggleBold().run()}><Bold className="h-4 w-4" /></TB>
        <TB label="Italic (Ctrl+I)" active={s.italic} onClick={() => c().toggleItalic().run()}><Italic className="h-4 w-4" /></TB>
        <TB label="Underline (Ctrl+U)" active={s.underline} onClick={() => c().toggleUnderline().run()}><UnderlineIcon className="h-4 w-4" /></TB>
        <Sep />
        <TB label="Bullet list" active={s.ul} onClick={() => c().toggleBulletList().run()}><List className="h-4 w-4" /></TB>
        <TB label="Numbered list" active={s.ol} onClick={() => c().toggleOrderedList().run()}><ListOrdered className="h-4 w-4" /></TB>
        <Sep />
        <TB label="Link" active={s.link} onClick={openLink}><Link2 className="h-4 w-4" /></TB>
        <TB label="Insert table (3x3)" onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 className="h-4 w-4" /></TB>
        {s.inTable && (
          <>
            <TB label="Add row" onClick={() => c().addRowAfter().run()}><Plus className="h-4 w-4" /><span className="sr-only">row</span></TB>
            <TB label="Add column" onClick={() => c().addColumnAfter().run()}><Plus className="h-4 w-4" /><span className="sr-only">column</span></TB>
            <TB label="Delete row" onClick={() => c().deleteRow().run()}><Minus className="h-4 w-4" /></TB>
            <TB label="Delete column" onClick={() => c().deleteColumn().run()}><Minus className="h-4 w-4 rotate-90" /></TB>
            <TB label="Delete table" onClick={() => c().deleteTable().run()}><Trash2 className="h-4 w-4" /></TB>
          </>
        )}
        <TB label="Blockquote" active={s.quote} onClick={() => c().toggleBlockquote().run()}><Quote className="h-4 w-4" /></TB>
        <TB label="Horizontal rule" onClick={() => c().setHorizontalRule().run()}><Minus className="h-4 w-4" /></TB>
        <Sep />
        <TB label="Undo (Ctrl+Z)" disabled={!s.canUndo} onClick={() => c().undo().run()}><Undo2 className="h-4 w-4" /></TB>
        <TB label="Redo (Ctrl+Shift+Z)" disabled={!s.canRedo} onClick={() => c().redo().run()}><Redo2 className="h-4 w-4" /></TB>
      </div>
      {banner}
      {linkOpen && (
        <form
          onSubmit={(e) => { e.preventDefault(); applyLink(); }}
          className="px-3 py-2 border-t border-slate-100 flex flex-wrap items-center gap-2"
        >
          <label htmlFor="legal-link-url" className="text-xs text-slate-500">Link URL</label>
          <input
            id="legal-link-url" autoFocus value={href} onChange={(e) => setHref(e.target.value)}
            placeholder="https://" dir="ltr" aria-describedby={linkErr ? "legal-link-err" : undefined}
            className="h-8 flex-1 min-w-48 rounded-lg border border-slate-200 bg-white px-2 text-sm"
          />
          <button type="submit" className="h-8 rounded-lg bg-[#0D2542] px-3 text-xs font-semibold text-white">Apply</button>
          {s.link && (
            <button type="button" className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs"
              onClick={() => { c().extendMarkRange("link").unsetLink().run(); setLinkOpen(false); }}>Remove</button>
          )}
          <button type="button" className="h-8 rounded-lg px-2 text-xs text-slate-500"
            onClick={() => { setLinkOpen(false); editor.commands.focus(); }}>Cancel</button>
          {linkErr && <p id="legal-link-err" role="alert" className="w-full text-xs text-red-600">{linkErr}</p>}
        </form>
      )}
    </div>
  );
}

export interface LegalEditorProps {
  initialHtml: string;
  dir: LegalDir;
  label: string;
  onChange: (html: string) => void;
  onWords?: (n: number) => void;
  /** Rendered inside the sticky toolbar so it stays visible while scrolling (e.g. save failure). */
  banner?: React.ReactNode;
}

/** Tiptap editor limited to the tags the backend sanitiser keeps (h2-h4, p, lists, a, table, blockquote, hr, b/i/u/s). */
export function LegalEditor({ initialHtml, dir, label, onChange, onWords, banner }: LegalEditorProps) {
  const editor = useEditor({
    immediatelyRender: false,
    content: initialHtml,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        code: false, codeBlock: false,
        link: { openOnClick: false, autolink: false, protocols: ["http", "https", "mailto", "tel"] },
      }),
      Table, TableRow, TableHeader, TableCell,
      Placeholder.configure({ placeholder: "Start typing, or paste text. Use Heading 2 for numbered sections." }),
    ],
    editorProps: {
      attributes: {
        class: "legal-prose px-6 py-8 sm:px-10 max-w-3xl mx-auto",
        role: "textbox", "aria-multiline": "true", "aria-label": label,
      },
    },
    onUpdate: ({ editor: e }) => {
      onChange(e.getHTML());
      onWords?.(e.getText().trim().split(/\s+/).filter(Boolean).length);
    },
  });

  useEffect(() => {
    if (editor) onWords?.(editor.getText().trim().split(/\s+/).filter(Boolean).length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  if (!editor) return <div className="min-h-[28rem]" aria-busy="true" />;
  return (
    <div className="legal-editor rounded-xl border border-slate-200 overflow-hidden bg-white focus-within:ring-2 focus-within:ring-[#0D2542]/30">
      <Toolbar editor={editor} banner={banner} />
      <div dir={dir} className="min-h-[28rem] max-h-[70vh] overflow-y-auto bg-white">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
