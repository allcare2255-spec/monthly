import type { ReviewStatus } from "@/lib/review/store";

/** 화면 필터·요약에 쓰는 순서 */
export const REVIEW_STATUSES: ReviewStatus[] = ["링크 공유 전", "발송 대기 중", "문제 풀이 중", "진행 완료"];

const STYLE: Record<ReviewStatus, string> = {
  "링크 공유 전": "bg-ink/[0.07] text-ink/70",
  "발송 대기 중": "bg-sky-100 text-sky-800",
  "문제 풀이 중": "bg-amber-100 text-amber-800",
  "진행 완료": "bg-emerald-100 text-emerald-700",
};

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/** 발송 예약 태그 글자: 12/20(일) 발송 예정 (한국 날짜 기준) */
export function scheduledLabel(iso: string) {
  const k = new Date(new Date(iso).getTime() + 9 * 3600e3);
  return `${k.getUTCMonth() + 1}/${k.getUTCDate()}(${WEEK[k.getUTCDay()]}) 발송 예정`;
}

/**
 * 복습 테스트 진행상황 표시 (링크 공유 전 / 발송 대기 중 / 문제 풀이 중 / 진행 완료).
 * 발송 대기 중일 때만 옆에 '12/20(일) 발송 예정' 태그를 붙인다 (관리자가 넣은 예약, 멘토는 보기만).
 */
export function ReviewStatusBadge({
  status,
  quiet = false,
  scheduledAt = null,
}: {
  status: ReviewStatus;
  quiet?: boolean;
  scheduledAt?: string | null;
}) {
  // quiet: 목록형 화면용, 덜 굵고 모서리도 살짝만 둥글게
  const shape = quiet ? "font-medium rounded-md px-2 py-0.5" : "font-bold rounded-full px-2.5 py-1";
  const badge = <span className={`${shape} ${STYLE[status]} whitespace-nowrap`}>{status}</span>;
  if (status !== "발송 대기 중" || !scheduledAt) return badge;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {badge}
      <span className={`${shape} bg-white border border-sky-300 text-sky-700 whitespace-nowrap`}>{scheduledLabel(scheduledAt)}</span>
    </span>
  );
}
