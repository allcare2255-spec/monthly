"use client";

import { useMemo, useState, type ReactNode } from "react";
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
  /** 예약: 발송 예약으로 준 것, 바로: 관리자가 링크 복사해 준 것, 멘토: 멘토가 링크 복사해 준 것 */
  kind: Kind;
};

type Kind = "예약" | "바로" | "멘토";

/** 제공 방식별 순서·뱃지·색 */
const KINDS: Record<Kind, { order: number; label: string; badge: string; card: string }> = {
  예약: { order: 0, label: "예약", badge: "bg-rose-500", card: "bg-rose-50 text-rose-900 ring-1 ring-rose-200" },
  바로: { order: 1, label: "제공", badge: "bg-blue-600", card: "bg-blue-100 text-blue-900 ring-1 ring-blue-200" },
  멘토: { order: 2, label: "멘토 제공", badge: "bg-emerald-600", card: "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200" },
};

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/** 테스트 이름에서 과목명만: '한국사1_세도 정치의...' → '한국사1' */
const subjectOf = (unit: string) => unit.split("_")[0].trim() || unit;

/** 하루 목록을 학생별로 묶기 (처음 나온 순서 유지). 제공 방식(예약·바로·멘토)이 다르면 카드를 따로 */
function groupByStudent<T extends Item>(list: T[]) {
  const map = new Map<string, { key: string; kind: Kind; studentName: string | null; mentorName: string | null; items: T[] }>();
  for (const it of list) {
    const key = `${it.mentorName ?? ""}|${it.studentName ?? ""}|${it.kind}`;
    const g = map.get(key) ?? { key, kind: it.kind, studentName: it.studentName, mentorName: it.mentorName, items: [] };
    g.items.push(it);
    map.set(key, g);
  }
  // 예약, 바로, 멘토 제공 순 (PDF 직접 넣은 건 그 아래)
  return [...map.values()].sort((x, y) => KINDS[x.kind].order - KINDS[y.kind].order);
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

export type MemoEntry = { student: string; subjects: string[]; done?: boolean };

/** 다 푼 카드 색 (예약·바로·PDF 공통) */
const DONE_CARD = "bg-gray-100 text-gray-500 ring-1 ring-gray-200";

/** 카드 오른쪽 위 뱃지: 제공 방식, 다 풀었으면 회색으로 바꾸고 그 밑에 '완료' */
function Badges({ label, color, done }: { label: string; color: string; done: boolean }) {
  const base = "rounded px-1 text-[10px] font-semibold text-white";
  return (
    <span className="ml-auto flex shrink-0 flex-col items-end gap-0.5">
      <span className={`${base} ${done ? "bg-gray-400" : color}`}>{label}</span>
      {done && <span className={`${base} bg-gray-500`}>완료</span>}
    </span>
  );
}

/** 직접 넣은 카드 모양 (예약 카드와 같은 모양, 노란색) */
/** 직접 넣는 건 다 PDF라서 과목명의 'PDF'는 빼고 뱃지로 보여 준다: '수학 PDF 2개' → '수학 2개' */
const stripPdf = (s: string) => s.replace(/\s*PDF\s*/gi, " ").replace(/\s+/g, " ").trim() || s;

function EntryCard({ e, week }: { e: MemoEntry; week: boolean }) {
  const subjects = e.subjects.map(stripPdf);
  return (
    <>
      <div className={`flex items-start gap-1 font-bold ${week ? "" : "truncate"}`}>
        <span className="truncate">{e.student || "(학생 없음)"}</span>
        {week && <Badges label="PDF" color="bg-amber-500" done={!!e.done} />}
      </div>
      {week ? (
        <ol className="mt-0.5 space-y-0.5">
          {subjects.map((s, n) => (
            <li key={n} className="break-keep">
              {n + 1}. {s}
            </li>
          ))}
        </ol>
      ) : (
        <div className="truncate">{subjects.join(", ")}</div>
      )}
    </>
  );
}

/**
 * 요일 칸 아래: 관리자가 직접 넣는 학생·과목 카드.
 * '+ 직접 추가'로 학생 이름과 과목(한 줄에 하나)을 넣어 저장, 카드마다 고치기·지우기.
 */
function DayEntries({
  day,
  entries,
  studentNames,
  doneCards,
  onSaved,
}: {
  day: string;
  entries: MemoEntry[];
  studentNames: string[];
  /** 다 푼 테스트 카드: 안 푼 PDF 카드보다 아래에 끼워 넣는다 */
  doneCards: ReactNode;
  onSaved: (list: MemoEntry[]) => void;
}) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [student, setStudent] = useState("");
  const [subjects, setSubjects] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const open = (i: number | "new") => {
    const e = i === "new" ? null : entries[i];
    setStudent(e?.student ?? "");
    setSubjects(e?.subjects.join("\n") ?? "");
    setErr(null);
    setEditing(i);
  };

  async function save(list: MemoEntry[], keepEditing = false) {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/admin/send-memo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ day, entries: list }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "저장 실패");
      onSaved(list);
      if (!keepEditing) setEditing(null);
    } catch (e: any) {
      setErr(e.message || "저장 실패");
    } finally {
      setBusy(false);
    }
  }

  const submit = () => {
    const entry: MemoEntry = {
      // 고쳐도 완료 체크는 그대로
      ...(typeof editing === "number" && entries[editing]?.done ? { done: true } : {}),
      student: student.trim(),
      subjects: subjects.split("\n").map((s) => s.trim()).filter(Boolean),
    };
    if (!entry.student && !entry.subjects.length) return;
    const list = editing === "new" ? [...entries, entry] : entries.map((e, i) => (i === editing ? entry : e));
    save(list);
  };

  const input = "w-full rounded-md border border-ink/10 bg-white px-2 py-1 text-xs outline-none focus:border-indigo";

  const card = (e: MemoEntry, i: number) =>
    editing === i ? null : (
      <div key={i} className={`group rounded-md px-2 py-1.5 text-xs leading-tight ${e.done ? DONE_CARD : "bg-amber-50 text-amber-950 ring-1 ring-amber-200"}`}>
        <EntryCard e={e} week />
        <div className="mt-1 flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-[11px]">
          {/* PDF는 풀었는지 알 수 없어 관리자가 직접 체크 */}
          <label className="mr-auto inline-flex cursor-pointer items-center gap-1 font-semibold">
            <input
              type="checkbox"
              checked={!!e.done}
              disabled={busy}
              onChange={(ev) => {
                const done = ev.target.checked;
                save(entries.map((x, k) => (k === i ? { ...x, done } : x)), true);
              }}
              className="h-3 w-3 accent-gray-500"
            />
            완료
          </label>
          <button type="button" onClick={() => open(i)} disabled={busy} className="text-amber-800/70 hover:text-indigo">
            고치기
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (confirm(`${e.student || "이 카드"}를 지울까요?`)) save(entries.filter((_, k) => k !== i));
            }}
            className="text-amber-800/70 hover:text-rose"
          >
            지우기
          </button>
        </div>
      </div>
    );

  return (
    <div className="space-y-1">
      {entries.map((e, i) => (e.done ? null : card(e, i)))}
      {doneCards}
      {entries.map((e, i) => (e.done ? card(e, i) : null))}

      {editing !== null ? (
        <div className="rounded-md bg-amber-50/70 p-1.5 ring-1 ring-amber-300 space-y-1">
          <input
            value={student}
            onChange={(e) => setStudent(e.target.value)}
            list="send-memo-students"
            placeholder="학생 이름"
            className={input}
            autoFocus
          />
          <textarea
            value={subjects}
            onChange={(e) => setSubjects(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !busy) submit();
            }}
            rows={3}
            placeholder={"과목 (한 줄에 하나)\n한국사1\n통합과학1"}
            className={`${input} resize-y leading-snug`}
          />
          {err && <div className="text-[11px] text-rose">{err}</div>}
          <div className="flex justify-end gap-1.5">
            <button type="button" onClick={() => setEditing(null)} disabled={busy} className="rounded-md px-2 py-1 text-[11px] text-ink/50 hover:text-ink">
              취소
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={busy || (!student.trim() && !subjects.trim())}
              className="rounded-md bg-indigo px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-30"
            >
              {busy ? "저장 중" : "저장"}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => open("new")}
          className="w-full rounded-md border border-dashed border-ink/15 py-1.5 text-[11px] text-ink/45 hover:border-indigo hover:text-indigo"
        >
          + 직접 추가
        </button>
      )}
      {err && editing === null && <div className="text-[11px] text-rose">{err}</div>}
    </div>
  );
}

