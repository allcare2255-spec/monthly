"use client";

import { useState } from "react";
import type { DailyRules } from "@/lib/consulting/routines-store";

type TimeKey = "wakeWeekday" | "wakeWeekend" | "submitBy";
const ROWS: { key: TimeKey; label: string; hint: string }[] = [
  { key: "wakeWeekday", label: "기상 (평일)", hint: "월~금" },
  { key: "wakeWeekend", label: "기상 (주말)", hint: "토·일" },
  { key: "submitBy", label: "과제 제출", hint: "플래너·사진 마감" },
];

/** "23:20" → "밤 11:20" 처럼 읽기 쉽게 */
function pretty(t: string) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const ampm = h < 12 ? "오전" : "오후";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${ampm} ${h12}:${String(m).padStart(2, "0")}`;
}

/** 학생 화면 오른쪽, 주간 일정 아래: 아침 기상 시간과 저녁 과제 제출 시간 */
export function DailyRulesPanel({ studentId, initial }: { studentId: string; initial: DailyRules }) {
  const [rules, setRules] = useState<DailyRules>(initial);
  const [draft, setDraft] = useState<DailyRules>(initial);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/routines/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, rules: draft }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
      setRules(j.rules);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했습니다");
    } finally {
      setSaving(false);
    }
  }

  const btn = "rounded-lg border border-ink/10 px-2.5 py-1 text-xs font-semibold";

  return (
    <section className={`rounded-2xl bg-white border shadow-sm ${editing ? "border-indigo/30" : "border-ink/5"}`}>
      <div className="flex items-center justify-between gap-2 px-5 py-3.5">
        <h2 className="text-base font-bold text-ink">기상·과제 제출·질문 시간</h2>
        {editing ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={saving}
              className={`${btn} text-ink/60 hover:bg-ink/5`}
            >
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
              setDraft(rules);
              setError(null);
              setEditing(true);
            }}
            className={`${btn} text-indigo hover:bg-indigo/5`}
          >
            수정
          </button>
        )}
      </div>

      <div className="px-5 pb-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
        {ROWS.map((r) => (
          <div key={r.key} className="rounded-xl bg-ink/[0.03] px-3 py-2.5">
            <div className="text-[11px] font-semibold text-ink/55">{r.label}</div>
            {editing ? (
              <input
                type="time"
                value={draft[r.key]}
                onChange={(e) => setDraft({ ...draft, [r.key]: e.target.value })}
                className="mt-1 h-8 w-full rounded-md border border-ink/15 bg-white px-1.5 text-sm text-ink focus:outline-none focus:border-indigo"
                aria-label={r.label}
              />
            ) : (
              <div className={`mt-0.5 text-base font-extrabold ${rules[r.key] ? "text-ink" : "text-ink/25"}`}>
                {rules[r.key] ? pretty(rules[r.key]) : "미정"}
              </div>
            )}
            <div className="text-[10px] text-ink/40 mt-0.5">{r.hint}</div>
          </div>
        ))}
        <div className="rounded-xl bg-ink/[0.03] px-3 py-2.5">
          <div className="text-[11px] font-semibold text-ink/55">질문 시간</div>
          {editing ? (
            <div className="mt-1 space-y-1">
              <input
                type="time"
                value={draft.questionStart}
                onChange={(e) => setDraft({ ...draft, questionStart: e.target.value })}
                className="h-8 w-full rounded-md border border-ink/15 bg-white px-1.5 text-sm text-ink focus:outline-none focus:border-indigo"
                aria-label="질문 시간 시작"
              />
              <input
                type="time"
                value={draft.questionEnd}
                onChange={(e) => setDraft({ ...draft, questionEnd: e.target.value })}
                className="h-8 w-full rounded-md border border-ink/15 bg-white px-1.5 text-sm text-ink focus:outline-none focus:border-indigo"
                aria-label="질문 시간 끝"
              />
            </div>
          ) : rules.questionStart ? (
            <div className="mt-0.5 text-base font-extrabold text-ink leading-tight">
              {pretty(rules.questionStart)}
              {rules.questionEnd && <span className="block text-sm">~ {pretty(rules.questionEnd)}</span>}
            </div>
          ) : (
            <div className="mt-0.5 text-base font-extrabold text-ink/25">미정</div>
          )}
          <div className="text-[10px] text-ink/40 mt-0.5">시작 ~ 끝</div>
        </div>
      </div>
      {error && <p className="px-5 pb-3 text-xs text-rose">{error}</p>}
    </section>
  );
}
