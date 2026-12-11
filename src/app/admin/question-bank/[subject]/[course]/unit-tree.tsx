"use client";

import { useMemo, useState } from "react";
import type { UnitNode } from "@/lib/question-bank/units";
import { AssignPanel, type BankStudent } from "./assign-panel";

/** 단원 트리: 체크(상위를 누르면 하위 전체), 접기/펼치기, 전체선택 */
type Flat = { key: string; node: UnitNode; depth: number; leaves: string[] };

function flatten(nodes: UnitNode[], depth = 0, prefix = ""): Flat[] {
  const out: Flat[] = [];
  nodes.forEach((n, i) => {
    const key = prefix ? `${prefix}-${i}` : String(i);
    const kids = n.children?.length ? flatten(n.children, depth + 1, key) : [];
    const leaves = kids.length
      ? kids.filter((k) => !k.node.children?.length).map((k) => k.key)
      : [key];
    out.push({ key, node: n, depth, leaves }, ...kids);
  });
  return out;
}

const INDENT = ["pl-4", "pl-11", "pl-[4.5rem]", "pl-24"];
const TEXT = [
  "font-bold text-ink",
  "font-semibold text-ink/85",
  "text-ink/75",
  "text-ink/70",
];

export function UnitTree({
  units,
  counts = {},
  subject,
  course,
  view = "",
  students,
}: {
  units: UnitNode[];
  counts?: Record<string, number>;
  subject: string;
  course: string;
  view?: string;
  students: BankStudent[];
}) {
  const rows = useMemo(() => flatten(units), [units]);
  const allLeaves = useMemo(
    () => rows.filter((r) => !r.node.children?.length).map((r) => r.key),
    [rows],
  );
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const countOf = (leaves: string[]) =>
    leaves.reduce((n, k) => n + (counts[k] ?? 0), 0);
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
    for (let i = 1; i < parts.length; i++)
      if (closed.has(parts.slice(0, i).join("-"))) return false;
    return true;
  });

  const allState = stateOf(allLeaves);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
      <div className="space-y-3 min-w-0">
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
            return (
              <div key={r.key}>
                <div
                  className={`flex items-center gap-2.5 pr-4 py-3 ${INDENT[r.depth] ?? INDENT[3]} ${
                    r.depth === 0
                      ? "bg-gradient-to-r from-indigo/[0.04] to-transparent"
                      : ""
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
                    aria-checked={
                      st === "all" ? true : st === "some" ? "mixed" : false
                    }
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
                    <span className={`text-sm ${TEXT[r.depth] ?? TEXT[3]}`}>
                      {r.node.title}
                    </span>
                  </button>
                  {qn > 0 && (
                    <span className="ml-auto shrink-0 text-[11px] text-ink/40">
                      문제 {qn}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {/* 넓은 화면: 트리 오른쪽에 붙어 스크롤을 따라옴, 좁은 화면: 트리 아래 */}
      <aside className="lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
        <AssignPanel
          subject={subject}
          course={course}
          view={view}
          unitKeys={allLeaves.filter(
            (k) => checked.has(k) && (counts[k] ?? 0) > 0,
          )}
          questionCount={checkedQ}
          students={students}
          // 테스트 과목만 공부 순서·난이도가 매겨져 있어 출제 순서를 고를 수 있다 (units.ts hasStudyOrder 와 같은 기준)
          ordered={subject === "test"}
        />
      </aside>
    </div>
  );
}
