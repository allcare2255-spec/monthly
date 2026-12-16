"use client";

import { useState } from "react";
import { ROUTINE_KINDS, type RoutineItem, type RoutineKind, type WeeklyRoutine } from "@/lib/consulting/routines";
import { WeeklyRoutineCard } from "./consult/weekly-routine";

const DAYS = ["월", "화", "수", "목", "금", "토", "일"];

/** 편집용 한 줄: 시간 문자열을 시작/끝 칸으로 나눠 다룬다 */
type Row = { kind: RoutineKind; start: string; end: string; label: string };

const toRow = (it: RoutineItem): Row => {
  const [start, end] = it.time.split("~").map((x) => x.trim());
  return { kind: it.kind, start: start ?? "", end: end ?? "", label: it.label };
};
const toItem = (r: Row): RoutineItem => ({
  kind: r.kind,
  label: r.label.trim(),
  time: r.start.trim() && r.end.trim() ? `${r.start.trim()}~${r.end.trim()}` : r.start.trim(),
});
// "08:00" 처럼 시각이면 시간 순 정렬, '점심' 같은 말은 뒤로
const sortKey = (r: Row) => (/^\d{1,2}:\d{2}$/.test(r.start.trim()) ? r.start.trim().padStart(5, "0") : "99:99");

