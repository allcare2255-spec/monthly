import type { ReviewStatus } from "@/lib/review/store";

const STYLE: Record<ReviewStatus, string> = {
  "링크 공유 전": "bg-ink/[0.07] text-ink/70",
  "문제 풀이 중": "bg-amber-100 text-amber-800",
  "진행 완료": "bg-emerald-100 text-emerald-700",
};

/** 복습 테스트 진행상황 표시 (링크 공유 전 / 문제 풀이 중 / 진행 완료) */
export function ReviewStatusBadge({ status, quiet = false }: { status: ReviewStatus; quiet?: boolean }) {
  // quiet: 목록형 화면용, 덜 굵고 모서리도 살짝만 둥글게
  const shape = quiet ? "font-medium rounded-md px-2 py-0.5" : "font-bold rounded-full px-2.5 py-1";
  return <span className={`${shape} ${STYLE[status]}`}>{status}</span>;
}
