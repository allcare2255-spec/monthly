// 컨설팅 폼 주차 → 폼 종류 판정 (server/client 공용, 순수 함수)
import type { ConsultingFormType } from "@/types";
import { currentWeekWithAnchors, type CycleAnchor } from "@/lib/dates";

export type WeekState =
  | { kind: "not_started"; week: 0 }                 // 코칭 시작 전 / 시작일 미등록
  | { kind: "form"; week: number; formType: ConsultingFormType };

/**
 * 누적 주차로 폼 종류를 결정한다.
 * - 1주차: 사전 질문지(pre)
 * - (주차-1) % 4 === 0 (5,9,13…): 월간 비전 컨설팅
 * - 그 외(2,3,4,6,7,8…): 주간 성장 코칭
 */
export function weekStateFromWeek(week: number): WeekState {
  if (week <= 0) return { kind: "not_started", week: 0 };
  if (week === 1) return { kind: "form", week: 1, formType: "pre" };
  const formType: ConsultingFormType = (week - 1) % 4 === 0 ? "monthly" : "weekly";
  return { kind: "form", week, formType };
}

/**
 * 학생의 코칭 시작일(월요일) 기준 오늘(KST)의 누적 주차 → 폼 상태.
 * 멘토 학생 상세 페이지의 currentWeek 계산과 동일한 방식(월차 앵커 반영)을 사용한다.
 * 중간에 한 주를 통으로 쉰 학생은 날짜로 센 주차보다 실제 주차가 뒤에 있으므로,
 * 반드시 월차 앵커(재시작 / 월차 시작일 오버라이드)를 넘겨야 한다.
 *
 * 컨설팅은 항상 '다음 주'를 준비하기 위해 진행되므로, 폼 종류는 현재 주차가 아니라
 * (현재 주차 + 1) 기준으로 결정한다.
 * - 1주차에 접속 → 2주차 준비용 주간 성장 코칭
 * - 4주차에 접속 → 5주차(새 달 시작) 준비용 월간 비전 컨설팅
 * 단, 아직 코칭 시작 전(week <= 0)이면 not_started 를 유지한다.
 */
export function weekStateForStudent(
  coachingStartDate: string | null,
  anchors: CycleAnchor[] = [],
): WeekState {
  if (!coachingStartDate) return { kind: "not_started", week: 0 };
  const week = currentWeekWithAnchors(coachingStartDate, anchors);
  if (week <= 0) return { kind: "not_started", week: 0 };
  return weekStateFromWeek(week + 1);
}

/**
 * 중간에 멘토가 바뀐 학생의 '새 멘토와 첫 만남' 누적 주차.
 * 이 주차 컨설팅은 처음 낸 사전 질문지를 토대로 진행하므로, 컨설팅 화면 왼쪽에 함께 띄운다.
 */
const FIRST_MEETING_WEEK: Record<string, number> = {
  "561fda58-6b56-4334-ac41-101f531d0515": 5, // 김민아: 2개월차(12/28)부터 이혜인T
};

export function isFirstMeetingWeek(studentId: string, week: number): boolean {
  return FIRST_MEETING_WEEK[studentId] === week;
}