function todayMD() {
  const d = new Date(Date.now() + 9 * 3600 * 1000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

/** 학생 화면 오른쪽 고정 일정: 보기 + 수정 + 새로 만들기 */
export function RoutinePanel({ studentId, initial }: { studentId: string; initial: WeeklyRoutine | null }) {
  const [routine, setRoutine] = useState<WeeklyRoutine | null>(initial);
  const [editing, setEditing] = useState(false);
  const [asOf, setAsOf] = useState("");
  const [period, setPeriod] = useState("");
  const [days, setDays] = useState<Row[][]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEdit() {
    const r = routine;
    setAsOf(r?.asOf || todayMD());
    setPeriod(r?.period || "");
    setDays(Array.from({ length: 7 }, (_, i) => (r?.days[i] ?? []).map(toRow)));
    setError(null);
    setEditing(true);
  }

  async function post(next: WeeklyRoutine | null) {
    const res = await fetch("/api/routines", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, routine: next }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
    return j.routine as WeeklyRoutine | null;
  }

  async function save() {
    // 이름이 빈 줄은 버리고, 요일 안에서는 시간 순으로
    const cleaned = days.map((list) =>
      list.filter((r) => r.label.trim()).sort((a, b) => sortKey(a).localeCompare(sortKey(b))).map(toItem),
    );
    setSaving(true);
    setError(null);
    try {
      const saved = await post({ asOf: asOf.trim(), period: period.trim() || undefined, days: cleaned });
      setRoutine(saved);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했습니다");
    } finally {
      setSaving(false);
    }
  }

  async function removeAll() {
    if (!confirm("이 학생의 고정 일정을 모두 지울까요?")) return;
    setSaving(true);
    try {
      await post(null);
      setRoutine(null);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "지우지 못했습니다");
    } finally {
      setSaving(false);
    }
  }

  const setRow = (d: number, i: number, patch: Partial<Row>) =>
    setDays((prev) => prev.map((list, di) => (di !== d ? list : list.map((r, ri) => (ri === i ? { ...r, ...patch } : r)))));
  const addRow = (d: number) =>
    setDays((prev) => prev.map((list, di) => (di !== d ? list : [...list, { kind: "school", start: "", end: "", label: "" }])));
  const delRow = (d: number, i: number) =>
    setDays((prev) => prev.map((list, di) => (di !== d ? list : list.filter((_, ri) => ri !== i))));
  // 월요일 내용을 화~금에 그대로
  const copyMonToWeekdays = () => {
    if (!confirm("월요일 일정을 화~금에 똑같이 넣을까요? (화~금에 있던 일정은 바뀝니다)")) return;
    setDays((prev) => prev.map((list, di) => (di >= 1 && di <= 4 ? prev[0].map((r) => ({ ...r })) : list)));
  };

  const btn = "rounded-lg border border-ink/10 px-2.5 py-1 text-xs font-semibold";
  const input =
    "h-8 rounded-md border border-ink/15 bg-white px-2 text-xs text-ink placeholder:text-ink/35 focus:outline-none focus:border-indigo";

  // 보기
  if (!editing) {
    if (!routine) {
      return (
        <section className="rounded-2xl bg-white border border-ink/5 shadow-sm">
          <div className="flex items-center justify-between gap-2 px-5 py-3.5">
            <h2 className="text-base font-bold text-ink">고정 일정</h2>
            <button type="button" onClick={startEdit} className={`${btn} text-indigo hover:bg-indigo/5`}>
              + 고정 일정 만들기
            </button>
          </div>
        </section>
      );
    }
    return (
      <WeeklyRoutineCard
        routine={routine}
        alwaysOpen
        compact
        action={
          <button type="button" onClick={startEdit} className={`${btn} text-indigo hover:bg-indigo/5`}>
            수정
          </button>
        }
      />
    );
  }

  // 수정
  return (
    <section className="rounded-2xl bg-white border border-indigo/30 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/5 px-5 py-3.5">
        <h2 className="text-base font-bold text-ink">고정 일정 수정</h2>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setEditing(false)} disabled={saving} className={`${btn} text-ink/60 hover:bg-ink/5`}>
            취소
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="btn-gradient rounded-lg px-3 py-1 text-xs font-semibold"
          >
            {saving ? "저장 중…" : "저장"}
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-2 text-xs">
          <label className="text-ink/60 font-semibold">기준일</label>
          <input value={asOf} onChange={(e) => setAsOf(e.target.value)} placeholder="예: 12/15" className={`${input} w-28`} />
          <label className="text-ink/60 font-semibold">설명</label>
          <input
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            placeholder="예: 기말 끝 ~ 방학 전"
            className={input}
          />
        </div>

        <p className="text-[11px] text-ink/50 leading-relaxed">
          시작·끝은 <b>08:00</b>처럼 적으면 시간표에 길이만큼 그려져요. <b>점심</b>, <b>저녁</b>처럼 적으면
          시간표 아래 &quot;시간 미정&quot; 줄에 나와요. 이름이 빈 줄은 저장되지 않아요.
        </p>

        {days.map((list, d) => (
          <div key={d} className="rounded-xl border border-ink/[0.08] p-2.5">
            <div className="flex items-center justify-between pb-1.5">
              <span className={`text-xs font-bold ${d === 6 ? "text-rose" : d === 5 ? "text-indigo" : "text-ink/75"}`}>
                {DAYS[d]}요일
              </span>
              <div className="flex items-center gap-2">
                {d === 0 && (
                  <button type="button" onClick={copyMonToWeekdays} className="text-[11px] text-ink/50 hover:text-indigo">
                    화~금에 복사
                  </button>
                )}
                <button type="button" onClick={() => addRow(d)} className="text-[11px] font-semibold text-indigo hover:underline">
                  + 추가
                </button>
              </div>
            </div>
            {list.length === 0 ? (
              <p className="text-[11px] text-ink/35 py-1">일정 없음</p>
            ) : (
              <div className="space-y-1.5">
                {list.map((r, i) => (
                  <div key={i} className="grid grid-cols-[72px_58px_10px_58px_minmax(0,1fr)_22px] items-center gap-1">
                    <select
                      value={r.kind}
                      onChange={(e) => setRow(d, i, { kind: e.target.value as RoutineKind })}
                      className={`${input} px-1`}
                    >
                      {ROUTINE_KINDS.map((k) => (
                        <option key={k.key} value={k.key}>
                          {k.label}
                        </option>
                      ))}
                    </select>
                    <input value={r.start} onChange={(e) => setRow(d, i, { start: e.target.value })} placeholder="시작" className={`${input} px-1.5`} />
                    <span className="text-center text-ink/40 text-xs">~</span>
                    <input value={r.end} onChange={(e) => setRow(d, i, { end: e.target.value })} placeholder="끝" className={`${input} px-1.5`} />
                    <input value={r.label} onChange={(e) => setRow(d, i, { label: e.target.value })} placeholder="이름 (예: 영어 학원)" className={input} />
                    <button
                      type="button"
                      onClick={() => delRow(d, i)}
                      className="h-6 w-6 rounded text-ink/40 hover:bg-rose/10 hover:text-rose"
                      aria-label="이 줄 삭제"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {error && <p className="text-xs text-rose">{error}</p>}

        {routine && (
          <div className="pt-1 text-right">
            <button type="button" onClick={removeAll} disabled={saving} className="text-[11px] text-ink/45 hover:text-rose">
              고정 일정 전체 삭제
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
