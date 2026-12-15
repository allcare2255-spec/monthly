import type { ReactNode } from "react";

/**
 * 멘토 메뉴 화면 공통 제목 (학생 목록 / 복습 테스트 / 달력).
 * 영어 소제목 + 그라데이션 큰 제목 + (있으면) 설명 한 줄. 크기·색을 여기서만 정한다.
 */
export function PageTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-end justify-between flex-wrap gap-4">
      <div>
        <div className="text-[11px] uppercase tracking-[0.25em] text-indigo font-semibold">{eyebrow}</div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-gradient mt-2">{title}</h1>
        {description && <p className="text-ink/55 mt-2 text-sm">{description}</p>}
      </div>
      {action}
    </div>
  );
}
