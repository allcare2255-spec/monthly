"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ReviewStatus } from "@/lib/review/store";
import { ReviewStatusBadge, REVIEW_STATUSES } from "./status-badge";

export type ReviewRow = {
  id: string;
  title: string;
  subject: string | null;
  created_at: string;
  status: ReviewStatus;
  studentName: string | null;
  /** 관리자가 넣은 발송 예약 시각 (발송 대기 중일 때 날짜 태그로 보임) */
  scheduledSendAt?: string | null;
};

const STATUSES = REVIEW_STATUSES;
const PAGE = 40;

/** 제목 끝 '(12/13)' 을 출제일로 쓰고, 없으면 만든 날(KST)로. 정렬용 키와 화면용 이름을 돌려준다 */
function issueDate(title: string, createdAt: string) {
  const created = new Date(createdAt);
  const kst = new Date(created.getTime() + 9 * 3600 * 1000);
  const cy = kst.getUTCFullYear();
  const cm = kst.getUTCMonth() + 1;
  const m = title.match(/\((\d{1,2})\/(\d{1,2})\)\s*$/);
  let y = cy, mo = cm, d = kst.getUTCDate();
  let cleanTitle = title;
  if (m) {
    mo = Number(m[1]);
    d = Number(m[2]);
    if (mo > cm) y = cy - 1; // 1월에 만든 12월 복습
    cleanTitle = title.slice(0, m.index).trim();
  }
  const key = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const dow = "일월화수목금토"[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  return { key, label: `${mo}월 ${d}일 (${dow})`, cleanTitle };
}

/**
 * 복습 목록 (출제일별 표). 전체 학생 테스트 화면과 학생 화면이 같이 쓴다.
 * 학생 화면(oneStudent)에서는 학생 칸·학생 고르기를 빼고, 링크에 ?from=student 를 붙인다.
 */
export function ReviewList({ rows, oneStudent = false, pageSize = PAGE }: { rows: ReviewRow[]; oneStudent?: boolean; pageSize?: number }) {
  const [q, setQ] = useState("");
  const [student, setStudent] = useState("");
  const [subject, setSubject] = useState("");
  const [status, setStatus] = useState<ReviewStatus | "">("");
  const [limit, setLimit] = useState(pageSize);

  const items = useMemo(
    () =>
      rows
        .map((r) => ({ ...r, ...issueDate(r.title, r.created_at) }))
        .sort((a, b) => (a.key === b.key ? b.created_at.localeCompare(a.created_at) : b.key.localeCompare(a.key))),
    [rows],
  );

  const students = useMemo(
    () => Array.from(new Set(rows.map((r) => r.studentName).filter(Boolean) as string[])).sort((a, b) => a.localeCompare(b, "ko")),
    [rows],
  );
  const subjects = useMemo(
    () => Array.from(new Set(rows.map((r) => r.subject).filter(Boolean) as string[])).sort((a, b) => a.localeCompare(b, "ko")),
    [rows],
  );

  // 상태 칩 숫자는 상태를 뺀 나머지 조건으로 센다
  const base = items.filter((r) => {
    if (student && r.studentName !== student) return false;
    if (subject && r.subject !== subject) return false;
    if (q.trim()) {
      const k = q.trim().toLowerCase();
      const hay = `${r.title} ${r.studentName ?? ""} ${r.subject ?? ""}`.toLowerCase();
      if (!hay.includes(k)) return false;
    }
    return true;
  });
  const filtered = status ? base.filter((r) => r.status === status) : base;
  const shown = filtered.slice(0, limit);

  // 출제일별로 묶기
  const groups: { key: string; label: string; rows: typeof shown }[] = [];
  for (const r of shown) {
    const last = groups[groups.length - 1];
    if (last && last.key === r.key) last.rows.push(r);
    else groups.push({ key: r.key, label: r.label, rows: [r] });
  }

  const resetLimit = () => setLimit(pageSize);
  const cols = oneStudent ? "md:grid-cols-[1fr_120px_110px]" : "md:grid-cols-[1fr_110px_120px_110px]";
  const selectCls =
    "h-10 appearance-none rounded-lg border border-ink/15 bg-white pl-3 pr-9 text-sm text-ink/80 cursor-pointer hover:border-ink/30 focus:outline-none focus:border-indigo";

  return (
    <div className="space-y-4">
      {/* 검색 + 필터 */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink/40" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="9" cy="9" r="6" />
            <path d="m14 14 4 4" strokeLinecap="round" />
          </svg>
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); resetLimit(); }}
            placeholder={oneStudent ? "제목, 과목으로 찾기" : "제목, 학생, 과목으로 찾기"}
            className="h-10 w-full rounded-lg border border-ink/15 bg-white pl-9 pr-3 text-sm text-ink placeholder:text-ink/40 hover:border-ink/30 focus:outline-none focus:border-indigo"
          />
        </div>
        {!oneStudent && (
          <Select value={student} onChange={(v) => { setStudent(v); resetLimit(); }} className={selectCls} all="학생 전체" options={students} />
        )}
        <Select value={subject} onChange={(v) => { setSubject(v); resetLimit(); }} className={selectCls} all="과목 전체" options={subjects} />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {([""] as (ReviewStatus | "")[]).concat(STATUSES).map((s) => {
          const n = s ? base.filter((r) => r.status === s).length : base.length;
          const on = status === s;
          return (
            <button
              key={s || "all"}
              type="button"
              onClick={() => { setStatus(s); resetLimit(); }}
              className={`h-8 rounded-md px-3 text-[13px] border transition ${
                on ? "border-indigo bg-indigo/[0.06] text-indigo font-semibold" : "border-ink/15 bg-white text-ink/65 hover:border-ink/30"
              }`}
            >
              {s || "전체"} <span className={on ? "text-indigo/70" : "text-ink/40"}>{n}</span>
            </button>
          );
        })}
      </div>

      {/* 목록 */}
      <div className="rounded-lg bg-white border border-ink/10 overflow-hidden">
        <div className={`hidden md:grid ${cols} gap-4 px-5 py-2.5 border-b border-ink/10 bg-indigo/[0.04] text-xs font-medium text-ink/55`}>
          <div>제목</div>
          {!oneStudent && <div>학생</div>}
          <div>과목</div>
          <div>상태</div>
        </div>

        {groups.length === 0 && (
          <p className="text-center text-ink/55 py-16 text-sm">
            {rows.length === 0 ? "아직 출제한 복습이 없습니다. 오른쪽 위 “+ 새 복습 출제”로 시작하세요." : "조건에 맞는 복습이 없습니다."}
          </p>
        )}

        {groups.map((g) => (
          <div key={g.key}>
            <div className="px-5 pt-4 pb-1.5 text-xs font-medium text-ink/50">
              {g.label} <span className="text-ink/35">· {g.rows.length}개</span>
            </div>
            {g.rows.map((r) => (
              <Link
                key={r.id}
                href={oneStudent ? `/mentor/review/${r.id}?from=student` : `/mentor/review/${r.id}`}
                className={`block md:grid ${cols} md:items-center gap-4 px-5 py-3 border-b border-ink/[0.06] hover:bg-ink/[0.02] transition`}
              >
                <div className="text-[15px] font-medium text-ink truncate" title={r.title}>{r.cleanTitle}</div>
                <div className="mt-1.5 md:mt-0 flex flex-wrap items-center gap-1.5 md:contents">
                  {!oneStudent && <div className="text-sm text-ink/70 truncate">{r.studentName ?? "-"}</div>}
                  <div className="text-sm text-ink/55 truncate">{r.subject ?? "-"}</div>
                  <div className="text-xs"><ReviewStatusBadge status={r.status} quiet scheduledAt={r.scheduledSendAt} /></div>
                </div>
              </Link>
            ))}
          </div>
        ))}
      </div>

      {filtered.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((n) => n + pageSize)}
          className="w-full rounded-lg border border-ink/15 bg-white py-2.5 text-sm text-ink/70 hover:border-ink/30"
        >
          더 보기 ({filtered.length - limit}개 남음)
        </button>
      )}
    </div>
  );
}

/** 브라우저 기본 화살표 대신 얇은 화살표를 붙인 선택 상자 */
function Select({
  value, onChange, className, all, options,
}: {
  value: string; onChange: (v: string) => void; className: string; all: string; options: string[];
}) {
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
        <option value="">{all}</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
      <svg className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink/40" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
