"use client";

import { useState } from "react";
import type { BookRow, Lecture, StudyMaterials } from "@/lib/consulting/materials";

/** 학생 화면 오른쪽, 주간 일정과 요청 사항 사이: 인강 표 + 교재·문제집 표 */
export function MaterialsPanel({ studentId, initial }: { studentId: string; initial: StudyMaterials }) {
  const [data, setData] = useState<StudyMaterials>(initial);
  const [draft, setDraft] = useState<StudyMaterials | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, materials: draft }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
      setData(j.materials);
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
  const th = "py-1.5 pr-3 text-left text-[11px] font-semibold text-ink/45";
  const td = "py-2 pr-3 align-top text-[13px] text-ink/85 leading-snug";

  const setLecture = (i: number, patch: Partial<Lecture>) =>
    draft && setDraft({ ...draft, lectures: draft.lectures.map((r, ri) => (ri === i ? { ...r, ...patch } : r)) });
  const setBook = (i: number, patch: Partial<BookRow>) =>
    draft && setDraft({ ...draft, books: draft.books.map((r, ri) => (ri === i ? { ...r, ...patch } : r)) });
  const del = (
    <span aria-hidden className="text-base leading-none">
      ×
    </span>
  );

  return (
    <section className={`rounded-2xl bg-white border shadow-sm ${draft ? "border-indigo/30" : "border-ink/5"}`}>
      <div className="flex items-center justify-between gap-2 px-5 py-3.5">
        <h2 className="text-base font-bold text-ink">인강·교재</h2>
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
              setDraft({ lectures: data.lectures.map((r) => ({ ...r })), books: data.books.map((r) => ({ ...r })) });
            }}
            className={`${btn} text-indigo hover:bg-indigo/5`}
          >
            수정
          </button>
        )}
      </div>

      <div className="px-5 pb-4 space-y-4">
        {/* 인강 */}
        <div>
          <div className="text-xs font-bold text-ink/70 mb-1">인강</div>
          {draft ? (
            <div className="space-y-1.5">
              {draft.lectures.map((r, i) => (
                <div key={i} className="grid grid-cols-[64px_minmax(0,1.2fr)_minmax(0,1fr)_22px] gap-1 items-center">
                  <input value={r.subject} onChange={(e) => setLecture(i, { subject: e.target.value })} placeholder="과목" className={input} />
                  <input value={r.course} onChange={(e) => setLecture(i, { course: e.target.value })} placeholder="강좌" className={input} />
                  <input value={r.note} onChange={(e) => setLecture(i, { note: e.target.value })} placeholder="기록 (선택)" className={input} />
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, lectures: draft.lectures.filter((_, ri) => ri !== i) })}
                    className="h-6 w-6 rounded text-ink/40 hover:bg-rose/10 hover:text-rose"
                    aria-label="이 인강 삭제"
                  >
                    {del}
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setDraft({ ...draft, lectures: [...draft.lectures, { subject: "", course: "", note: "" }] })}
                className="text-[11px] font-semibold text-indigo hover:underline"
              >
                + 인강 추가
              </button>
            </div>
          ) : data.lectures.length === 0 ? (
            <p className="text-sm text-ink/40">듣는 인강이 없습니다.</p>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-ink/[0.06]">
                  <th className={`${th} w-16`}>과목</th>
                  <th className={th}>강좌</th>
                  <th className={th}>기록</th>
                </tr>
              </thead>
              <tbody>
                {data.lectures.map((r, i) => (
                  <tr key={i} className="border-b border-ink/[0.04] last:border-0">
                    <td className={`${td} font-semibold whitespace-nowrap`}>{r.subject}</td>
                    <td className={td}>{r.course}</td>
                    <td className={`${td} text-ink/60`}>{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* 교재·문제집 */}
        <div>
          <div className="text-xs font-bold text-ink/70 mb-1">교재·문제집</div>
          {draft ? (
            <div className="space-y-1.5">
              {draft.books.map((r, i) => (
                <div key={i} className="grid grid-cols-[64px_minmax(0,1fr)_22px] gap-1 items-center">
                  <input value={r.subject} onChange={(e) => setBook(i, { subject: e.target.value })} placeholder="과목" className={input} />
                  <input
                    value={r.books}
                    onChange={(e) => setBook(i, { books: e.target.value })}
                    placeholder="교재 (쉼표로 여럿, 예: 교과서, 쎈)"
                    className={input}
                  />
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, books: draft.books.filter((_, ri) => ri !== i) })}
                    className="h-6 w-6 rounded text-ink/40 hover:bg-rose/10 hover:text-rose"
                    aria-label="이 교재 줄 삭제"
                  >
                    {del}
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setDraft({ ...draft, books: [...draft.books, { subject: "", books: "" }] })}
                className="text-[11px] font-semibold text-indigo hover:underline"
              >
                + 과목 추가
              </button>
            </div>
          ) : data.books.length === 0 ? (
            <p className="text-sm text-ink/40">적은 교재가 없습니다.</p>
          ) : (
            <table className="w-full">
              <tbody>
                {data.books.map((r, i) => (
                  <tr key={i} className="border-b border-ink/[0.04] last:border-0">
                    <td className={`${td} w-16 font-semibold whitespace-nowrap`}>{r.subject}</td>
                    <td className={td}>{r.books}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {error && <p className="text-xs text-rose">{error}</p>}
      </div>
    </section>
  );
}
