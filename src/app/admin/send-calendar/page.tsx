import { listReviewOverview } from "@/lib/review/overview";
import { listSendMemos } from "@/lib/review/send-memo";
import { SendCalendarView } from "./calendar-view";

export const dynamic = "force-dynamic";

/** 멘토가 준 것인지: 가장 최근에 링크를 복사한 사람이 관리자가 아니면 멘토. 누가 복사했는지 남기기 전(12/18 이전) 기록은 알 수 없어 제외 */
function sharedByMentor(log: { by: string | null }[]) {
  const by = log[log.length - 1]?.by;
  return !!by && by !== "관리자" && by !== "(이전 기록)";
}

/** 관리자: 복습 테스트를 학생에게 준 날(발송 예약 날짜 또는 바로 보낸 날)을 달력으로 */
export default async function AdminSendCalendarPage() {
  const [rows, memos] = await Promise.all([listReviewOverview(), listSendMemos()]);
  // 학생에게 준 테스트: 발송 예약을 넣은 건 예약 날짜, 바로 보낸 건(링크 복사) 가장 최근에 보낸 날짜
  const items = rows
    .filter((r) => r.scheduledSendAt || r.sharedAt)
    .map((r) => ({
      id: r.id,
      at: (r.scheduledSendAt ?? r.sharedAt) as string,
      studentName: r.studentName,
      mentorName: r.mentorName,
      unit: r.unit,
      code: r.code,
      status: r.status,
      kind: r.scheduledSendAt ? ("예약" as const) : sharedByMentor(r.shareLog) ? ("멘토" as const) : ("바로" as const),
    }));
  // 직접 넣을 때 고를 수 있게: 코칭 중인 학생 이름
  const studentNames = Array.from(
    new Set(rows.filter((r) => !r.studentEnded && r.studentName).map((r) => r.studentName as string))
  ).sort();
  return <SendCalendarView items={items} memos={memos} studentNames={studentNames} />;
}
