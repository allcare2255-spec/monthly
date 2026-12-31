import "server-only";
import { getServiceClient } from "@/lib/supabase";
import type { ScheduleEvent } from "./types";

// 일정은 학생마다 JSON 파일 하나로 저장한다 (Supabase Storage 비공개 버킷).
// 담당 멘토가 바뀌어도 일정은 학생을 따라간다.
const BUCKET = "student-schedules";

/**
 * 일정 달력을 먼저 써보는 기존 멘토. 반응이 좋으면 여기에 멘토를 추가해 순차 적용한다.
 * 새로 등록되는 멘토는 여기에 넣지 않아도 자동으로 켜진다 (CALENDAR_DEFAULT_SINCE).
 * 관리자는 멘토 화면 보기(?mentorId=)로 항상 볼 수 있다.
 */
export const CALENDAR_PILOT_MENTOR_IDS = new Set<string>([
  "bf6118ac-fc1c-42e0-8dbd-d89b1f70378b", // 김정섭 (건의자, 12/11 시범 적용)
  "093059ac-b884-4163-8195-36cebe09f8f5", // 맹서준 (12/16 확대)
]);

/** 이 시각 이후 등록된 멘토는 모두 달력을 쓴다 (12/30 등록된 서재현·김현민부터) */
const CALENDAR_DEFAULT_SINCE = Date.parse("2026-12-30T00:00:00+09:00");

export async function calendarEnabledFor(
  mentorId: string | null | undefined,
  isAdmin: boolean,
): Promise<boolean> {
  if (isAdmin) return true;
  if (!mentorId) return false;
  if (CALENDAR_PILOT_MENTOR_IDS.has(mentorId)) return true;
  const { data, error } = await getServiceClient()
    .from("coaching_mentors")
    .select("created_at, is_test")
    .eq("id", mentorId)
    .maybeSingle();
  if (error) console.error("[calendar] 멘토 등록일 조회 실패", error.message);
  if (data?.is_test) return true; // 테스트 멘토는 항상 새 화면으로 확인
  return !!data?.created_at && Date.parse(data.created_at) >= CALENDAR_DEFAULT_SINCE;
}

const pathOf = (studentId: string) => `${studentId}.json`;

export async function loadStudentEvents(studentId: string): Promise<ScheduleEvent[]> {
  const { data, error } = await getServiceClient().storage.from(BUCKET).download(pathOf(studentId));
  if (error || !data) return []; // 아직 일정이 없는 학생
  try {
    const parsed = JSON.parse(await data.text());
    return Array.isArray(parsed) ? (parsed as ScheduleEvent[]) : [];
  } catch {
    return [];
  }
}

export async function saveStudentEvents(studentId: string, events: ScheduleEvent[]) {
  const body = new Blob([JSON.stringify(events)], { type: "application/json" });
  const { error } = await getServiceClient()
    .storage.from(BUCKET)
    .upload(pathOf(studentId), body, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}
