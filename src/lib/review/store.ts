import "server-only";
import crypto from "crypto";
import { getServiceClient } from "@/lib/supabase";
import type {
  ReviewQuiz,
  ReviewSet,
  ReviewQuestion,
  PublicReviewQuiz,
  GradeResult,
  ReviewAttempt,
} from "@/types";
import { toPublicParts } from "./cloze";

// notice 칸이 아직 없는 DB에서도 조회가 깨지지 않도록 전체(*)를 읽는다
const SET_COLS = "*";

/** 사람이 입력하기 쉬운 6자리 코드 (혼동되는 글자 제외). */
function generateCode(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // I,O,L,0,1 제외
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) code += alphabet[bytes[i] % alphabet.length];
  return code;
}

function rowToReviewSet(row: any): ReviewSet {
  return {
    id: row.id,
    code: row.code,
    mentorId: row.mentor_id ?? null,
    studentId: row.student_id ?? null,
    subject: row.subject ?? null,
    title: row.title,
    questions: row.questions as ReviewQuestion[],
    mentorNote: row.mentor_note ?? undefined,
    notice: row.notice ?? null,
    scheduledSendAt: row.scheduled_send_at ?? null,
    createdAt: row.created_at,
  };
}

/** 복습 세트를 저장하고 코드를 발급한다. */
export async function saveReviewSet(
  quiz: ReviewQuiz,
  opts: { mentorId?: string | null; studentId?: string | null; subject?: string | null }
): Promise<ReviewSet> {
  const supabase = getServiceClient();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode();
    const { data, error } = await supabase
      .from("review_sets")
      .insert({
        code,
        mentor_id: opts.mentorId ?? null,
        student_id: opts.studentId ?? null,
        subject: opts.subject ?? null,
        title: quiz.title,
        questions: quiz.questions,
        mentor_note: quiz.mentorNote ?? null,
      })
      .select(SET_COLS)
      .single();

    if (!error && data) return rowToReviewSet(data);
    if ((error as any)?.code === "23505") continue; // 코드 중복 → 재시도
    throw new Error(error?.message || "복습 세트 저장에 실패했습니다.");
  }
  throw new Error("코드 생성에 반복 실패했습니다. 다시 시도해 주세요.");
}

