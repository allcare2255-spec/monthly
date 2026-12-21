"use client";

import { useMemo, useState } from "react";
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

/** 테스트 이름에서 과목명만: '한국사1_세도 정치의...' → '한국사1' */
const subjectOf = (unit: string) => unit.split("_")[0].trim() || unit;

/** 하루 목록을 학생별로 묶기 (처음 나온 순서 유지) */
function groupByStudent<T extends Item>(list: T[]) {
  const map = new Map<string, { key: string; studentName: string | null; mentorName: string | null; items: T[] }>();
  for (const it of list) {
    const key = `${it.mentorName ?? ""}|${it.studentName ?? ""}`;
    const g = map.get(key) ?? { key, studentName: it.studentName, mentorName: it.mentorName, items: [] };
    g.items.push(it);
    map.set(key, g);
  }
  return [...map.values()];
}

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

/** 요일 칸 아래 자유 메모: 고치면 '저장' 버튼이 켜지고, 누르면 저장 */
function DayMemo({ day, initial, onSaved }: { day: string; initial: string; onSaved: (body: string) => void }) {
  const [saved, setSaved] = useState(initial);
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = text !== saved;

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/admin/send-memo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ day, body: text }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "저장 실패");
      setSaved(text);
      onSaved(text);
      setMsg("저장됨");
    } catch (e: any) {
      setMsg(e.message || "저장 실패");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-auto pt-2">
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setMsg(null);
        }}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && dirty && !busy) save();
        }}
        rows={5}
        placeholder="메모"
        className={`w-full resize-y rounded-lg border bg-amber-50/60 px-2 py-1.5 text-xs leading-snug text-ink outline-none focus:border-indigo ${dirty ? "border-amber-300" : "border-ink/10"}`}
      />
      <div className="mt-1 flex items-center justify-end gap-2">
        {msg && <span className={`text-[11px] ${msg === "저장됨" ? "text-emerald-600" : "text-rose"}`}>{msg}</span>}
        {dirty && (
          <button
            type="button"
            onClick={() => setText(saved)}
            disabled={busy}
            className="rounded-md px-2 py-1 text-[11px] text-ink/50 hover:text-ink"
          >
            취소
          </button>
        )}
        <button
          type="button"
          onClick={save}
          disabled={!dirty || busy}
          className="rounded-md bg-indigo px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-30"
        >
          {busy ? "저장 중" : "저장"}
        </button>
      </div>
    </div>
  );
}

export function SendCalendarView({ items, memos: initialMemos }: { items: Item[]; memos: Record<string, string> }) {
  // 저장한 메모를 기억해 두어 주를 넘겼다 돌아와도 그대로 보이게
  const [memos, setMemos] = useState(initialMemos);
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
          복습 테스트 상세 화면에서 넣은 발송 예약(카톡 예약 메시지)을 날짜별로 봅니다. 날짜가 지난 예약은 흐리게 남습니다. 학생마다 카드 하나에 과목명만 모아 보여 줍니다.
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
                className={`${week ? "min-h-[24rem]" : "min-h-[7.5rem]"} border-b border-r border-ink/5 p-1.5 flex flex-col ${d ? "" : "bg-ink/[0.015]"} ${isToday ? "bg-sky-50/60" : ""}`}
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
                      {groupByStudent(list).map((g) => {
                        // 한 학생이라도 아직 안 보낸 게 있으면 하늘색
                        const waiting = g.items.some((it) => it.status === "발송 대기 중");
                        return (
                          <div
                            key={g.key}
                            title={g.items.map((it) => `${it.unit} (${it.status})`).join("\n")}
                            className={`rounded-md leading-tight ${week ? "px-2 py-1.5 text-xs" : "px-1.5 py-1 text-[11px]"} ${
                              waiting ? "bg-sky-100 text-sky-900" : "bg-ink/[0.04] text-ink/45"
                            }`}
                          >
                            <div className={`font-bold ${week ? "" : "truncate"}`}>{g.studentName ?? "(학생 없음)"}</div>
                            {week ? (
                              <ol className="mt-0.5 space-y-0.5">
                                {g.items.map((it, n) => (
                                  <li key={it.id} className="break-keep">
                                    {n + 1}. {subjectOf(it.unit)}
                                  </li>
                                ))}
                              </ol>
                            ) : (
                              <div className="truncate">{g.items.map((it) => subjectOf(it.unit)).join(", ")}</div>
                            )}
                            {week && g.mentorName && <div className="mt-0.5 text-[11px] opacity-70">{g.mentorName}</div>}
                          </div>
                        );
                      })}
                    </div>
                    {week && key && <DayMemo key={key} day={key} initial={memos[key] ?? ""} onSaved={(b) => setMemos((m) => ({ ...m, [key]: b }))} />}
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
          <span className="inline-block h-3 w-3 rounded bg-ink/[0.06]" /> 예약 날짜 지남
        </span>
      </div>
    </div>
  );
}
