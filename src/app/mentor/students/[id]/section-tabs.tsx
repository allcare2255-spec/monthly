"use client";

import { useEffect, useState } from "react";

export type SectionTab = { key: string; label: string };

/**
 * 학생 이름 옆 카테고리 버튼: 전체 / 학생 정보 / 복습 테스트 / ... / 요청 사항.
 * 누르면 그 칸(data-sec)만 보이고 나머지는 숨긴다. 화면 구조는 그대로 두고 CSS 로만 숨긴다.
 * 칸 묶음(data-col)은 고른 칸이 없으면 통째로 숨겨서, 한 칸만 볼 때는 넓게 한 줄로 보인다.
 */
export function SectionTabs({ tabs, storageKey }: { tabs: SectionTab[]; storageKey: string }) {
  const [view, setView] = useState("all");

  // 새로고침해도 고른 카테고리 유지 (이 브라우저 탭 안에서만)
  useEffect(() => {
    const saved = sessionStorage.getItem(storageKey);
    if (saved && tabs.some((t) => t.key === saved)) setView(saved);
  }, [storageKey, tabs]);

  function pick(key: string) {
    setView(key);
    sessionStorage.setItem(storageKey, key);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // 달력은 전체 보기에선 작은 달력, '달력' 카테고리에선 큰 달력만
  const calCss =
    view === "calendar"
      ? `[data-student-page] [data-cal-mini]{display:none}`
      : `[data-student-page] [data-cal-full]{display:none}`;
  // 복습 테스트도 전체 보기에선 카드, '복습 테스트' 카테고리에선 표
  const revCss =
    view === "review"
      ? `[data-student-page] [data-rev-cards]{display:none}`
      : `[data-student-page] [data-rev-table]{display:none}`;
  // 시간표 안내 문구(이름 아래)는 '시간표' 카테고리에서만
  const noteCss = view === "routine" ? "" : `[data-student-page] [data-routine-note]{display:none}`;
  const css =
    view === "all"
      ? calCss + revCss + noteCss
      : `${calCss}${revCss}${noteCss}
[data-student-page] [data-sec]:not([data-sec="${view}"]){display:none}
[data-student-page] [data-col]:not([data-col~="${view}"]){display:none}
[data-student-page] [data-cols]{grid-template-columns:minmax(0,1fr)!important}`;

  return (
    <>
      {css && <style>{css}</style>}
      <nav aria-label="학생 화면 카테고리" className="flex flex-wrap gap-1.5 lg:justify-end">
        {[{ key: "all", label: "전체 보기" }, ...tabs].map((t) => {
          const on = view === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => pick(t.key)}
              aria-pressed={on}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                on ? "bg-indigo text-white shadow-sm shadow-indigo/30" : "bg-white border border-ink/10 text-ink/60 hover:border-indigo/40 hover:text-indigo"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </nav>
    </>
  );
}
