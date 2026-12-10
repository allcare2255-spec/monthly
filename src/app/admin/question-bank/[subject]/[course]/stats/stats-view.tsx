"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import type { BankStatRow } from "@/lib/question-bank/assign";

type LogRow = { id: string; code: string; title: string; createdAt: string; student: string | null; mentor: string | null; count: number };

const pct = (r: BankStatRow) => {
  const done = r.correct + r.wrong;
  return done ? Math.round((r.correct / done) * 100) : null;
};

const SORTS = {
  wrong: { label: "정답률 낮은 순", fn: (a: BankStatRow, b: BankStatRow) => (pct(a) ?? 101) - (pct(b) ?? 101) || b.given - a.given },
  given: { label: "많이 낸 순", fn: (a: BankStatRow, b: BankStatRow) => b.given - a.given },
  unit: { label: "단원·번호 순", fn: (a: BankStatRow, b: BankStatRow) => a.unitKey.localeCompare(b.unitKey) || a.no - b.no },
} as const;

/** 문제별 정답률 표 + 출제 기록 */
export function StatsView({ rows, log }: { rows: BankStatRow[]; log: LogRow[] }) {
  const [tab, setTab] = useState<"q" | "log">("q");
  const [sort, setSort] = useState<keyof typeof SORTS>("wrong");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const shown = useMemo(() => {
    const t = q.trim().toUpperCase();
    return rows
      .filter((r) => !t || r.code.includes(t) || r.records.some((x) => x.student.includes(q.trim())))
      .sort(SORTS[sort].fn);
  }, [rows, q, sort]);

  const pill = (on: boolean) =>
    `rounded-full border px-3 py-1 text-xs font-semibold transition ${
      on ? "bg-indigo text-white border-indigo" : "bg-white text-ink/60 border-ink/15 hover:border-indigo hover:text-indigo"
    }`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={pill(tab === "q")} onClick={() => setTab("q")}>
          문제별 정답률 ({rows.length})
        </button>
        <button type="button" className={pill(tab === "log")} onClick={() => setTab("log")}>
          출제 기록 ({log.length})
        </button>
      </div>

      {tab === "q" ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="문제 코드 또는 학생 이름"
              className="rounded-xl border border-ink/10 px-3 py-2 text-sm outline-none focus:border-indigo w-56"
            />
            {(Object.keys(SORTS) as (keyof typeof SORTS)[]).map((k) => (
              <button key={k} type="button" className={pill(sort === k)} onClick={() => setSort(k)}>
                {SORTS[k].label}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <div className="rounded-2xl bg-white border border-ink/5 p-8 text-center text-sm text-ink/45">아직 낸 문제가 없습니다.</div>
          ) : (
            <div className="rounded-2xl bg-white border border-ink/5 shadow-sm overflow-x-auto">
              <table className="w-full text-sm whitespace-nowrap">
                <thead className="bg-ink/[0.03] text-xs text-ink/50">
                  <tr>
                    <th className="text-left font-semibold px-4 py-2.5">문제 코드</th>
                    <th className="text-left font-semibold px-3 py-2.5">단원</th>
                    <th className="text-right font-semibold px-3 py-2.5">낸 학생</th>
                    <th className="text-right font-semibold px-3 py-2.5">맞힘</th>
                    <th className="text-right font-semibold px-3 py-2.5">틀림</th>
                    <th className="text-right font-semibold px-3 py-2.5">안 풂</th>
                    <th className="text-right font-semibold px-4 py-2.5">정답률</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/5">
                  {shown.map((r) => {
                    const p = pct(r);
                    const isOpen = open === r.code;
                    return (
                      <Fragment key={r.code}>
                        <tr
                          key={r.code}
                          onClick={() => setOpen(isOpen ? null : r.code)}
                          className="cursor-pointer hover:bg-indigo/[0.03] transition"
                        >
                          <td className="px-4 py-2.5">
                            <span className="font-mono font-bold tracking-wider text-ink/80">{r.code}</span>
                            <span className="ml-2 text-[11px] text-ink/35">
                              {r.type} {r.no}번
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-ink/60 max-w-[16rem] truncate">{r.unit}</td>
                          <td className="px-3 py-2.5 text-right">{r.given}</td>
                          <td className="px-3 py-2.5 text-right text-indigo font-semibold">{r.correct}</td>
                          <td className="px-3 py-2.5 text-right text-rose font-semibold">{r.wrong}</td>
                          <td className="px-3 py-2.5 text-right text-ink/40">{r.pending}</td>
                          <td className="px-4 py-2.5 text-right">
                            {p == null ? (
                              <span className="text-ink/30">-</span>
                            ) : (
                              <span className={`font-bold ${p < 50 ? "text-rose" : p < 80 ? "text-sunset" : "text-indigo"}`}>{p}%</span>
                            )}
                          </td>
                        </tr>
                        {isOpen && (
                          <tr key={r.code + "-d"} className="bg-ink/[0.02]">
                            <td colSpan={7} className="px-4 py-3 whitespace-normal">
                              <div className="flex flex-wrap gap-1.5">
                                {r.records.map((x, i) => (
                                  <Link
                                    key={i}
                                    href={`/mentor/review/${x.setId}`}
                                    className={`rounded-full px-2.5 py-1 text-xs font-semibold border ${
                                      x.result === "맞음"
                                        ? "bg-indigo/10 text-indigo border-indigo/20"
                                        : x.result === "틀림"
                                          ? "bg-rose/10 text-rose border-rose/20"
                                          : "bg-white text-ink/45 border-ink/10"
                                    }`}
                                  >
                                    {x.student} · {x.date} · {x.result}
                                  </Link>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-ink/40">정답률은 처음 푼 기록 기준입니다. 오답 다시 풀기는 세지 않습니다. 줄을 누르면 학생별 결과가 보입니다.</p>
        </>
      ) : log.length === 0 ? (
        <div className="rounded-2xl bg-white border border-ink/5 p-8 text-center text-sm text-ink/45">아직 출제 기록이 없습니다.</div>
      ) : (
        <div className="rounded-2xl bg-white border border-ink/5 shadow-sm overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap">
            <thead className="bg-ink/[0.03] text-xs text-ink/50">
              <tr>
                <th className="text-left font-semibold px-4 py-2.5">만든 날</th>
                <th className="text-left font-semibold px-3 py-2.5">학생</th>
                <th className="text-left font-semibold px-3 py-2.5">멘토</th>
                <th className="text-left font-semibold px-3 py-2.5">테스트</th>
                <th className="text-right font-semibold px-4 py-2.5">문제</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/5">
              {log.map((l) => (
                <tr key={l.id} className="hover:bg-indigo/[0.03] transition">
                  <td className="px-4 py-2.5 text-ink/60">
                    {new Date(new Date(l.createdAt).getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ")}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-ink">{l.student ?? "-"}</td>
                  <td className="px-3 py-2.5 text-ink/60">{l.mentor ?? "-"}</td>
                  <td className="px-3 py-2.5">
                    <Link href={`/mentor/review/${l.id}`} className="text-indigo hover:underline">
                      {l.title}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-right">{l.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
