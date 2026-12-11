"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

export type BankStudent = { id: string; name: string; mentor: string | null };

type Result = {
  studentId: string;
  studentName: string;
  ok: boolean;
  given: number;
  available: number;
  setId?: string;
  code?: string;
  error?: string;
};

const ORDERS = [
  { id: "study", label: "공부 순서", hint: "단원 순서대로, 기본 개념부터" },
  { id: "easy", label: "쉬운 순", hint: "쉬운 문제부터 (같은 난이도는 공부 순서)" },
  { id: "random", label: "무작위", hint: "아무 순서로 골라 냄" },
] as const;

function todayKst() {
  return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
}

/** 단원 트리 아래 출제 칸: 학생·문제 수·출제일을 정하고 학생마다 안 받은 문제로 복습 테스트를 만든다 */
export function AssignPanel({
  subject,
  course,
  view = "",
  unitKeys,
  questionCount,
  students,
  ordered = false,
}: {
  subject: string;
  course: string;
  view?: string;
  unitKeys: string[];
  questionCount: number;
  students: BankStudent[];
  /** 출제 순서(공부 순서·쉬운 순·무작위)를 고를 수 있는 과목인지 */
  ordered?: boolean;
}) {
  const [order, setOrder] = useState<(typeof ORDERS)[number]["id"]>("study");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [count, setCount] = useState("20");
  const [date, setDate] = useState(todayKst());
  const [remaining, setRemaining] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);

  const shown = useMemo(() => {
    const t = q.trim();
    return students.filter((s) => !picked.includes(s.id) && (!t || s.name.includes(t) || (s.mentor ?? "").includes(t)));
  }, [q, students, picked]);
  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  // 고른 단원 기준으로 학생마다 아직 안 받은 문제 수
  const keyStr = unitKeys.join(",") + "|" + picked.join(",");
  useEffect(() => {
    if (!unitKeys.length || !picked.length) {
      setRemaining({});
      return;
    }
    let off = false;
    const t = setTimeout(async () => {
      const res = await fetch("/api/admin/question-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remaining", subject, course, view, unitKeys, studentIds: picked }),
      }).catch(() => null);
      const j = await res?.json().catch(() => null);
      if (!off && j?.remaining) setRemaining(j.remaining);
    }, 250);
    return () => {
      off = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyStr, subject, course, view]);

  const n = Number(count);
  const ready = unitKeys.length > 0 && questionCount > 0 && picked.length > 0 && n >= 1 && !!date && !busy;

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    setResults(null);
    try {
      const res = await fetch("/api/admin/question-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, course, view, unitKeys, studentIds: picked, count: n, date, ...(ordered ? { order } : {}) }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "출제에 실패했습니다.");
      setResults(j.results);
      setRemaining({});
      setPicked([]);
    } catch (e: any) {
      setError(e?.message || "출제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white border border-ink/5 shadow-sm p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-extrabold text-ink">출제하기</h2>
        <span className="text-xs text-ink/45">
          {unitKeys.length ? `고른 단원 ${unitKeys.length}개 · 문제 ${questionCount}개` : "위에서 단원을 체크하세요"}
        </span>
      </div>

      <div className="space-y-2">
        <div className="text-sm font-bold text-ink/70">누구에게</div>
        {picked.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {picked.map((id) => {
              const s = byId.get(id);
              const left = remaining[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPicked((p) => p.filter((x) => x !== id))}
                  className="rounded-full bg-indigo text-white px-3 py-1 text-xs font-semibold hover:bg-indigo/85 transition"
                >
                  {s?.name}
                  {left != null && <span className="ml-1 opacity-80">· 남은 {left}</span>} ✕
                </button>
              );
            })}
          </div>
        )}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="학생 또는 멘토 이름 검색"
          className="w-full rounded-xl border border-ink/10 px-3 py-2 text-sm outline-none focus:border-indigo"
        />
        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
          {shown.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setPicked((p) => [...p, s.id])}
              className="rounded-full border border-ink/15 bg-white px-3 py-1 text-xs text-ink/70 hover:border-indigo hover:text-indigo transition"
            >
              {s.name}
              {s.mentor && <span className="text-ink/35"> · {s.mentor}</span>}
            </button>
          ))}
          {shown.length === 0 && <span className="text-xs text-ink/40">맞는 학생이 없습니다</span>}
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <label className="space-y-1.5">
          <div className="text-sm font-bold text-ink/70">문제 수</div>
          <input
            type="number"
            min={1}
            max={200}
            value={count}
            onChange={(e) => setCount(e.target.value)}
            className="w-28 rounded-xl border border-ink/10 px-3 py-2 text-sm outline-none focus:border-indigo"
          />
        </label>
        <label className="space-y-1.5">
          <div className="text-sm font-bold text-ink/70">출제일</div>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-xl border border-ink/10 px-3 py-2 text-sm outline-none focus:border-indigo"
          />
        </label>
      </div>

      {ordered && (
        <div className="space-y-1.5">
          <div className="text-sm font-bold text-ink/70">출제 순서</div>
          <div className="flex flex-wrap gap-1.5">
            {ORDERS.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setOrder(o.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${
                  order === o.id ? "bg-indigo text-white border-indigo" : "bg-white text-ink/70 border-ink/15 hover:border-indigo hover:text-indigo"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          <div className="text-xs text-ink/45">{ORDERS.find((o) => o.id === order)?.hint}</div>
        </div>
      )}

      <p className="text-xs text-ink/45 leading-relaxed">
        학생마다 고른 단원에서 아직 받지 않은 문제만 {ordered ? "고른 순서대로" : "무작위로"} 골라 냅니다. 남은 문제가 적으면 남은 만큼만 냅니다.
        만든 테스트는 학생 담당 멘토의 복습 테스트 목록에 올라갑니다.
      </p>

      <button
        type="button"
        disabled={!ready}
        onClick={submit}
        className="w-full rounded-xl bg-indigo text-white px-6 py-2.5 text-sm font-bold shadow-sm hover:bg-indigo/90 disabled:opacity-40 disabled:cursor-not-allowed transition"
      >
        {busy ? "출제 중…" : picked.length ? `${picked.length}명에게 ${n || 0}문제씩 출제` : "출제"}
      </button>

      {error && <p className="text-sm text-rose font-semibold">{error}</p>}

      {results && (
        <div className="rounded-xl bg-ink/[0.02] border border-ink/5 divide-y divide-ink/5">
          {results.map((r) => (
            <div key={r.studentId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
              <span className="font-bold text-ink">{r.studentName}</span>
              {r.ok ? (
                <>
                  <span className="text-ink/70">
                    {r.given}문제 출제
                    {r.given < n && <span className="text-sunset"> (남은 문제가 {r.available}개뿐이라 전부 냄)</span>}
                  </span>
                  <span className="font-mono text-xs text-ink/50">{r.code}</span>
                  <Link href={`/mentor/review/${r.setId}`} className="ml-auto text-xs font-semibold text-indigo hover:underline">
                    테스트 보기 →
                  </Link>
                </>
              ) : (
                <span className="text-rose">{r.error}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
