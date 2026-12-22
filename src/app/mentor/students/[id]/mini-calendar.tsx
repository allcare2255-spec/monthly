"use client";

import { useMemo, useState } from "react";
import { SCHEDULE_CATEGORIES, categoryName, categoryOf, isDoneOn, toggleDoneOn, type ScheduleEvent } from "@/lib/schedule/types";

// ── 날짜 도우미 (yyyy-mm-dd, UTC 계산으로 시간대 영향 없게) ──
const toDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const fmt = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
};
const addMonths = (s: string, n: number) => {
  const d = toDate(s);
  d.setUTCMonth(d.getUTCMonth() + n);
  return fmt(d);
};
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
function todayStr() {
  const now = new Date(Date.now() + 9 * 3600 * 1000);
  return fmt(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())));
}

/** 일정이 [from, to] 사이에 걸리는 날짜들 (달력 화면과 같은 규칙) */
function occurrences(ev: ScheduleEvent, from: string, to: string): string[] {
  const out: string[] = [];
  if (ev.repeatWeekly) {
    const until = ev.repeatUntil || addMonths(ev.date, 6);
    let d = ev.date;
    if (d < from) {
      const weeks = Math.floor((toDate(from).getTime() - toDate(d).getTime()) / (7 * 86400000));
      d = addDays(d, weeks * 7);
    }
    for (; d <= to && d <= until; d = addDays(d, 7)) if (d >= from) out.push(d);
    return out;
  }
  const end = ev.endDate && ev.endDate > ev.date ? ev.endDate : ev.date;
  for (let d = ev.date > from ? ev.date : from; d <= end && d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

type Draft = Omit<ScheduleEvent, "id" | "studentId"> & { id?: string };

/** 학생 화면 오른쪽: 이 학생 일정만 보는 작은 달력. 날짜를 골라 추가·수정·삭제 (달력 메뉴와 같은 저장소) */
export function MiniCalendar({ studentId, events: initialEvents }: { studentId: string; events: ScheduleEvent[] }) {
  const today = todayStr();
  const [month, setMonth] = useState(today.slice(0, 7) + "-01");
  const [picked, setPicked] = useState(today);
  const [events, setEvents] = useState<ScheduleEvent[]>(initialEvents);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function post(payload: object) {
    const res = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, ...payload }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
    return j;
  }

  function openNew() {
    setError(null);
    setDraft({
      category: "exam",
      categoryLabel: null,
      title: "",
      date: picked,
      endDate: null,
      time: "",
      memo: "",
      repeatWeekly: false,
      repeatUntil: null,
      done: false,
    });
  }
  function openEdit(ev: ScheduleEvent) {
    setError(null);
    setDraft({ ...ev, time: ev.time ?? "", memo: ev.memo ?? "" });
  }

  async function save() {
    if (!draft) return;
    if (!draft.title.trim()) return setError("일정 이름을 적어주세요");
    setSaving(true);
    setError(null);
    try {
      const j = await post({ action: "upsert", event: { ...draft, studentId } });
      setEvents((prev) => [...prev.filter((e) => e.id !== j.event.id), j.event]);
      setPicked(j.event.date);
      setMonth(j.event.date.slice(0, 8) + "01");
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했습니다");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!draft?.id) return;
    if (!confirm(`'${draft.title}' 일정을 삭제할까요?`)) return;
    setSaving(true);
    try {
      await post({ action: "delete", id: draft.id });
      setEvents((prev) => prev.filter((e) => e.id !== draft.id));
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제하지 못했습니다");
    } finally {
      setSaving(false);
    }
  }

  /** 완료 표시: 매주 반복 일정은 고른 날짜(day)만 바뀐다 */
  async function toggleDone(ev: ScheduleEvent, day: string) {
    const next = toggleDoneOn(ev, day);
    setEvents((prev) => prev.map((e) => (e.id === ev.id ? next : e)));
    try {
      await post({ action: "upsert", event: next });
    } catch {
      setEvents((prev) => prev.map((e) => (e.id === ev.id ? ev : e)));
    }
  }

  // 달력 칸: 그 달 1일이 있는 주의 일요일부터 6주
  const first = month;
  const gridStart = addDays(first, -toDate(first).getUTCDay());
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const gridEnd = cells[41];

  const byDay = useMemo(() => {
    const m = new Map<string, ScheduleEvent[]>();
    for (const ev of events) {
      for (const d of occurrences(ev, gridStart, gridEnd)) {
        if (!m.has(d)) m.set(d, []);
        m.get(d)!.push(ev);
      }
    }
    m.forEach((list) => list.sort((a, b) => (a.time || "99").localeCompare(b.time || "99")));
    return m;
  }, [events, gridStart, gridEnd]);

  const pickedList = useMemo(() => {
    return events
      .filter((ev) => occurrences(ev, picked, picked).length > 0)
      .sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
  }, [events, picked]);

  const mDate = toDate(month);
  const pDate = toDate(picked);

  return (
    <section className="space-y-3">
      <div className="border-b border-ink/5">
        <h2 className="text-base font-bold text-ink">달력</h2>
      </div>
      <div className="rounded-2xl bg-white border border-ink/5 shadow-sm">

      <div className="p-4">
        {/* 월 이동 */}
        <div className="flex items-center justify-between pb-2">
          <button
            type="button"
            onClick={() => setMonth(addMonths(month, -1))}
            className="h-7 w-7 rounded-md text-ink/50 hover:bg-ink/5"
            aria-label="이전 달"
          >
            ‹
          </button>
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-ink">
              {mDate.getUTCFullYear()}년 {mDate.getUTCMonth() + 1}월
            </span>
            <button
              type="button"
              onClick={() => {
                setMonth(today.slice(0, 7) + "-01");
                setPicked(today);
              }}
              className="rounded-md border border-ink/10 px-1.5 py-0.5 text-[11px] text-ink/60 hover:bg-ink/5"
            >
              오늘
            </button>
          </div>
          <button
            type="button"
            onClick={() => setMonth(addMonths(month, 1))}
            className="h-7 w-7 rounded-md text-ink/50 hover:bg-ink/5"
            aria-label="다음 달"
          >
            ›
          </button>
        </div>

        {/* 요일 */}
        <div className="grid grid-cols-7 text-center text-[11px] font-semibold pb-1">
          {WEEK.map((w, i) => (
            <div key={w} className={i === 0 ? "text-rose" : i === 6 ? "text-indigo" : "text-ink/50"}>
              {w}
            </div>
          ))}
        </div>

        {/* 날짜 칸 */}
        <div className="grid grid-cols-7 gap-px rounded-lg overflow-hidden bg-ink/[0.06] border border-ink/[0.06]">
          {cells.map((d) => {
            const inMonth = d.slice(0, 7) === month.slice(0, 7);
            const list = byDay.get(d) ?? [];
            const isToday = d === today;
            const isPicked = d === picked;
            const wd = toDate(d).getUTCDay();
            return (
              <button
                type="button"
                key={d}
                onClick={() => setPicked(d)}
                className={`flex flex-col justify-start min-h-[58px] p-1 text-left transition ${
                  isPicked ? "bg-indigo/[0.06]" : "bg-white hover:bg-ink/[0.02]"
                } ${inMonth ? "" : "opacity-40"}`}
              >
                <div
                  className={`flex h-4 items-center text-[11px] font-semibold leading-none mb-1 ${
                    isToday
                      ? "self-start min-w-4 justify-center rounded-full bg-indigo px-1 text-white"
                      : wd === 0
                        ? "text-rose"
                        : wd === 6
                          ? "text-indigo"
                          : "text-ink/70"
                  }`}
                >
                  {toDate(d).getUTCDate()}
                </div>
                <div className="space-y-0.5">
                  {list.slice(0, 2).map((ev, j) => (
                    <div
                      key={j}
                      className={`truncate rounded border px-1 text-[9.5px] leading-[14px] ${categoryOf(ev.category).chip} ${
                        isDoneOn(ev, d) ? "line-through opacity-60" : ""
                      }`}
                    >
                      {ev.title}
                    </div>
                  ))}
                  {list.length > 2 && <div className="text-[9.5px] text-ink/45 pl-0.5">+{list.length - 2}</div>}
                </div>
              </button>
            );
          })}
        </div>

        {/* 고른 날 일정 + 추가·수정 */}
        <div className="mt-3">
          <div className="flex items-center justify-between pb-1.5">
            <div className="text-xs font-bold text-ink/70">
              {pDate.getUTCMonth() + 1}/{pDate.getUTCDate()}({WEEK[pDate.getUTCDay()]})
              {picked === today && <span className="ml-1 text-indigo">오늘</span>}
            </div>
            {!draft && (
              <button type="button" onClick={openNew} className="text-xs font-semibold text-indigo hover:underline">
                + 일정 추가
              </button>
            )}
          </div>

          {draft ? (
            <EventForm
              draft={draft}
              setDraft={setDraft}
              saving={saving}
              error={error}
              onSave={save}
              onCancel={() => setDraft(null)}
              onDelete={draft.id ? remove : undefined}
            />
          ) : pickedList.length === 0 ? (
            <p className="text-xs text-ink/40 py-2">일정이 없습니다.</p>
          ) : (
            <div className="space-y-1.5">
              {pickedList.map((ev) => (
                <div key={ev.id} className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 ${categoryOf(ev.category).chip}`}>
                  <input
                    type="checkbox"
                    checked={isDoneOn(ev, picked)}
                    onChange={() => toggleDone(ev, picked)}
                    className="mt-0.5 h-3.5 w-3.5 accent-indigo"
                    aria-label="완료"
                  />
                  <button type="button" onClick={() => openEdit(ev)} className="min-w-0 flex-1 text-left" title="눌러서 수정">
                    <div className={`text-xs font-semibold ${isDoneOn(ev, picked) ? "line-through opacity-60" : ""}`}>{ev.title}</div>
                    <div className="text-[11px] opacity-75">
                      {categoryName(ev)}
                      {ev.time ? ` · ${ev.time}` : ""}
                      {ev.repeatWeekly ? " · 매주" : ""}
                    </div>
                    {ev.memo && <div className="text-[11px] opacity-75 mt-0.5 whitespace-pre-line">{ev.memo}</div>}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
    </section>
  );
}

/** 일정 추가·수정 칸 (달력 메뉴의 일정 창과 같은 항목) */
function EventForm({
  draft,
  setDraft,
  saving,
  error,
  onSave,
  onCancel,
  onDelete,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  saving: boolean;
  error: string | null;
  onSave: () => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const input =
    "h-8 w-full rounded-md border border-ink/15 bg-white px-2 text-xs text-ink placeholder:text-ink/35 focus:outline-none focus:border-indigo";
  const lbl = "text-[11px] font-semibold text-ink/55";
  return (
    <div className="rounded-xl border border-indigo/30 bg-indigo/[0.02] p-3 space-y-2.5">
      <div className="flex flex-wrap gap-1">
        {SCHEDULE_CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => set({ category: c.key })}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${
              draft.category === c.key ? c.chip + " font-semibold" : "border-ink/10 bg-white text-ink/55"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
            {c.label}
          </button>
        ))}
      </div>
      {draft.category === "etc" && (
        <input
          value={draft.categoryLabel ?? ""}
          onChange={(e) => set({ categoryLabel: e.target.value })}
          placeholder="분류 이름 (예: 병원, 대회)"
          className={input}
        />
      )}
      <input value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="일정 이름" className={input} />
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className={lbl}>날짜</span>
          <input type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} className={input} />
        </label>
        <label className="space-y-1">
          <span className={lbl}>시간</span>
          <input value={draft.time ?? ""} onChange={(e) => set({ time: e.target.value })} placeholder="예: 19:00" className={input} />
        </label>
        {!draft.repeatWeekly && (
          <label className="space-y-1">
            <span className={lbl}>끝나는 날 (여러 날일 때)</span>
            <input
              type="date"
              value={draft.endDate ?? ""}
              onChange={(e) => set({ endDate: e.target.value || null })}
              className={input}
            />
          </label>
        )}
        {draft.repeatWeekly && (
          <label className="space-y-1">
            <span className={lbl}>반복 끝 (비우면 6개월)</span>
            <input
              type="date"
              value={draft.repeatUntil ?? ""}
              onChange={(e) => set({ repeatUntil: e.target.value || null })}
              className={input}
            />
          </label>
        )}
        <label className="flex items-end gap-1.5 pb-2 text-xs text-ink/70">
          <input
            type="checkbox"
            checked={!!draft.repeatWeekly}
            onChange={(e) => set({ repeatWeekly: e.target.checked })}
            className="h-3.5 w-3.5 accent-indigo"
          />
          매주 반복
        </label>
      </div>
      <textarea
        value={draft.memo ?? ""}
        onChange={(e) => set({ memo: e.target.value })}
        placeholder="메모 (범위, 준비물 등)"
        rows={2}
        className="w-full rounded-md border border-ink/15 bg-white px-2 py-1.5 text-xs text-ink placeholder:text-ink/35 focus:outline-none focus:border-indigo"
      />
      {error && <p className="text-xs text-rose">{error}</p>}
      <div className="flex items-center justify-between">
        {onDelete ? (
          <button type="button" onClick={onDelete} disabled={saving} className="text-[11px] text-ink/45 hover:text-rose">
            삭제
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="rounded-lg border border-ink/10 px-2.5 py-1 text-xs font-semibold text-ink/60 hover:bg-ink/5"
          >
            취소
          </button>
          <button type="button" onClick={onSave} disabled={saving} className="btn-gradient rounded-lg px-3 py-1 text-xs font-semibold">
            {saving ? "저장 중…" : "저장"}
          </button>
        </div>
      </div>
    </div>
  );
}
