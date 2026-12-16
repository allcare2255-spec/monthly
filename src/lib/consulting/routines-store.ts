import "server-only";
import { getServiceClient } from "@/lib/supabase";
import { ROUTINE_KINDS, seedWeeklyRoutine, type RoutineItem, type WeeklyRoutine } from "./routines";

// 달력 일정과 같은 비공개 버킷에, 학생마다 파일 하나로 저장한다.
const BUCKET = "student-schedules";
const pathOf = (studentId: string) => `routines/${studentId}.json`;

/** 저장된 주간 일정, 없으면 처음 값(코드), 그것도 없으면 null */
export async function loadWeeklyRoutine(studentId: string): Promise<WeeklyRoutine | null> {
  const { data, error } = await getServiceClient().storage.from(BUCKET).download(pathOf(studentId));
  if (!error && data) {
    try {
      const parsed = JSON.parse(await data.text());
      if (parsed === null) return null; // 멘토가 지운 경우
      const r = normalizeRoutine(parsed);
      if (r) return r;
    } catch {
      /* 깨진 파일이면 처음 값으로 */
    }
  }
  return seedWeeklyRoutine(studentId);
}

/** routine 이 null 이면 '없음'으로 저장 (처음 값으로 되살아나지 않게) */
export async function saveWeeklyRoutine(studentId: string, routine: WeeklyRoutine | null) {
  const body = new Blob([JSON.stringify(routine)], { type: "application/json" });
  const { error } = await getServiceClient()
    .storage.from(BUCKET)
    .upload(pathOf(studentId), body, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}

const KIND_KEYS = ROUTINE_KINDS.map((k) => k.key);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** 들어온 값을 정리한다. 모양이 틀리면 null */
export function normalizeRoutine(v: unknown): WeeklyRoutine | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o.days)) return null;
  const days: RoutineItem[][] = Array.from({ length: 7 }, (_, i) => {
    const list = Array.isArray(o.days && (o.days as unknown[])[i]) ? ((o.days as unknown[])[i] as unknown[]) : [];
    return list
      .map((it) => {
        const x = (it || {}) as Record<string, unknown>;
        const label = str(x.label, 40);
        if (!label) return null;
        const kind = KIND_KEYS.includes(x.kind as never) ? (x.kind as RoutineItem["kind"]) : "school";
        return { time: str(x.time, 20), label, kind } as RoutineItem;
      })
      .filter(Boolean)
      .slice(0, 20) as RoutineItem[];
  });
  return { asOf: str(o.asOf, 20), period: str(o.period, 40) || undefined, days };
}

// ── 기상·과제 제출 시간 (주간 일정 아래 칸). 주간 일정을 지워도 남도록 파일을 따로 둔다 ──

export type DailyRules = {
  /** 평일 기상 시간 "07:00" */
  wakeWeekday: string;
  /** 주말 기상 시간 */
  wakeWeekend: string;
  /** 저녁 과제(플래너·사진) 제출 마감 시간 "23:20" */
  submitBy: string;
  /** 질문 받는 시간 "17:00" ~ "18:00" */
  questionStart: string;
  questionEnd: string;
};

const rulesPathOf = (studentId: string) => `rules/${studentId}.json`;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const time = (v: unknown) => (typeof v === "string" && TIME_RE.test(v.trim()) ? v.trim() : "");

export function normalizeRules(v: unknown): DailyRules {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return {
    wakeWeekday: time(o.wakeWeekday),
    wakeWeekend: time(o.wakeWeekend),
    submitBy: time(o.submitBy),
    questionStart: time(o.questionStart),
    questionEnd: time(o.questionEnd),
  };
}

export async function loadDailyRules(studentId: string): Promise<DailyRules> {
  const { data, error } = await getServiceClient().storage.from(BUCKET).download(rulesPathOf(studentId));
  if (error || !data) return normalizeRules(null);
  try {
    return normalizeRules(JSON.parse(await data.text()));
  } catch {
    return normalizeRules(null);
  }
}

export async function saveDailyRules(studentId: string, rules: DailyRules) {
  const body = new Blob([JSON.stringify(rules)], { type: "application/json" });
  const { error } = await getServiceClient()
    .storage.from(BUCKET)
    .upload(rulesPathOf(studentId), body, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}
