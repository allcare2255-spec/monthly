"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ReviewStatus } from "@/lib/review/store";
import { ReviewStatusBadge } from "./status-badge";

export type ReviewRow = {
  id: string;
  title: string;
  subject: string | null;
  created_at: string;
  status: ReviewStatus;
  studentName: string | null;
};

const STATUSES: ReviewStatus[] = ["링크 공유 전", "문제 풀이 중", "진행 완료"];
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

export function ReviewList({ rows }: { rows: ReviewRow[] }) {
  const [q, setQ] = useState("");
  const [student, setStudent] = useState("");
  const [subject, setSubject] = useState("");
  const [status, setStatus] = useState<ReviewStatus | "">("");
  const [limit, setLimit] = useState(PAGE);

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

  const resetLimit = () => setLimit(PAGE);
  const selectCls =
    "h-10 rounded-xl border border-ink/10 bg-white px-3 text-sm text-ink focus:outline-none focus:border-indigo focus:ring-2 focus:ring-indigo/15";

  return (
    <div className="space-y-4">
      {/* 검색 + 필터 */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/40 text-sm">⌕</span>
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); resetLimit(); }}
            placeholder="제목, 학생, 과목으로 찾기"
            className="h-10 w-full rounded-xl border border-ink/10 bg-white pl-8 pr-3 text-sm text-ink placeholder:text-ink/40 focus:outline-none focus:border-indigo focus:ring-2 focus:ring-indigo/15"
          />
        </div>
        <select value={student} onChange={(e) => { setStudent(e.target.value); resetLimit(); }} className={selectCls}>
          <option value="">학생 전체</option>
          {students.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={subject} onChange={(e) => { setSubject(e.target.value); resetLimit(); }} className={selectCls}>
          <option value="">과목 전체</option>
          {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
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
              className={`h-8 rounded-full px-3.5 text-[13px] font-semibold border transition ${
                on ? "bg-indigo text-white border-indigo" : "bg-white text-ink/70 border-ink/10 hover:border-indigo/40 hover:text-indigo"
              }`}
            >
              {s || "전체"} <span className={on ? "text-white/80" : "text-ink/45"}>{n}</span>
            </button>
          );
        })}
      </div>

      {/* 목록 */}
      <div className="rounded-2xl bg-white border border-ink/10 overflow-hidden">
        <div className="hidden md:grid grid-cols-[1fr_110px_120px_110px] gap-4 px-5 py-3 border-b border-ink/10 text-xs font-semibold text-ink/55">
          <div>제목</div>
          <div>학생</div>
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
            <div className="px-5 py-2 bg-ink/[0.03] border-b border-ink/10 text-[13px] font-bold text-ink/70">
              {g.label} <span className="font-medium text-ink/45">{g.rows.length}개</span>
            </div>
            {g.rows.map((r) => (
              <Link
                key={r.id}
                href={`/mentor/review/${r.id}`}
                className="block md:grid md:grid-cols-[1fr_110px_120px_110px] md:items-center gap-4 px-5 py-3.5 border-b border-ink/[0.07] last:border-b-0 hover:bg-indigo/[0.04] transition"
              >
                <div className="text-[15px] font-semibold text-ink truncate" title={r.title}>{r.cleanTitle}</div>
                <div className="mt-1.5 md:mt-0 flex flex-wrap items-center gap-1.5 md:contents">
                  <div className="text-sm font-semibold text-pink-600 truncate">{r.studentName ?? "-"}</div>
                  <div className="text-sm text-ink/70 truncate">{r.subject ?? "-"}</div>
                  <div className="text-xs"><ReviewStatusBadge status={r.status} /></div>
                </div>
              </Link>
            ))}
          </div>
        ))}
      </div>

      {filtered.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((n) => n + PAGE)}
          className="w-full rounded-xl border border-ink/10 bg-white py-2.5 text-sm font-semibold text-indigo hover:bg-indigo/5"
        >
          더 보기 ({filtered.length - limit}개 남음)
        </button>
      )}
    </div>
  );
}
