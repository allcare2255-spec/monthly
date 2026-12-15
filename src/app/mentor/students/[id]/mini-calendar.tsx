"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { categoryName, categoryOf, type ScheduleEvent } from "@/lib/schedule/types";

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

/** 학생 화면 오른쪽: 이 학생 일정만 보는 작은 달력 (보기 전용, 고치기는 달력 메뉴에서) */
export function MiniCalendar({ events }: { events: ScheduleEvent[] }) {
  const today = todayStr();
  const [month, setMonth] = useState(today.slice(0, 7) + "-01");
  const [picked, setPicked] = useState(today);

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
    <section className="rounded-2xl bg-white border border-ink/5 shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-ink/5 px-5 py-3.5">
        <h2 className="text-base font-bold text-ink">달력</h2>
        <Link href="/mentor/calendar" className="text-xs font-semibold text-indigo hover:underline">
          달력에서 보기 →
        </Link>
      </div>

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
                className={`min-h-[58px] p-1 text-left align-top transition ${
                  isPicked ? "bg-indigo/[0.06]" : "bg-white hover:bg-ink/[0.02]"
                } ${inMonth ? "" : "opacity-40"}`}
              >
                <div
                  className={`text-[11px] font-semibold leading-none mb-1 ${
                    isToday
                      ? "inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo px-1 text-white"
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
                        ev.done ? "line-through opacity-60" : ""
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

        {/* 고른 날 일정 */}
        <div className="mt-3">
          <div className="text-xs font-bold text-ink/70 pb-1.5">
            {pDate.getUTCMonth() + 1}/{pDate.getUTCDate()}({WEEK[pDate.getUTCDay()]})
            {picked === today && <span className="ml-1 text-indigo">오늘</span>}
          </div>
          {pickedList.length === 0 ? (
            <p className="text-xs text-ink/40 py-2">일정이 없습니다.</p>
          ) : (
            <div className="space-y-1.5">
              {pickedList.map((ev, j) => (
                <div key={j} className={`rounded-lg border px-2.5 py-1.5 ${categoryOf(ev.category).chip}`}>
                  <div className={`text-xs font-semibold ${ev.done ? "line-through opacity-60" : ""}`}>{ev.title}</div>
                  <div className="text-[11px] opacity-75">
                    {categoryName(ev)}
                    {ev.time ? ` · ${ev.time}` : ""}
                  </div>
                  {ev.memo && <div className="text-[11px] opacity-75 mt-0.5 whitespace-pre-line">{ev.memo}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
