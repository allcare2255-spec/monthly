"use client";

import { useRef, useState, type ReactNode } from "react";

/** '더 보기'를 누르면 아래에 펼치고, 접기 버튼은 펼친 목록 맨 아래에 둔다 */
export function MoreToggle({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const btn =
    "w-full text-center text-sm font-semibold text-indigo rounded-xl border border-ink/10 bg-white py-2.5 hover:bg-indigo/5 select-none";

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={btn}>
        {label} ▼
      </button>
    );
  }
  return (
    <div ref={top} className="space-y-3">
      {children}
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          // 접은 뒤 '더 보기' 버튼이 화면에 보이도록
          requestAnimationFrame(() => top.current?.parentElement?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
        }}
        className={btn}
      >
        접기 ▲
      </button>
    </div>
  );
}
