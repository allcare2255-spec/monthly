"use client";

import { useMemo, useState } from "react";
import {
  SCHEDULE_CATEGORIES,
  categoryOf,
  categoryName,
  isDoneOn,
  toggleDoneOn,
  type CalendarStudent,
  type ScheduleCategory,
  type ScheduleEvent,
} from "@/lib/schedule/types";

// ── 날짜 도우미 (yyyy-mm-dd 문자열, 시간대 영향 없게 UTC로 계산) ──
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
const dow = (s: string) => toDate(s).getUTCDay();
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const label = (s: string) => {
  const d = toDate(s);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEK[d.getUTCDay()]})`;
};
function todayStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** 일정이 [from, to] 사이에 걸리는 날짜들 */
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

const STUDENT_TONES = [
  "bg-indigo/10 text-indigo",
  "bg-fuchsia/15 text-pink-700",
  "bg-sunset/15 text-orange-700",
  "bg-emerald-100 text-emerald-700",
  "bg-violet-100 text-violet-700",
];

type Draft = Omit<ScheduleEvent, "id" | "studentId"> & { id?: string; studentId: string; fromStudentId?: string };

export function CalendarView({
  students,
  initialEvents,
}: {
  students: CalendarStudent[];
  initialEvents: ScheduleEvent[];
}) {
  const today = todayStr();
  const [events, setEvents] = useState<ScheduleEvent[]>(initialEvents);
  const [month, setMonth] = useState(today.slice(0, 8) + "01");
  const [selected, setSelected] = useState(today);
  const [hiddenStudents, setHiddenStudents] = useState<Set<string>>(new Set());
  const [hiddenCats, setHiddenCats] = useState<Set<ScheduleCategory>>(new Set());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const studentIdx = useMemo(() => new Map(students.map((s, i) => [s.id, i])), [students]);
  const studentName = (id: string) => students.find((s) => s.id === id)?.name ?? "";
  const tone = (id: string) => STUDENT_TONES[(studentIdx.get(id) ?? 0) % STUDENT_TONES.length];

  const visible = useMemo(
    () => events.filter((e) => !hiddenStudents.has(e.studentId) && !hiddenCats.has(e.category)),
    [events, hiddenStudents, hiddenCats]
  );

  // 달력 칸: 그 달 1일이 있는 주의 일요일부터 6주
  const gridStart = addDays(month, -dow(month));
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const gridEnd = days[41];

  const byDay = useMemo(() => {
    const m = new Map<string, ScheduleEvent[]>();
    for (const e of visible)
      for (const d of occurrences(e, gridStart, gridEnd)) {
        if (!m.has(d)) m.set(d, []);
        m.get(d)!.push(e);
      }
    const order = (e: ScheduleEvent) => SCHEDULE_CATEGORIES.findIndex((c) => c.key === e.category);
    for (const list of m.values()) list.sort((a, b) => order(a) - order(b) || (a.time || "").localeCompare(b.time || ""));
    return m;
  }, [visible, gridStart, gridEnd]);

  const selectedEvents = useMemo(() => {
    const order = (e: ScheduleEvent) => SCHEDULE_CATEGORIES.findIndex((c) => c.key === e.category);
    return visible
      .filter((e) => occurrences(e, selected, selected).length > 0)
      .sort((a, b) => (a.time || "99").localeCompare(b.time || "99") || order(a) - order(b));
  }, [visible, selected]);

  // 다가오는 2주: 학원처럼 매주 반복되는 일정은 빼고, 시험·수행평가·과제·컨설팅만 날짜순
  const upcoming = useMemo(() => {
    const to = addDays(today, 14);
    const rows: { date: string; ev: ScheduleEvent }[] = [];
    for (const e of visible) {
      if (e.repeatWeekly || e.done) continue;
      const occ = occurrences(e, today, to);
      if (occ.length) rows.push({ date: occ[0], ev: e });
    }
    return rows.sort((a, b) => a.date.localeCompare(b.date));
  }, [visible, today]);

  const toggle = <T,>(set: Set<T>, v: T) => {
    const n = new Set(set);
    if (n.has(v)) n.delete(v);
    else n.add(v);
    return n;
  };

  function openNew(date: string) {
    setError(null);
    setDraft({
      studentId: students.length === 1 ? students[0].id : "",
      category: "exam",
      title: "",
      date,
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
    setDraft({ ...ev, fromStudentId: ev.studentId, time: ev.time ?? "", memo: ev.memo ?? "" });
  }

  async function post(payload: object) {
    const res = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
    return j;
  }

  async function save() {
    if (!draft) return;
    if (!draft.studentId) return setError("학생을 골라주세요");
    if (!draft.title.trim()) return setError("일정 이름을 적어주세요");
    setSaving(true);
    setError(null);
    try {
      const { fromStudentId, ...event } = draft;
      const j = await post({ action: "upsert", studentId: draft.studentId, fromStudentId, event });
      setEvents((prev) => [...prev.filter((e) => e.id !== j.event.id), j.event]);
      if (!draft.id) {
        setSelected(j.event.date);
        setMonth(j.event.date.slice(0, 8) + "01");
      }
      setDraft(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!draft?.id) return;
    if (!confirm(`'${draft.title}' 일정을 삭제할까요?`)) return;
    setSaving(true);
    try {
      await post({ action: "delete", studentId: draft.fromStudentId || draft.studentId, id: draft.id });
      setEvents((prev) => prev.filter((e) => e.id !== draft.id));
      setDraft(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  /** 완료 표시: 매주 반복 일정은 고른 날짜(day)만 바뀐다 */
  async function toggleDone(ev: ScheduleEvent, day: string) {
    const next = toggleDoneOn(ev, day);
    setEvents((prev) => prev.map((e) => (e.id === ev.id ? next : e)));
    try {
      await post({ action: "upsert", studentId: ev.studentId, event: next });
    } catch {
      setEvents((prev) => prev.map((e) => (e.id === ev.id ? ev : e)));
    }
  }

  const monthDate = toDate(month);
  const monthTitle = `${monthDate.getUTCFullYear()}년 ${monthDate.getUTCMonth() + 1}월`;

  if (students.length === 0) {
    return <p className="text-center text-ink/40 py-16 text-sm">코칭 중인 담당 학생이 없습니다.</p>;
  }

  return (
    <div className="space-y-4">
      {/* 필터 */}
      <div className="rounded-2xl bg-white border border-ink/5 p-4 space-y-3">
        {/* 학생 한 명 달력(학생 화면)에서는 학생 고르기 줄을 숨긴다 */}
        <div className={`flex flex-wrap items-center gap-2 ${students.length <= 1 ? "hidden" : ""}`}>
          <span className="text-xs font-bold text-ink/45 w-10">학생</span>
          {students.map((s) => {
            const off = hiddenStudents.has(s.id);
            return (
              <button
                key={s.id}
                onClick={() => setHiddenStudents(toggle(hiddenStudents, s.id))}
                className={`rounded-full px-3 py-1 text-sm font-semibold transition ${
                  off ? "bg-ink/[0.04] text-ink/30 line-through" : tone(s.id)
                }`}
              >
                {s.name}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-ink/45 w-10">분류</span>
          {SCHEDULE_CATEGORIES.map((c) => {
            const off = hiddenCats.has(c.key);
            return (
              <button
                key={c.key}
                onClick={() => setHiddenCats(toggle(hiddenCats, c.key))}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold transition ${
                  off ? "border-ink/10 bg-white text-ink/30 line-through" : c.chip
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${off ? "bg-ink/20" : c.dot}`} />
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px] xl:grid-cols-[1fr_360px] items-start">
        {/* 달력 */}
        <div className="rounded-2xl bg-white border border-ink/5 p-3 md:p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setMonth(addMonths(month, -1))}
                className="h-8 w-8 rounded-lg hover:bg-ink/5 text-ink/60"
                aria-label="이전 달"
              >
                ‹
              </button>
              <div className="text-base md:text-lg font-extrabold text-ink md:min-w-[120px] text-center whitespace-nowrap">{monthTitle}</div>
              <button
                onClick={() => setMonth(addMonths(month, 1))}
                className="h-8 w-8 rounded-lg hover:bg-ink/5 text-ink/60"
                aria-label="다음 달"
              >
                ›
              </button>
              <button
                onClick={() => {
                  setMonth(today.slice(0, 8) + "01");
                  setSelected(today);
                }}
                className="ml-1 whitespace-nowrap rounded-lg border border-ink/10 px-2.5 py-1 text-xs font-semibold text-ink/60 hover:bg-ink/5"
              >
                오늘
              </button>
            </div>
            <button
              onClick={() => openNew(selected)}
              className="shrink-0 whitespace-nowrap rounded-lg bg-indigo text-white px-3 py-1.5 text-sm font-bold hover:opacity-90"
            >
              + 일정 추가
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[11px] font-bold text-ink/40 mb-1">
            {WEEK.map((w, i) => (
              <div key={w} className={i === 0 ? "text-rose-400" : i === 6 ? "text-sky-500" : ""}>
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-px bg-ink/[0.06] rounded-xl overflow-hidden border border-ink/[0.06]">
            {days.map((d) => {
              const inMonth = d.slice(0, 7) === month.slice(0, 7);
              const list = byDay.get(d) || [];
              const isSel = d === selected;
              const isToday = d === today;
              const wd = dow(d);
              return (
                <button
                  key={d}
                  onClick={() => setSelected(d)}
                  onDoubleClick={() => openNew(d)}
                  className={`relative flex flex-col justify-start min-h-[64px] md:min-h-[104px] xl:min-h-[136px] bg-white p-1 md:p-1.5 xl:p-2 text-left align-top transition hover:bg-indigo/[0.03] ${
                    isSel ? "ring-2 ring-inset ring-indigo z-10" : ""
                  } ${inMonth ? "" : "bg-ink/[0.015]"}`}
                >
                  <div
                    className={`flex h-5 xl:h-6 items-center text-[11px] md:text-xs xl:text-sm font-bold mb-0.5 xl:mb-1 ${
                      isToday
                        ? "w-5 xl:w-6 justify-center rounded-full bg-indigo text-white"
                        : !inMonth
                          ? "text-ink/20"
                          : wd === 0
                            ? "text-rose-400"
                            : wd === 6
                              ? "text-sky-500"
                              : "text-ink/60"
                    }`}
                  >
                    {toDate(d).getUTCDate()}
                  </div>
                  {/* 넓은 화면: 일정 이름까지 */}
                  <div className="hidden md:block space-y-0.5 xl:space-y-1">
                    {list.slice(0, 3).map((e) => (
                      <div
                        key={e.id}
                        className={`truncate rounded px-1 py-px xl:px-1.5 xl:py-0.5 text-[10.5px] xl:text-xs font-semibold border ${categoryOf(e.category).chip} ${
                          isDoneOn(e, d) ? "opacity-40 line-through" : ""
                        } ${inMonth ? "" : "opacity-50"}`}
                        title={`${studentName(e.studentId)} · ${e.title}`}
                      >
                        {studentName(e.studentId).slice(-2)} {e.title}
                      </div>
                    ))}
                    {list.length > 3 && <div className="text-[10px] xl:text-[11px] text-ink/45 pl-1">+{list.length - 3}개</div>}
                  </div>
                  {/* 좁은 화면: 분류 색 점 */}
                  <div className="md:hidden flex flex-wrap gap-0.5">
                    {list.slice(0, 6).map((e) => (
                      <span key={e.id} className={`h-1.5 w-1.5 rounded-full ${categoryOf(e.category).dot}`} />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-ink/40">
            <span className="md:hidden">점 색은 분류예요. 날짜를 누르면 아래에 그날 일정이 나옵니다.</span>
            <span className="hidden md:inline">달력 칸의 두 글자는 학생 이름 끝 두 글자예요. 칸을 두 번 누르면 그날 일정을 바로 추가합니다.</span>
          </p>
        </div>

        {/* 오른쪽: 선택한 날 + 다가오는 일정 */}
        <div className="space-y-4">
          <div className="rounded-2xl bg-white border border-ink/5 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="font-extrabold text-ink">{label(selected)}</div>
              <button onClick={() => openNew(selected)} className="text-xs font-bold text-indigo hover:underline">
                + 이날 추가
              </button>
            </div>
            {selectedEvents.length === 0 ? (
              <p className="text-sm text-ink/40 py-3">일정이 없습니다.</p>
            ) : (
              <ul className="space-y-2">
                {selectedEvents.map((e) => (
                  <EventRow
                    key={e.id}
                    ev={e}
                    done={isDoneOn(e, selected)}
                    name={studentName(e.studentId)}
                    tone={tone(e.studentId)}
                    onOpen={openEdit}
                    onDone={(x) => toggleDone(x, selected)}
                  />
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-ink/5 p-4">
            <div className="font-extrabold text-ink">다가오는 2주</div>
            <p className="text-[11px] text-ink/40 mb-3">매주 반복 일정(학원 등)과 완료한 일정은 빼고 보여줘요.</p>
            {upcoming.length === 0 ? (
              <p className="text-sm text-ink/40 py-2">예정된 일정이 없습니다.</p>
            ) : (
              <ul className="space-y-2">
                {upcoming.map(({ date, ev }) => {
                  const left = Math.round((toDate(date).getTime() - toDate(today).getTime()) / 86400000);
                  return (
                    <li key={ev.id} className="flex items-start gap-2">
                      <span
                        className={`mt-0.5 shrink-0 w-12 text-center rounded-md text-[11px] font-extrabold py-0.5 ${
                          left === 0 ? "bg-rose-500 text-white" : left <= 3 ? "bg-rose-50 text-rose-600" : "bg-ink/[0.05] text-ink/55"
                        }`}
                      >
                        {left === 0 ? "오늘" : `D-${left}`}
                      </span>
                      <button onClick={() => openEdit(ev)} className="text-left min-w-0">
                        <div className="text-sm font-semibold text-ink truncate">
                          <span className={`mr-1 rounded px-1 text-[11px] ${tone(ev.studentId)}`}>{studentName(ev.studentId)}</span>
                          {ev.title}
                        </div>
                        <div className="text-[11px] text-ink/45">
                          {label(date)} · {categoryName(ev)}
                          {ev.time ? ` · ${ev.time}` : ""}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      {draft && (
        <EventForm
          draft={draft}
          students={students}
          saving={saving}
          error={error}
          onChange={setDraft}
          onClose={() => setDraft(null)}
          onSave={save}
          onDelete={draft.id ? remove : undefined}
        />
      )}
    </div>
  );
}

function EventRow({
  ev,
  done,
  name,
  tone,
  onOpen,
  onDone,
}: {
  ev: ScheduleEvent;
  /** 고른 날짜에 완료됐는지 */
  done: boolean;
  name: string;
  tone: string;
  onOpen: (e: ScheduleEvent) => void;
  onDone: (e: ScheduleEvent) => void;
}) {
  const c = categoryOf(ev.category);
  return (
    <li className={`flex items-start gap-2 rounded-xl border p-2.5 ${c.chip} ${done ? "opacity-50" : ""}`}>
      <input
        type="checkbox"
        checked={done}
        onChange={() => onDone(ev)}
        className="mt-1 h-4 w-4 accent-indigo"
        title="완료 표시"
      />
      <button onClick={() => onOpen(ev)} className="flex-1 text-left min-w-0">
        <div className={`text-sm font-bold text-ink ${done ? "line-through" : ""}`}>
          <span className={`mr-1 rounded px-1 text-[11px] ${tone}`}>{name}</span>
          {ev.title}
        </div>
        <div className="text-[11px] text-ink/55 mt-0.5">
          {categoryName(ev)}
          {ev.time ? ` · ${ev.time}` : ""}
          {ev.endDate ? ` · ${label(ev.date)}~${label(ev.endDate)}` : ""}
          {ev.repeatWeekly ? ` · 매주 ${WEEK[dow(ev.date)]}요일` : ""}
        </div>
        {ev.memo && <div className="text-xs text-ink/70 mt-1 whitespace-pre-wrap">{ev.memo}</div>}
      </button>
    </li>
  );
}

function EventForm({
  draft,
  students,
  saving,
  error,
  onChange,
  onClose,
  onSave,
  onDelete,
}: {
  draft: Draft;
  students: CalendarStudent[];
  saving: boolean;
  error: string | null;
  onChange: (d: Draft) => void;
  onClose: () => void;
  onSave: () => void;
  onDelete?: () => void;
}) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const [multi, setMulti] = useState(!!draft.endDate);
  const input = "w-full rounded-lg border border-ink/15 px-3 py-2 text-sm focus:outline-none focus:border-indigo";

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-ink/40 p-0 md:p-4" onClick={onClose}>
      <div
        className="w-full md:max-w-md max-h-[92vh] overflow-y-auto rounded-t-2xl md:rounded-2xl bg-white p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="text-lg font-extrabold text-ink">{draft.id ? "일정 고치기" : "일정 추가"}</div>
          <button onClick={onClose} className="text-ink/40 hover:text-ink text-xl leading-none" aria-label="닫기">
            ×
          </button>
        </div>

        <div>
          <div className="text-xs font-bold text-ink/55 mb-1.5">학생</div>
          <div className="flex flex-wrap gap-1.5">
            {students.map((s) => (
              <button
                key={s.id}
                onClick={() => set({ studentId: s.id })}
                className={`rounded-full border px-3 py-1 text-sm font-semibold ${
                  draft.studentId === s.id ? "border-indigo bg-indigo text-white" : "border-ink/15 text-ink/60"
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-xs font-bold text-ink/55 mb-1.5">분류</div>
          <div className="flex flex-wrap gap-1.5">
            {SCHEDULE_CATEGORIES.map((c) => (
              <button
                key={c.key}
                onClick={() =>
                  set({
                    category: c.key,
                    // 학원은 보통 매주 반복이라 기본으로 켜 준다
                    ...(c.key === "academy" && !draft.id ? { repeatWeekly: true, endDate: null } : {}),
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${
                  draft.category === c.key ? c.chip + " ring-2 ring-offset-1 ring-ink/20" : "border-ink/15 text-ink/50"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${c.dot}`} />
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {draft.category === "etc" && (
          <label className="block">
            <div className="text-xs font-bold text-ink/55 mb-1.5">분류 이름 (직접 입력)</div>
            <input
              className={input}
              value={draft.categoryLabel ?? ""}
              onChange={(e) => set({ categoryLabel: e.target.value })}
              placeholder="예: 병원, 대회, 가족 행사"
              maxLength={20}
            />
          </label>
        )}

        <label className="block">
          <div className="text-xs font-bold text-ink/55 mb-1.5">일정 이름</div>
          <input
            className={input}
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder={
              draft.category === "exam"
                ? "예: 기말고사 (수학·영어)"
                : draft.category === "perf"
                  ? "예: 국어 수행평가 (독서 감상문)"
                  : draft.category === "homework"
                    ? "예: 수학 학원 숙제 p.40~52"
                    : draft.category === "academy"
                      ? "예: 수학 학원"
                      : draft.category === "etc"
                        ? "예: 치과 진료"
                        : "예: 2주차 컨설팅"
            }
            autoFocus
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <div className="text-xs font-bold text-ink/55 mb-1.5">{multi ? "시작일" : "날짜"}</div>
            <input type="date" className={input} value={draft.date} onChange={(e) => set({ date: e.target.value })} />
          </label>
          <label className="block">
            <div className="text-xs font-bold text-ink/55 mb-1.5">시간 (선택)</div>
            <input
              className={input}
              value={draft.time ?? ""}
              onChange={(e) => set({ time: e.target.value })}
              placeholder="예: 19:00~21:00"
            />
          </label>
        </div>

        {!draft.repeatWeekly && (
          <div>
            <label className="inline-flex items-center gap-2 text-sm text-ink/70">
              <input
                type="checkbox"
                checked={multi}
                onChange={(e) => {
                  setMulti(e.target.checked);
                  if (!e.target.checked) set({ endDate: null });
                }}
                className="accent-indigo"
              />
              여러 날 일정 (시험 기간 등)
            </label>
            {multi && (
              <label className="block mt-2">
                <div className="text-xs font-bold text-ink/55 mb-1.5">마지막 날</div>
                <input
                  type="date"
                  min={draft.date}
                  className={input}
                  value={draft.endDate ?? ""}
                  onChange={(e) => set({ endDate: e.target.value || null })}
                />
              </label>
            )}
          </div>
        )}

        <div>
          <label className="inline-flex items-center gap-2 text-sm text-ink/70">
            <input
              type="checkbox"
              checked={!!draft.repeatWeekly}
              onChange={(e) => {
                set({ repeatWeekly: e.target.checked, endDate: null });
                setMulti(false);
              }}
              className="accent-indigo"
            />
            매주 {WEEK[dow(draft.date || "2026-01-04")]}요일 반복 (학원 등)
          </label>
          {draft.repeatWeekly && (
            <label className="block mt-2">
              <div className="text-xs font-bold text-ink/55 mb-1.5">반복 끝나는 날 (비우면 6개월)</div>
              <input
                type="date"
                min={draft.date}
                className={input}
                value={draft.repeatUntil ?? ""}
                onChange={(e) => set({ repeatUntil: e.target.value || null })}
              />
            </label>
          )}
          {draft.repeatWeekly && (
            <p className="text-[11px] text-ink/45 mt-1">요일이 여럿이면 요일마다 따로 추가해 주세요.</p>
          )}
        </div>

        <label className="block">
          <div className="text-xs font-bold text-ink/55 mb-1.5">메모 (범위, 준비물 등)</div>
          <textarea
            className={input + " min-h-[80px]"}
            value={draft.memo ?? ""}
            onChange={(e) => set({ memo: e.target.value })}
            placeholder="예: 수학 범위 2-1 ~ 3-2, 영어 본문 1~4과"
          />
        </label>

        {error && <p className="text-sm text-rose-600">{error}</p>}

        <div className="flex items-center justify-between pt-1">
          {onDelete ? (
            <button onClick={onDelete} disabled={saving} className="text-sm font-semibold text-rose-500 hover:underline">
              삭제
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button onClick={onClose} className="rounded-lg border border-ink/15 px-4 py-2 text-sm font-semibold text-ink/60">
              취소
            </button>
            <button
              onClick={onSave}
              disabled={saving}
              className="rounded-lg bg-indigo px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              {saving ? "저장 중…" : "저장"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