export function SendCalendarView({
  items,
  memos: initialMemos,
  studentNames,
}: {
  items: Item[];
  memos: Record<string, MemoEntry[]>;
  studentNames: string[];
}) {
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
        <h1 className="text-3xl font-extrabold text-gradient mt-1">복습 테스트 제공 일정</h1>
        <p className="text-ink/55 mt-2 text-sm">
          학생에게 복습 테스트를 준 날을 봅니다. 발송 예약을 넣은 테스트는 예약 날짜에, 바로 보낸 테스트는 링크를 복사한 날짜(다시 보냈으면 가장 최근)에 나옵니다. 학생마다 카드 하나에 과목명만 모아 보여 줍니다.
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
          이번 {unit} 제공 <b className="text-ink tabular-nums">{rangeCount}</b>건 · 아직 안 보낸 예약 전체{" "}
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
            const groups = groupByStudent(list);
            const isDone = (g: (typeof groups)[number]) => g.items.every((it) => it.status === "진행 완료");
            const groupCard = (g: (typeof groups)[number]) => {
              // 예약 제공은 빨강, 바로 제공은 파랑, 멘토 제공은 초록. 예약해 두고 아직 안 보낸 건 '발송 대기' 표시
              const waiting = g.items.some((it) => it.status === "발송 대기 중");
              // 카드 안 과목을 전부 제출했으면 회색 + '완료'
              const done = isDone(g);
              return (
                <div
                  key={g.key}
                  title={g.items.map((it) => `${it.unit} (${it.status})`).join("\n")}
                  className={`rounded-md leading-tight ${week ? "px-2 py-1.5 text-xs" : "px-1.5 py-1 text-[11px]"} ${
                    done ? DONE_CARD : KINDS[g.kind].card
                  }`}
                >
                  <div className={`flex items-start gap-1 font-bold ${week ? "" : "truncate"}`}>
                    <span className="truncate">{g.studentName ?? "(학생 없음)"}</span>
                    {week && (
                      <Badges
                        label={g.kind === "예약" && waiting ? "예약 · 발송 대기" : KINDS[g.kind].label}
                        color={KINDS[g.kind].badge}
                        done={done}
                      />
                    )}
                  </div>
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
            };
            // 다 푼 카드는 그날 칸의 맨 아래로
            const doneCards = groups.filter(isDone).map(groupCard);
            const pdfs = (key && memos[key]) || [];
            const pdfCard = (e: MemoEntry, n: number) => (
              <div key={n} className={`rounded-md px-1.5 py-1 text-[11px] leading-tight ${e.done ? DONE_CARD : "bg-amber-50 text-amber-950 ring-1 ring-amber-200"}`}>
                <EntryCard e={e} week={false} />
              </div>
            );
            return (
              <div
                key={i}
                className={`${week ? "min-h-[24rem]" : "min-h-[7.5rem]"} border-b border-r border-ink/5 p-1.5 flex flex-col ${d ? "" : "bg-ink/[0.015]"} ${isToday ? "bg-sky-50/60" : ""}`}
              >
                {d && (
                  <>
                    <div
                      className={`mb-1 flex h-5 items-center text-xs font-semibold ${
                        isToday
                          ? "w-5 justify-center rounded-full bg-sky-600 text-white"
                          : i % 7 === 0
                            ? "text-rose"
                            : i % 7 === 6
                              ? "text-indigo"
                              : "text-ink/60"
                      }`}
                    >
                      {week && key && +key.slice(5, 7) - 1 !== ym.m ? md(key) : d}
                    </div>
                    <div className="mb-1 space-y-1 empty:mb-0">{groups.filter((g) => !isDone(g)).map(groupCard)}</div>
                    {week && key && (
                      <DayEntries
                        key={key}
                        day={key}
                        entries={memos[key] ?? []}
                        studentNames={studentNames}
                        doneCards={doneCards}
                        onSaved={(list) => setMemos((m) => ({ ...m, [key]: list }))}
                      />
                    )}
                    {!week && doneCards.length + pdfs.length > 0 && (
                      <div className="space-y-1">
                        {pdfs.filter((e) => !e.done).map(pdfCard)}
                        {doneCards}
                        {pdfs.filter((e) => e.done).map(pdfCard)}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <datalist id="send-memo-students">
        {studentNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink/50">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-blue-100 ring-1 ring-blue-200" /> 제공 (관리자가 링크 복사한 날)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-emerald-50 ring-1 ring-emerald-200" /> 멘토 제공 (멘토가 링크 복사한 날)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-rose-50 ring-1 ring-rose-200" /> 예약 제공 (발송 예약 날짜, 아직 전이면 &apos;발송 대기&apos;)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-amber-50 ring-1 ring-amber-200" /> PDF (직접 넣은 것, 주간 보기에서 추가·고치기·지우기)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-gray-100 ring-1 ring-gray-200" /> 완료 (카드 안 과목을 모두 제출하면 자동, PDF는 직접 체크)
        </span>
      </div>
    </div>
  );
}
