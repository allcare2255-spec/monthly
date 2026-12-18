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

export function SendCalendarView({ items }: { items: Item[] }) {
  const today = kst(new Date().toISOString()).key;
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [mentor, setMentor] = useState("");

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

  // 이번 달 칸 (앞뒤 빈칸 포함, 일요일 시작)
  const cells = useMemo(() => {
    const first = new Date(Date.UTC(ym.y, ym.m, 1)).getUTCDay();
    const days = new Date(Date.UTC(ym.y, ym.m + 1, 0)).getUTCDate();
    const out: (number | null)[] = Array(first).fill(null);
    for (let d = 1; d <= days; d++) out.push(d);
    while (out.length % 7) out.push(null);
    return out;
  }, [ym]);

  const monthCount = cells.reduce<number>(
    (n, d) => n + (d ? byDay.get(dayKey(ym.y, ym.m, d))?.length ?? 0 : 0),
    0
  );
  const upcoming = useMemo(
    () => [...byDay.values()].flat().filter((i) => i.status === "발송 대기 중").length,
    [byDay]
  );

  const move = (delta: number) =>
    setYm(({ y, m }) => {
      const t = m + delta;
      return { y: y + Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
    });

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
        <button type="button" onClick={() => move(-1)} className="rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm hover:border-indigo">
          ← 이전 달
        </button>
        <div className="min-w-[7.5rem] text-center text-lg font-extrabold text-ink tabular-nums">
          {ym.y}년 {ym.m + 1}월
        </div>
        <button type="button" onClick={() => move(1)} className="rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm hover:border-indigo">
          다음 달 →
        </button>
        <button
          type="button"
          onClick={() => setYm({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 })}
          className="rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm text-ink/60 hover:border-indigo"
        >
          이번 달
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
          이번 달 예약 <b className="text-ink tabular-nums">{monthCount}</b>건 · 아직 안 보낸 예약 전체{" "}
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
          {cells.map((d, i) => {
            const key = d ? dayKey(ym.y, ym.m, d) : "";
            const list = d ? byDay.get(key) ?? [] : [];
            const isToday = key === today;
            return (
              <div
                key={i}
                className={`min-h-[7.5rem] border-b border-r border-ink/5 p-1.5 ${d ? "" : "bg-ink/[0.015]"} ${isToday ? "bg-sky-50/60" : ""}`}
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
                      {d}
                    </div>
                    <div className="space-y-1">
                      {list.map((it) => {
                        const waiting = it.status === "발송 대기 중";
                        return (
                          <Link
                            key={it.id}
                            href={`/mentor/review/${it.id}?from=calendar`}
                            title={`${it.time} ${it.studentName ?? ""} · ${it.unit} (${it.status})`}
                            className={`block rounded-md px-1.5 py-1 text-[11px] leading-tight transition ${
                              waiting
                                ? "bg-sky-100 text-sky-900 hover:bg-sky-200"
                                : "bg-ink/[0.04] text-ink/45 hover:bg-ink/[0.08]"
                            }`}
                          >
                            <div className="font-bold truncate">
                              {it.time} {it.studentName ?? "(학생 없음)"}
                            </div>
                            <div className="truncate">{it.unit}</div>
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
