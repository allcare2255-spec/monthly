"use client";

import { useState } from "react";
import type { BookRow, Lecture } from "@/lib/consulting/materials";

type Part = "lectures" | "books";
type Row = Lecture | BookRow;

const CONFIG: Record<Part, { title: string; empty: string; add: string; placeholder: string }> = {
  lectures: { title: "인강", empty: "듣는 인강이 없습니다.", add: "+ 인강 추가", placeholder: "강좌 (예: EBS 수학 강의 (함수 파트))" },
  books: { title: "교재·문제집", empty: "적은 교재가 없습니다.", add: "+ 과목 추가", placeholder: "교재 (쉼표로 여럿, 예: 교과서, 쎈)" },
};

// 두 표가 같은 모양(과목 + 내용 한 칸)이라 하나로 그린다. 인강은 course, 교재는 books 칸
const textOf = (part: Part, r: Row) => (part === "lectures" ? (r as Lecture).course : (r as BookRow).books);
const withText = (part: Part, r: Row, v: string): Row =>
  part === "lectures" ? { ...(r as Lecture), course: v } : { ...(r as BookRow), books: v };
const blank = (part: Part): Row => (part === "lectures" ? { subject: "", course: "" } : { subject: "", books: "" });

/** 학생 화면 오른쪽, 주간 일정과 요청 사항 사이: 인강 칸 / 교재·문제집 칸 (각각 따로 수정) */
export function MaterialsPanel({ studentId, part, initial }: { studentId: string; part: Part; initial: Row[] }) {
  const cfg = CONFIG[part];
  const [rows, setRows] = useState<Row[]>(initial);
  const [draft, setDraft] = useState<Row[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      // 이 칸 부분만 보낸다. 다른 칸 내용은 서버에서 그대로 둔다
      const res = await fetch("/api/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, materials: { [part]: draft } }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
      setRows(j.materials[part]);
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했습니다");
    } finally {
      setSaving(false);
    }
  }

  const btn = "rounded-lg border border-ink/10 px-2.5 py-1 text-xs font-semibold";
  const input =
    "h-8 w-full rounded-md border border-ink/15 bg-white px-2 text-xs text-ink placeholder:text-ink/35 focus:outline-none focus:border-indigo";
  const td = "py-2 pr-3 align-top text-[13px] text-ink/85 leading-snug";

  return (
    <section className={`rounded-2xl bg-white border shadow-sm ${draft ? "border-indigo/30" : "border-ink/5"}`}>
      <div className="flex items-center justify-between gap-2 px-5 py-3.5">
        <h2 className="text-base font-bold text-ink">{cfg.title}</h2>
        {draft ? (
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setDraft(null)} disabled={saving} className={`${btn} text-ink/60 hover:bg-ink/5`}>
              취소
            </button>
            <button type="button" onClick={save} disabled={saving} className="btn-gradient rounded-lg px-3 py-1 text-xs font-semibold">
              {saving ? "저장 중…" : "저장"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setDraft(rows.map((r) => ({ ...r })));
            }}
            className={`${btn} text-indigo hover:bg-indigo/5`}
          >
            수정
          </button>
        )}
      </div>

      <div className="px-5 pb-4">
        {draft ? (
          <div className="space-y-1.5">
            {draft.map((r, i) => (
              <div key={i} className="grid grid-cols-[72px_minmax(0,1fr)_22px] gap-1 items-center">
                <input
                  value={r.subject}
                  onChange={(e) => setDraft(draft.map((x, xi) => (xi === i ? { ...x, subject: e.target.value } : x)))}
                  placeholder="과목"
                  className={input}
                />
                <input
                  value={textOf(part, r)}
                  onChange={(e) => setDraft(draft.map((x, xi) => (xi === i ? withText(part, x, e.target.value) : x)))}
                  placeholder={cfg.placeholder}
                  className={input}
                />
                <button
                  type="button"
                  onClick={() => setDraft(draft.filter((_, xi) => xi !== i))}
                  className="h-6 w-6 rounded text-ink/40 hover:bg-rose/10 hover:text-rose"
                  aria-label="이 줄 삭제"
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setDraft([...draft, blank(part)])}
              className="text-[11px] font-semibold text-indigo hover:underline"
            >
              {cfg.add}
            </button>
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-ink/40">{cfg.empty}</p>
        ) : (
          <table className="w-full">
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-ink/[0.04] last:border-0">
                  <td className={`${td} w-[72px] font-semibold whitespace-nowrap`}>{r.subject}</td>
                  <td className={td}>{textOf(part, r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {error && <p className="pt-2 text-xs text-rose">{error}</p>}
      </div>
    </section>
  );
}
