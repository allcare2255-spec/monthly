"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ReviewStatus } from "@/lib/review/store";

type Item = {
  id: string;
  /** 발송 예약 시각 (ISO) */
  at: string;
  studentName: string | null;
  mentorName: string | null;
  unit: string;
  code: string;
  status: ReviewStatus;
};

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/** ISO → 한국 시간 { key: YYYY-MM-DD, time: HH:MM } */
function kst(iso: string) {
  const k = new Date(new Date(iso).getTime() + 9 * 3600e3);
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    key: `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())}`,
    time: `${p(k.getUTCHours())}:${p(k.getUTCMinutes())}`,
  };
}

const dayKey = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** YYYY-MM-DD → UTC 자정 Date (달력 계산용) */
const toDate = (key: string) => new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)));
const toKey = (d: Date) => dayKey(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const addDays = (key: string, n: number) => {
  const d = toDate(key);
  d.setUTCDate(d.getUTCDate() + n);
  return toKey(d);
};

type Mode = "week" | "month";

export function SendCalendarView({ items }: { items: Item[] }) {
  const today = kst(new Date().toISOString()).key;
  // 기준 날짜: 주간은 이 날짜가 든 주, 월간은 이 날짜가 든 달
  const [anchor, setAnchor] = useState(today);
  const [mode, setMode] = useState<Mode>("week");
  const [mentor, setMentor] = useState("");
  const ym = { y: +anchor.slice(0, 4), m: +anchor.slice(5, 7) - 1 };

  const mentors = useMemo(
    () => Array.from(new Set(items.map((i) => i.mentorName).filter(Boolean) as string[])).sort(),
    [items]
  );

  // 날짜별로 묶고, 하루 안에서는 시각 순
  const byDay = useMemo(() => {
    const map = new Map<string, (Item & { time: string })[]>();
    for (const it of items) {
      if (mentor && it.mentorName !== mentor) continue;
      const { key, time } = kst(it.at);
      const list = map.get(key) ?? [];
      list.push({ ...it, time });
      map.set(key, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.time.localeCompare(b.time));
    return map;
  }, [items, mentor]);

  // 보여 줄 칸 (날짜 키, 빈칸은 null). 일요일 시작
  const cells = useMemo(() => {
    if (mode === "week") {
      const sun = addDays(anchor, -toDate(anchor).getUTCDay());
      return Array.from({ length: 7 }, (_, i) => addDays(sun, i));
    }
    const first = new Date(Date.UTC(ym.y, ym.m, 1)).getUTCDay();
    const days = new Date(Date.UTC(ym.y, ym.m + 1, 0)).getUTCDate();
    const out: (string | null)[] = Array(first).fill(null);
    for (let d = 1; d <= days; d++) out.push(dayKey(ym.y, ym.m, d));
    while (out.length % 7) out.push(null);
    return out;
  }, [mode, anchor, ym.y, ym.m]);

  const rangeCount = cells.reduce<number>((n, k) => n + (k ? byDay.get(k)?.length ?? 0 : 0), 0);
  const upcoming = useMemo(
    () => [...byDay.values()].flat().filter((i) => i.status === "발송 대기 중").length,
    [byDay]
  );

  const move = (delta: number) =>
    setAnchor((a) => {
      if (mode === "week") return addDays(a, 7 * delta);
      const t = +a.slice(5, 7) - 1 + delta;
      return dayKey(+a.slice(0, 4) + Math.floor(t / 12), ((t % 12) + 12) % 12, 1);
    });

  const md = (k: string) => `${+k.slice(5, 7)}/${+k.slice(8, 10)}`;
  const title =
    mode === "week" ? `${md(cells[0]!)} ~ ${md(cells[6]!)}` : `${ym.y}년 ${ym.m + 1}월`;
  const unit = mode === "week" ? "주" : "달";
  const btn = "rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm hover:border-indigo";

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[11px] uppercase tracking-[0.25em] text-indigo font-semibold">Schedule</div>
        <h1 className="text-3xl font-extrabold text-gradient mt-1">예약 메시지 일정</h1>
        <p className="text-ink/55 mt-2 text-sm">
          복습 테스트 상세 화면에서 넣은 발송 예약(카톡 예약 메시지)을 날짜별로 봅니다. 시각이 지난 예약은 흐리게 남습니다. 누르면 그 테스트로 갑니다.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-ink/10 bg-white p-0.5">
          {(["week", "month"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === m ? "bg-indigo text-white" : "text-ink/55 hover:text-ink"}`}
            >
              {m === "week" ? "주간" : "월간"}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => move(-1)} className={btn}>
          ← 이전 {unit}
        </button>
        <div className="min-w-[7.5rem] text-center text-lg font-extrabold text-ink tabular-nums">{title}</div>
        <button type="button" onClick={() => move(1)} className={btn}>
          다음 {unit} →
        </button>
        <button type="button" onClick={() => setAnchor(today)} className={`${btn} text-ink/60`}>
          이번 {unit}
        </button>
        <select
          value={mentor}
          onChange={(e) => setMentor(e.target.value)}
          className="rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm"
        >
          <option value="">모든 멘토</option>
          {mentors.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
        <div className="ml-auto text-xs text-ink/50">
          이번 {unit} 예약 <b className="text-ink tabular-nums">{rangeCount}</b>건 · 아직 안 보낸 예약 전체{" "}
          <b className="text-sky-700 tabular-nums">{upcoming}</b>건
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-ink/5 overflow-hidden">
        <div className="grid grid-cols-7 border-b border-ink/5 bg-ink/[0.02]">
          {WEEK.map((w, i) => (
            <div
              key={w}
              className={`px-2 py-2 text-center text-xs font-semibold ${i === 0 ? "text-rose" : i === 6 ? "text-indigo" : "text-ink/55"}`}
            >
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((key, i) => {
            const d = key ? +key.slice(8, 10) : null;
            const list = key ? byDay.get(key) ?? [] : [];
            const week = mode === "week";
            const isToday = key === today;
            return (
              <div
                key={i}
                className={`${week ? "min-h-[24rem]" : "min-h-[7.5rem]"} border-b border-r border-ink/5 p-1.5 ${d ? "" : "bg-ink/[0.015]"} ${isToday ? "bg-sky-50/60" : ""}`}
              >
                {d && (
                  <>
                    <div
                      className={`text-xs font-semibold mb-1 ${
                        isToday
                          ? "inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-600 text-white"
                          : i % 7 === 0
                            ? "text-rose"
                            : i % 7 === 6
                              ? "text-indigo"
                              : "text-ink/60"
                      }`}
                    >
                      {week && key && +key.slice(5, 7) - 1 !== ym.m ? md(key) : d}
                    </div>
                    <div className="space-y-1">
                      {list.map((it) => {
                        const waiting = it.status === "발송 대기 중";
                        return (
                          <Link
                            key={it.id}
                            href={`/mentor/review/${it.id}?from=calendar`}
                            title={`${it.time} ${it.studentName ?? ""} · ${it.unit} (${it.status})`}
                            className={`block rounded-md leading-tight transition ${week ? "px-2 py-1.5 text-xs" : "px-1.5 py-1 text-[11px]"} ${
                              waiting
                                ? "bg-sky-100 text-sky-900 hover:bg-sky-200"
                                : "bg-ink/[0.04] text-ink/45 hover:bg-ink/[0.08]"
                            }`}
                          >
                            <div className={`font-bold ${week ? "" : "truncate"}`}>
                              {it.time} {it.studentName ?? "(학생 없음)"}
                            </div>
                            <div className={week ? "mt-0.5 break-keep" : "truncate"}>{it.unit}</div>
                            {week && (
                              <div className="mt-0.5 text-[11px] opacity-70">
                                {it.mentorName ?? ""} · {it.code}
                              </div>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink/50">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-sky-100" /> 아직 안 보냄 (발송 대기 중)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-ink/[0.06]" /> 예약 시각 지남 (지금 상태는 눌러서 확인)
        </span>
      </div>
    </div>
  );
}
