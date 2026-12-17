import { listReviewOverview } from "@/lib/review/overview";
import { ReviewStatusView } from "./status-view";

export const dynamic = "force-dynamic";

/** 관리자: 학생별로 지금 해야 할 일 (링크 공유 / 리마인드 / 새 테스트 만들기) */
export default async function AdminReviewStatusPage() {
  const rows = await listReviewOverview();
  return <ReviewStatusView rows={rows} />;
}
