"use client";

import { useState } from "react";
import {
  REQUEST_SOURCES,
  requestSourceOf,
  type RequestSource,
  type StudentRequest,
} from "@/lib/consulting/requests";

type Draft = { id?: string; source: RequestSource; date: string; dateNote: string; text: string; detail: string };

const order = (r: StudentRequest) => REQUEST_SOURCES.findIndex((s) => s.key === r.source);
// 출처 순서(학부모, 학생, 매니저, 대표님, 멘토 메모), 같은 출처 안에서는 최근 날짜 먼저, 날짜 없는 건 뒤로
const sorted = (list: StudentRequest[]) =>
  [...list].sort((a, b) => order(a) - order(b) || (b.date || "0").localeCompare(a.date || "0"));

/** 날짜 글자(예: 11/23, 12/1)에서 마지막 월/일을 yyyy-mm-dd 로 (정렬용). 오늘보다 뒤면 작년으로 본다 */
function dateFromNote(note: string): string {
  const all = [...note.matchAll(/(\d{1,2})\s*\/\s*(\d{1,2})/g)];
  const last = all[all.length - 1];
  if (!last) return "";
  const m = Number(last[1]);
  const d = Number(last[2]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return "";
  const now = new Date();
  let y = now.getFullYear();
  if (new Date(y, m - 1, d).getTime() > now.getTime() + 86400000) y -= 1;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const md = (d: string) => {
  if (!d) return "";
  const [, m, day] = d.split("-").map(Number);
  return `${m}/${day}`;
};

/** 학생 화면 오른쪽, 주간 일정 아래: 학부모·학생·매니저·대표님 요청과 멘토 메모 (한 줄씩) */
export function RequestsPanel({ studentId, initial }: { studentId: string; initial: StudentRequest[] }) {
  const [items, setItems] = useState<StudentRequest[]>(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggleOpen = (id: string) =>
    setOpen((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function post(payload: object) {
    const res = await fetch("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, ...payload }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
    return j.requests as StudentRequest[];
  }

  // 멘토 메모만 지울 수 있다 (학부모·학생 요청은 남김)
  async function remove(r: StudentRequest) {
    if (r.source !== "mentor") return;
    if (!window.confirm(`이 멘토 메모를 지울까요?\n\n${r.text}`)) return;
    setError(null);
    try {
      setItems(await post({ action: "delete", id: r.id }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "지우지 못했습니다");
    }
  }

  async function save() {
    if (!draft) return;
    if (!draft.text.trim()) return setError("내용을 적어주세요");
    setSaving(true);
    setError(null);
    try {
      const dateNote = draft.dateNote.trim();
      setItems(await post({ action: "upsert", request: { ...draft, dateNote, date: dateFromNote(dateNote) } }));
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했습니다");
    } finally {
      setSaving(false);
    }
  }

  // 수정할 때도 보기 줄과 같은 자리·같은 글자 크기로 (출처 칩 → 날짜 → 한 줄 요약, 아래에 펼친 내용 자리)
  const field = "rounded-md bg-white ring-1 ring-ink/15 focus:outline-none focus:ring-indigo placeholder:text-ink/30";
  const src = draft ? requestSourceOf(draft.source) : null;
  const form = draft && (
    <div className="-mx-2 rounded-lg bg-indigo/[0.03] px-2 py-3 ring-1 ring-indigo/25">
      <div className="flex items-start gap-3">
        {/* 출처: 칩 모양 그대로, 누르면 고르기 */}
        <span className="shrink-0 w-[72px] pt-[1px]">
          <label className="relative inline-block">
            <span
              className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none whitespace-nowrap ${src?.chip}`}
            >
              {src?.label} ▾
            </span>
            <select
              value={draft.source}
              onChange={(e) => setDraft({ ...draft, source: e.target.value as RequestSource })}
              aria-label="누가 요청했는지"
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              {REQUEST_SOURCES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </span>
        {/* 날짜는 글자로 직접: 12/1, 여러 번이면 11/23, 12/1, 모르면 신청 전 상담 같은 말 */}
        <input
          value={draft.dateNote}
          onChange={(e) => setDraft({ ...draft, dateNote: e.target.value })}
          placeholder="12/1"
          title="12/1처럼 적고, 여러 번이면 11/23, 12/1. 모르면 '신청 전 상담'처럼 적거나 비워 둬요"
          maxLength={20}
          className={`${field} shrink-0 w-[84px] -my-0.5 px-1.5 py-0.5 text-[13px] font-semibold leading-relaxed text-ink/75 tabular-nums`}
          aria-label="날짜"
        />
        <input
          value={draft.text}
          onChange={(e) => setDraft({ ...draft, text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) save();
            if (e.key === "Escape") setDraft(null);
          }}
          placeholder="한 줄 요약"
          className={`${field} flex-1 min-w-0 -my-0.5 px-2 py-0.5 text-[14px] font-medium leading-relaxed text-ink`}
          autoFocus
        />
        <span className="shrink-0 flex gap-2 pt-[2px]">
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              setError(null);
            }}
            disabled={saving}
            className="text-[12px] text-ink/50 hover:text-ink"
          >
            취소
          </button>
          <button type="button" onClick={save} disabled={saving} className="text-[12px] font-semibold text-indigo hover:underline">
            {saving ? "저장 중…" : "저장"}
          </button>
        </span>
      </div>
      {/* 펼친 내용 자리 그대로 */}
      <textarea
        value={draft.detail}
        onChange={(e) => setDraft({ ...draft, detail: e.target.value })}
        placeholder="세부 내용 (선택, 원문 그대로 붙여넣어도 돼요). 펼치기를 누르면 보여요."
        rows={Math.min(14, Math.max(3, draft.detail.split("\n").length + Math.ceil(draft.detail.length / 90)))}
        className={`${field} mt-2.5 ml-0 sm:ml-[180px] block w-[calc(100%-0px)] sm:w-[calc(100%-180px)] max-w-[880px] resize-y bg-white px-4 py-3 text-[15px] leading-[1.75] text-ink/85`}
      />
    </div>
  );

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-ink">요청 사항</h2>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setDraft({ source: "parent", date: "", dateNote: "", text: "", detail: "" });
          }}
          className="rounded-lg border border-ink/10 px-2.5 py-1 text-xs font-semibold text-indigo hover:bg-indigo/5"
        >
          + 추가
        </button>
      </div>
      <div className="rounded-2xl bg-white border border-ink/5 shadow-sm">

      <div className="px-5 py-4">
        {draft && !draft.id && <div className="pb-2">{form}</div>}
        {items.length === 0 && !draft && <p className="text-sm text-ink/40 py-1">아직 적은 요청이 없습니다.</p>}
        <div className="divide-y divide-ink/[0.07]">
        {sorted(items).map((r) =>
          draft?.id === r.id ? (
            <div key={r.id} className="py-1">{form}</div>
          ) : (
            <div
              key={r.id}
              onClick={() => r.detail && toggleOpen(r.id)}
              className={`group -mx-2 rounded-lg px-2 py-3 hover:bg-ink/[0.025] ${r.detail ? "cursor-pointer" : ""}`}
            >
             <div className="flex items-start gap-3">
              <span className="shrink-0 w-[72px] pt-[1px]">
                <span
                  className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none whitespace-nowrap ${requestSourceOf(r.source).chip}`}
                >
                  {requestSourceOf(r.source).label}
                </span>
              </span>
              {/* 날짜 또는 '신청 전 상담' 같은 말: 한 줄로, 진하게 */}
              <span
                className="shrink-0 w-[84px] pt-[1px] truncate whitespace-nowrap text-[13px] font-semibold leading-relaxed text-ink/75 tabular-nums"
                title={r.dateNote || md(r.date)}
              >
                {r.dateNote || md(r.date)}
              </span>
              <span className="flex-1 min-w-0 text-[14px] font-medium text-ink leading-relaxed">
                {r.text}
                {/* 펼치기: 내용 바로 뒤에 붙인다 */}
                {r.detail && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleOpen(r.id);
                    }}
                    className="ml-2 whitespace-nowrap rounded-md bg-ink/[0.05] px-1.5 py-0.5 align-[1px] text-[11px] font-semibold text-ink/60 hover:bg-ink/10 hover:text-ink"
                  >
                    {open.has(r.id) ? "접기 ▲" : "펼치기 ▼"}
                  </button>
                )}
              </span>
              <span
                onClick={(e) => e.stopPropagation()}
                className="shrink-0 flex gap-2 pt-[2px] opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition"
              >
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setDraft({
                      id: r.id,
                      source: r.source,
                      date: r.date,
                      dateNote: r.dateNote || md(r.date),
                      text: r.text,
                      detail: r.detail ?? "",
                    });
                  }}
                  className="text-[12px] text-ink/50 hover:text-indigo"
                >
                  수정
                </button>
                {r.source === "mentor" && (
                  <button
                    type="button"
                    onClick={() => remove(r)}
                    className="text-[12px] text-ink/50 hover:text-rose"
                  >
                    삭제
                  </button>
                )}
              </span>
             </div>
             {r.detail && open.has(r.id) && (
               // 본문 칸과 같은 왼쪽 선에서 시작, 너무 길게 퍼지지 않게 폭 제한, 빈 줄은 하나로
               <div
                 onClick={(e) => e.stopPropagation()}
                 className="mt-2.5 ml-0 sm:ml-[180px] max-w-[880px] cursor-auto space-y-2 rounded-lg bg-ink/[0.035] px-4 py-3 text-[15px] text-ink/85 leading-[1.75]"
               >
                 {r.detail
                   .split(/\n\s*\n+/)
                   .map((p) => p.trim())
                   .filter(Boolean)
                   .map((p, pi) => (
                     <p key={pi} className="whitespace-pre-wrap">
                       {p}
                     </p>
                   ))}
               </div>
             )}
            </div>
          ),
        )}
        </div>
        {error && <p className="text-xs text-rose">{error}</p>}
      </div>
    </div>
    </section>
  );
}
