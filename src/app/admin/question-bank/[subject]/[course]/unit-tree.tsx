"use client";

import { useMemo, useState } from "react";
import type { BankQuestion, UnitNode } from "@/lib/question-bank/units";

/** 단원 트리: 체크(상위를 누르면 하위 전체), 접기/펼치기, 전체선택 */
type Flat = { key: string; node: UnitNode; depth: number; leaves: string[] };

function flatten(nodes: UnitNode[], depth = 0, prefix = ""): Flat[] {
  const out: Flat[] = [];
  nodes.forEach((n, i) => {
    const key = prefix ? `${prefix}-${i}` : String(i);
    const kids = n.children?.length ? flatten(n.children, depth + 1, key) : [];
    const leaves = kids.length ? kids.filter((k) => !k.node.children?.length).map((k) => k.key) : [key];
    out.push({ key, node: n, depth, leaves }, ...kids);
  });
  return out;
}

const INDENT = ["pl-4", "pl-11", "pl-[4.5rem]", "pl-24"];
const TEXT = ["font-bold text-ink", "font-semibold text-ink/85", "text-ink/75", "text-ink/70"];

export function UnitTree({ units, questions = {} }: { units: UnitNode[]; questions?: Record<string, BankQuestion[]> }) {
  const rows = useMemo(() => flatten(units), [units]);
  const allLeaves = useMemo(() => rows.filter((r) => !r.node.children?.length).map((r) => r.key), [rows]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [openQ, setOpenQ] = useState<string | null>(null);
  const countOf = (leaves: string[]) => leaves.reduce((n, k) => n + (questions[k]?.length ?? 0), 0);
  const checkedQ = countOf([...checked]);

  const stateOf = (leaves: string[]) => {
    const n = leaves.filter((k) => checked.has(k)).length;
    return n === 0 ? "none" : n === leaves.length ? "all" : "some";
  };

  const toggle = (leaves: string[]) => {
    const on = stateOf(leaves) !== "all";
    setChecked((prev) => {
      const next = new Set(prev);
      leaves.forEach((k) => (on ? next.add(k) : next.delete(k)));
      return next;
    });
  };

  const toggleOpen = (key: string) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // 접힌 단원의 하위는 숨김
  const visible = rows.filter((r) => {
    const parts = r.key.split("-");
    for (let i = 1; i < parts.length; i++) if (closed.has(parts.slice(0, i).join("-"))) return false;
    return true;
  });

  const allState = stateOf(allLeaves);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-bold text-ink/70">단원 선택</span>
        <button
          type="button"
          onClick={() => toggle(allLeaves)}
          className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
            allState === "all"
              ? "bg-indigo text-white border-indigo"
              : "bg-white text-ink/60 border-ink/15 hover:border-indigo hover:text-indigo"
          }`}
        >
          ✓ {allState === "all" ? "전체해제" : "전체선택"}
        </button>
        <span className="text-xs text-ink/45">
          {checked.size} / {allLeaves.length}개 선택 · 문제 {checkedQ}개
        </span>
      </div>

      <div className="rounded-2xl bg-white border border-ink/5 shadow-sm overflow-hidden divide-y divide-ink/5">
        {visible.map((r) => {
          const hasKids = !!r.node.children?.length;
          const st = stateOf(r.leaves);
          const isClosed = closed.has(r.key);
          const qn = countOf(r.leaves);
          const qs = hasKids ? [] : (questions[r.key] ?? []);
          return (
            <div key={r.key}>
            <div
              className={`flex items-center gap-2.5 pr-4 py-3 ${INDENT[r.depth] ?? INDENT[3]} ${
                r.depth === 0 ? "bg-gradient-to-r from-indigo/[0.04] to-transparent" : ""
              } hover:bg-indigo/[0.03] transition`}
            >
              {hasKids ? (
                <button
                  type="button"
                  onClick={() => toggleOpen(r.key)}
                  aria-label={isClosed ? "펼치기" : "접기"}
                  className="w-5 h-5 shrink-0 rounded-md border border-ink/15 text-ink/45 text-xs leading-none flex items-center justify-center hover:border-indigo hover:text-indigo transition"
                >
                  {isClosed ? "+" : "−"}
                </button>
              ) : (
                <span className="w-5 shrink-0" />
              )}
              <button
                type="button"
                role="checkbox"
                aria-checked={st === "all" ? true : st === "some" ? "mixed" : false}
                onClick={() => toggle(r.leaves)}
                className="flex items-center gap-2.5 min-w-0 text-left"
              >
                <span
                  className={`w-5 h-5 shrink-0 rounded-md border flex items-center justify-center text-[11px] font-bold transition ${
                    st === "all"
                      ? "bg-indigo border-indigo text-white"
                      : st === "some"
                        ? "bg-indigo/15 border-indigo text-indigo"
                        : "bg-white border-ink/20"
                  }`}
                >
                  {st === "all" ? "✓" : st === "some" ? "−" : ""}
                </span>
                <span className={`text-sm ${TEXT[r.depth] ?? TEXT[3]}`}>{r.node.title}</span>
              </button>
              {qn > 0 &&
                (hasKids ? (
                  <span className="ml-auto shrink-0 text-[11px] text-ink/40">문제 {qn}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setOpenQ(openQ === r.key ? null : r.key)}
                    className={`ml-auto shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      openQ === r.key
                        ? "bg-indigo text-white border-indigo"
                        : "bg-indigo/5 text-indigo border-indigo/20 hover:border-indigo"
                    }`}
                  >
                    문제 {qn} {openQ === r.key ? "▲" : "▼"}
                  </button>
                ))}
            </div>
            {openQ === r.key && qs.length > 0 && <QuestionList list={qs} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const TYPE_STYLE: Record<BankQuestion["type"], string> = {
  OX: "bg-indigo/10 text-indigo",
  선택: "bg-violet/10 text-violet",
  빈칸: "bg-fuchsia/10 text-fuchsia",
};

function QuestionList({ list }: { list: BankQuestion[] }) {
  return (
    <div className="bg-ink/[0.02] px-4 py-4 sm:pl-[4.5rem] space-y-2.5 max-h-[70vh] overflow-y-auto">
      {list.map((q) => (
        <div key={q.code} className="rounded-xl bg-white border border-ink/5 p-3.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="font-mono font-bold tracking-wider text-ink/80 bg-ink/5 rounded-md px-2 py-0.5 select-all">{q.code}</span>
            <span className={`rounded-full px-2 py-0.5 font-semibold ${TYPE_STYLE[q.type]}`}>{q.type}</span>
            <span className="text-ink/35">{q.no}번</span>
          </div>
          <p className="mt-2 text-sm text-ink/85 whitespace-pre-line leading-relaxed">{q.body}</p>
          <p className="mt-2 text-xs text-ink/55">
            <span className="font-semibold text-indigo">정답</span> {q.answer}
          </p>
        </div>
      ))}
    </div>
  );
}
