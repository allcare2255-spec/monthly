// 학생 일정 달력 (멘토용). 클라이언트·서버 공용 타입과 상수.

export const SCHEDULE_CATEGORIES = [
  { key: "exam", label: "시험", dot: "bg-rose-500", chip: "bg-rose-50 text-rose-700 border-rose-200" },
  { key: "perf", label: "수행평가", dot: "bg-amber-500", chip: "bg-amber-50 text-amber-800 border-amber-200" },
  { key: "homework", label: "과제", dot: "bg-sky-500", chip: "bg-sky-50 text-sky-700 border-sky-200" },
  { key: "academy", label: "학원", dot: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { key: "consult", label: "컨설팅", dot: "bg-violet-500", chip: "bg-violet-50 text-violet-700 border-violet-200" },
  { key: "etc", label: "기타", dot: "bg-slate-400", chip: "bg-slate-50 text-slate-700 border-slate-200" },
] as const;

export type ScheduleCategory = (typeof SCHEDULE_CATEGORIES)[number]["key"];

export const CATEGORY_KEYS = SCHEDULE_CATEGORIES.map((c) => c.key) as ScheduleCategory[];

export function categoryOf(key: string) {
  return SCHEDULE_CATEGORIES.find((c) => c.key === key) ?? SCHEDULE_CATEGORIES[2];
}

/** 화면에 보일 분류 이름. 기타는 멘토가 직접 적은 이름을 쓴다 */
export function categoryName(ev: { category: string; categoryLabel?: string | null }) {
  if (ev.category === "etc" && ev.categoryLabel) return ev.categoryLabel;
  return categoryOf(ev.category).label;
}

export type ScheduleEvent = {
  id: string;
  studentId: string;
  category: ScheduleCategory;
  /** 분류가 기타일 때 멘토가 직접 적은 분류 이름 (예: 병원, 대회) */
  categoryLabel?: string | null;
  title: string;
  /** 시작일 yyyy-mm-dd */
  date: string;
  /** 여러 날 일정(시험 기간 등)의 마지막 날. 없으면 하루 일정 */
  endDate?: string | null;
  /** 시각 (예: 19:00), 자유 입력 */
  time?: string | null;
  memo?: string | null;
  /** 매주 같은 요일 반복 (학원 등) */
  repeatWeekly?: boolean;
  /** 반복 마지막 날. 없으면 시작일부터 6개월 */
  repeatUntil?: string | null;
  /** 완료 표시. 매주 반복 일정은 이 값 대신 doneDates 를 쓴다 */
  done?: boolean;
  /** 매주 반복 일정에서 완료한 날짜들 (yyyy-mm-dd). 하루를 체크해도 다른 주는 그대로 */
  doneDates?: string[] | null;
  updatedAt?: string;
};

/** 반복 일정의 완료한 날짜들. 날짜별 저장 전에 통째로 완료된 것은 첫 날만 완료한 것으로 본다 */
export function doneDatesOf(ev: Pick<ScheduleEvent, "date" | "done" | "doneDates">): string[] {
  if (Array.isArray(ev.doneDates)) return ev.doneDates;
  return ev.done ? [ev.date] : [];
}

/** 이 일정이 그 날짜(day)에 완료됐는지 */
export function isDoneOn(ev: ScheduleEvent, day: string): boolean {
  return ev.repeatWeekly ? doneDatesOf(ev).includes(day) : !!ev.done;
}

/** 그 날짜의 완료 표시를 뒤집은 일정. 반복 일정은 그 날짜만 바뀐다 */
export function toggleDoneOn(ev: ScheduleEvent, day: string): ScheduleEvent {
  if (!ev.repeatWeekly) return { ...ev, done: !ev.done };
  const dates = doneDatesOf(ev);
  return {
    ...ev,
    done: false,
    doneDates: dates.includes(day) ? dates.filter((d) => d !== day) : [...dates, day].sort(),
  };
}

export type CalendarStudent = { id: string; name: string; school: string | null };
