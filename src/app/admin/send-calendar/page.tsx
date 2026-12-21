import { listReviewOverview } from "@/lib/review/overview";
import { listSendMemos } from "@/lib/review/send-memo";
import { SendCalendarView } from "./calendar-view";

export const dynamic = "force-dynamic";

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
      scheduled: !!r.scheduledSendAt,
    }));
  // 직접 넣을 때 고를 수 있게: 코칭 중인 학생 이름
  const studentNames = Array.from(
    new Set(rows.filter((r) => !r.studentEnded && r.studentName).map((r) => r.studentName as string))
  ).sort();
  return <SendCalendarView items={items} memos={memos} studentNames={studentNames} />;
}
