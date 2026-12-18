import { listReviewOverview } from "@/lib/review/overview";
import { listSendMemos } from "@/lib/review/send-memo";
import { SendCalendarView } from "./calendar-view";

export const dynamic = "force-dynamic";

/** 관리자: 카톡 예약 메시지(복습 테스트 발송 예약)를 달력으로 */
export default async function AdminSendCalendarPage() {
  const [rows, memos] = await Promise.all([listReviewOverview(), listSendMemos()]);
  // 발송 예약이 들어간 테스트만 (예약 시각이 지난 것도 '보냄'으로 남겨 둔다)
  const items = rows
    .filter((r) => r.scheduledSendAt)
    .map((r) => ({
      id: r.id,
      at: r.scheduledSendAt as string,
      studentName: r.studentName,
      mentorName: r.mentorName,
      unit: r.unit,
      code: r.code,
      status: r.status,
    }));
  return <SendCalendarView items={items} memos={memos} />;
}