export async function getReviewSetByCode(code: string): Promise<ReviewSet | undefined> {
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("review_sets")
    .select(SET_COLS)
    .eq("code", code.toUpperCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? rowToReviewSet(data) : undefined;
}

export async function getReviewSetById(id: string): Promise<ReviewSet | undefined> {
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("review_sets")
    .select(SET_COLS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? rowToReviewSet(data) : undefined;
}

/** 복습 테스트 진행상황 */
export type ReviewStatus = "링크 공유 전" | "발송 대기 중" | "문제 풀이 중" | "진행 완료";

/**
 * 진행상황 판단 (한 곳에서만 정한다).
 * - 학생이 한 번이라도 제출 → 진행 완료
 * - 관리자가 넣은 발송 예약 시각이 아직 안 됨 → 발송 대기 중 (링크 복사를 이미 눌렀어도)
 * - 링크 복사를 눌렀거나 예약 시각이 지남 → 문제 풀이 중
 * - 그 외 → 링크 공유 전
 */
export function reviewStatusOf(
  done: boolean,
  sharedAt: string | null,
  scheduledAt: string | null,
  now = Date.now()
): ReviewStatus {
  if (done) return "진행 완료";
  if (scheduledAt && new Date(scheduledAt).getTime() > now) return "발송 대기 중";
  if (sharedAt || scheduledAt) return "문제 풀이 중";
  return "링크 공유 전";
}

/** 학생에게 실제로 간 시각: 링크 복사 시각과 (이미 지난) 예약 시각 중 늦은 쪽 */
export function sentAtOf(sharedAt: string | null, scheduledAt: string | null, now = Date.now()): string | null {
  const sched = scheduledAt && new Date(scheduledAt).getTime() <= now ? scheduledAt : null;
  if (!sharedAt) return sched;
  if (!sched) return sharedAt;
  return new Date(sched) > new Date(sharedAt) ? sched : sharedAt;
}

/** review_sets 의 shared_at·scheduled_send_at (예약 칸이 아직 없는 DB면 shared_at 만, 그것도 없으면 빈 값) */
export async function fetchShareTimes(ids: string[]) {
  const map = new Map<string, { sharedAt: string | null; scheduledAt: string | null }>();
  if (ids.length === 0) return map;
  const sb = getServiceClient();
  let res: any = await sb.from("review_sets").select("id, shared_at, scheduled_send_at").in("id", ids);
  if (res.error) res = await sb.from("review_sets").select("id, shared_at").in("id", ids);
  for (const r of res.error ? [] : res.data || []) {
    map.set(r.id, { sharedAt: r.shared_at ?? null, scheduledAt: r.scheduled_send_at ?? null });
  }
  return map;
}

/**
 * 목록에 진행상황을 붙인다 (판단은 reviewStatusOf).
 * 칸이 아직 없는 DB(마이그레이션 전)에서도 깨지지 않게 실패는 무시한다.
 */
async function attachStatus<T extends { id: string }>(
  rows: T[]
): Promise<(T & { status: ReviewStatus; scheduledSendAt: string | null })[]> {
  if (rows.length === 0) return [];
  const supabase = getServiceClient();
  const ids = rows.map((r) => r.id);
  const [times, attempts] = await Promise.all([
    fetchShareTimes(ids),
    supabase.from("review_attempts").select("review_set_id").in("review_set_id", ids),
  ]);
  const doneIds = new Set((attempts.data || []).map((r: any) => r.review_set_id as string));
  const now = Date.now();
  return rows.map((r) => {
    const t = times.get(r.id);
    return {
      ...r,
      status: reviewStatusOf(doneIds.has(r.id), t?.sharedAt ?? null, t?.scheduledAt ?? null, now),
      scheduledSendAt: t?.scheduledAt ?? null,
    };
  });
}

/** 관리자: 발송 예약 시각 넣기/지우기 (null 이면 지움) */
export async function setReviewSetSchedule(id: string, at: string | null): Promise<void> {
  const { error } = await getServiceClient().from("review_sets").update({ scheduled_send_at: at }).eq("id", id);
  if (error) throw new Error(error.message);
}

/**
 * 링크 복사 시 공유 시각 기록. 다시 복사(리마인드)할 때마다 새 시각으로 덮어써서
 * 관리자 '복습 테스트 상태'의 리마인드 24시간을 그때부터 다시 센다. 칸이 없으면 false.
 */
export async function markReviewSetShared(id: string, sharedBy?: string | null): Promise<boolean> {
  const sb = getServiceClient();
  const now = new Date().toISOString();
  const { error } = await sb.from("review_sets").update({ shared_at: now }).eq("id", id);
  if (error) {
    console.error("[복습] 공유 시각 기록 실패:", error.message);
    return false;
  }
  // 복사할 때마다 한 줄씩 쌓는다 (review_share_log 표가 아직 없으면 무시)
  const log = await sb.from("review_share_log").insert({ review_set_id: id, shared_at: now, shared_by: sharedBy ?? null });
  if (log.error) console.error("[복습] 복사 기록 쌓기 실패:", log.error.message);
  return true;
}

/** 멘토가 출제한 세트 목록(문항 제외 요약). */
export async function listReviewSetsByMentor(mentorId: string) {
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("review_sets")
    .select("id, code, title, subject, student_id, created_at, student:coaching_students(name)")
    .eq("mentor_id", mentorId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return attachStatus((data || []) as any[]);
}

/** 특정 학생에게 연결된 세트 목록. */
export async function listReviewSetsByStudent(studentId: string) {
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("review_sets")
    .select("id, code, title, subject, created_at")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return attachStatus((data || []) as any[]);
}

/** 세트의 응시 기록 목록. */
export async function listAttemptsBySet(setId: string): Promise<ReviewAttempt[]> {
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("review_attempts")
    .select("*")
    .eq("review_set_id", setId)
    .order("completed_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as ReviewAttempt[];
}

/** 세트에 연결된 학생 이름 (이름 칸 미리 채우기용). 실패해도 null. */
export async function getStudentNameForSet(set: ReviewSet): Promise<string | null> {
  if (!set.studentId) return null;
  try {
    const { data } = await getServiceClient()
      .from("coaching_students")
      .select("name")
      .eq("id", set.studentId)
      .maybeSingle();
    return (data?.name as string | undefined) ?? null;
  } catch {
    return null;
  }
}

/** 정답을 제거한, 학생에게 안전하게 내려보낼 버전. */
export function toPublicReviewQuiz(set: ReviewSet, studentName?: string | null): PublicReviewQuiz {
  return {
    code: set.code,
    title: set.title,
    subject: set.subject ?? null,
    studentName: studentName ?? null,
    notice: set.notice ?? null,
    questions: set.questions.map((q) => ({
      type: q.type,
      question: q.question,
      options: q.options ?? [],
      difficulty: q.difficulty,
      tag: q.tag,
      context: q.context,
      table: q.table,
      body: q.body,
      parts: toPublicParts(q.parts),
    })),
  };
}

/** 학생의 1회 응시 결과를 review_attempts 에 저장. */
export async function saveAttempt(
  set: ReviewSet,
  studentName: string,
  result: GradeResult,
  durationSec?: number | null
): Promise<void> {
  const supabase = getServiceClient();
  const row: Record<string, unknown> = {
    review_set_id: set.id,
    student_id: set.studentId ?? null,
    student_name: studentName.trim() || null,
    subject: set.subject ?? null,
    title: set.title,
    score_percent: result.scorePercent,
    total: result.total,
    correct: result.correct,
    result: result.items,
  };
  let { error } = await supabase
    .from("review_attempts")
    .insert(durationSec != null ? { ...row, duration_sec: durationSec } : row);
  // duration_sec 칸이 아직 없는 DB(마이그레이션 전)면 시간 없이 다시 저장
  if (error && durationSec != null && /duration_sec/.test(error.message)) {
    ({ error } = await supabase.from("review_attempts").insert(row));
  }
  if (error) throw new Error(error.message);
}
