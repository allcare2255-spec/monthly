"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PageTitle } from "@/components/PageTitle";
import { BOOK_STATUSES, MATERIAL_SUBJECTS } from "@/lib/consulting/materials";
import type { LibraryKind } from "@/lib/library/catalog";
import type { LibraryEntry, LibraryStudent, LibraryUse } from "@/lib/library/build";

const KINDS: { key: LibraryKind; label: string }[] = [
  { key: "workbook", label: "문제집" },
  { key: "lecture", label: "인강" },
  { key: "textbook", label: "교과서" },
];
const SUBJECTS = [...MATERIAL_SUBJECTS, "과목 미확인"];
const subjectRank = (s: string) => (SUBJECTS.includes(s) ? SUBJECTS.indexOf(s) : SUBJECTS.length);
const tab = (on: boolean) =>
  `rounded-lg px-3 py-1.5 text-sm font-semibold transition ${on ? "bg-indigo text-white" : "text-ink/60 hover:bg-ink/[0.05]"}`;

function Cover({ e, small }: { e: LibraryEntry; small?: boolean }) {
  const box = small ? "w-10 h-[54px] text-[8px]" : "w-[96px] h-[130px] text-[12px]";
  const [broken, setBroken] = useState(false);
  if (e.cover && !broken)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={e.cover}
        alt={`${e.name} 표지`}
        loading="lazy"
        onError={() => setBroken(true)}
        className={`${box} shrink-0 rounded-[3px] bg-white object-contain shadow-[0_4px_10px_rgba(11,16,32,0.12)] ring-1 ring-black/[0.04]`}
      />
    );
  return (
    <div className={`${box} shrink-0 rounded-[3px] border-l-[5px] border-ink/15 bg-[#F4F5F7] px-1.5 py-2 text-left shadow-[0_4px_10px_rgba(11,16,32,0.12)] overflow-hidden`}>
      <span className="font-bold leading-tight break-keep text-ink/60 line-clamp-5">{e.name}</span>
    </div>
  );
}

function Status({ u }: { u: LibraryUse }) {
  const s = BOOK_STATUSES.find((x) => x.key === u.status);
  return s ? <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${s.cls}`}>{s.label}</span> : null;
}

/** 어디에 적혀 있었는지 */
const sourceText = (u: LibraryUse) =>
  [u.shelf ? "교재 칸" : "", u.planCount ? `계획표 ${u.planCount}번` : ""].filter(Boolean).join(" · ");

export function LibraryView({ entries, students }: { entries: LibraryEntry[]; students: LibraryStudent[] }) {
  const [mode, setMode] = useState<"book" | "student">("book");
  const [kind, setKind] = useState<LibraryKind>("workbook");
  const [subject, setSubject] = useState("");
  const [grade, setGrade] = useState("");
  const [mentor, setMentor] = useState("");
  const [ended, setEnded] = useState(true);
  const [q, setQ] = useState("");
  const [openKey, setOpenKey] = useState<string | null>(null);

  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const grades = useMemo(() => [...new Set(students.map((s) => s.grade).filter(Boolean))].sort(), [students]);
  const mentors = useMemo(() => [...new Set(students.map((s) => s.mentor).filter(Boolean))].sort(), [students]);

  // 학생 조건으로 먼저 거르고, 쓰는 학생이 없는 책은 뺀다
  const visible = useMemo(() => {
    const ok = (id: string) => {
      const s = byId.get(id);
      return !!s && (!grade || s.grade === grade) && (!mentor || s.mentor === mentor) && (ended || !s.ended);
    };
    return entries
      .map((e) => ({ ...e, uses: e.uses.filter((u) => ok(u.studentId)) }))
      .filter((e) => e.uses.length > 0 && (!subject || e.subject === subject));
  }, [entries, byId, grade, mentor, ended, subject]);

  const word = q.trim().toLowerCase();
  const shelves = useMemo(() => {
    const list = visible.filter(
      (e) =>
        e.kind === kind &&
        (!word ||
          e.name.toLowerCase().includes(word) ||
          e.uses.some((u) => byId.get(u.studentId)?.name.includes(word) || u.shelfNames.some((n) => n.toLowerCase().includes(word))))
    );
    const groups = new Map<string, LibraryEntry[]>();
    for (const e of list) groups.set(e.subject, [...(groups.get(e.subject) ?? []), e]);
    return [...groups]
      .sort((a, b) => subjectRank(a[0]) - subjectRank(b[0]))
      .map(([s, l]) => [s, l.sort((a, b) => b.uses.length - a.uses.length || a.name.localeCompare(b.name, "ko"))] as const);
  }, [visible, kind, word, byId]);

  const people = useMemo(() => {
    const m = new Map<string, { e: LibraryEntry; u: LibraryUse }[]>();
    for (const e of visible) for (const u of e.uses) m.set(u.studentId, [...(m.get(u.studentId) ?? []), { e, u }]);
    return [...m]
      .map(([id, items]) => ({
        s: byId.get(id) as LibraryStudent,
        items: items.sort((a, b) => subjectRank(a.e.subject) - subjectRank(b.e.subject) || b.u.planCount - a.u.planCount),
      }))
      .filter((p) => !word || p.s.name.includes(word) || p.items.some((x) => x.e.name.toLowerCase().includes(word)))
      .sort((a, b) => a.s.name.localeCompare(b.s.name, "ko"));
  }, [visible, byId, word]);

  const open = openKey ? visible.find((e) => e.key === openKey) : undefined;
  const select = "rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm";

  return (
    <div className="space-y-6">
      <PageTitle
        eyebrow="Library"
        title="서재"
        description="모든 학생이 쓰는 교재와 인강입니다. 교재 칸에 넣은 것과 주간 계획표에 적은 것을 모았고, 표지는 시리즈 대표 한 권입니다. 책을 누르면 쓰는 학생이 나옵니다."
      />

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex gap-1">
            <button type="button" className={tab(mode === "book")} aria-pressed={mode === "book"} onClick={() => setMode("book")}>책으로 보기</button>
            <button type="button" className={tab(mode === "student")} aria-pressed={mode === "student"} onClick={() => setMode("student")}>학생으로 보기</button>
          </div>
          {mode === "book" && (
            <div className="flex gap-1">
              {KINDS.map((k) => (
                <button key={k.key} type="button" className={tab(kind === k.key)} aria-pressed={kind === k.key} onClick={() => setKind(k.key)}>
                  {k.label} {visible.filter((e) => e.kind === k.key).length}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="책, 강의, 학생 이름" aria-label="검색" className={`${select} w-52`} />
          <select value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="과목" className={select}>
            <option value="">모든 과목</option>
            {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={grade} onChange={(e) => setGrade(e.target.value)} aria-label="학년" className={select}>
            <option value="">모든 학년</option>
            {grades.map((g) => <option key={g}>{g}</option>)}
          </select>
          <select value={mentor} onChange={(e) => setMentor(e.target.value)} aria-label="멘토" className={select}>
            <option value="">모든 멘토</option>
            {mentors.map((m) => <option key={m}>{m}</option>)}
          </select>
          <label className="flex items-center gap-1.5 text-sm text-ink/60">
            <input type="checkbox" checked={ended} onChange={(e) => setEnded(e.target.checked)} /> 코칭 종료 학생 포함
          </label>
        </div>
      </div>

      {mode === "book" ? (
        shelves.length === 0 ? (
          <p className="py-12 text-center text-sm text-ink/50">조건에 맞는 책이 없습니다.</p>
        ) : (
          shelves.map(([s, list]) => (
            <section key={s} className="rounded-2xl border border-ink/[0.07] bg-white p-5">
              <h2 className="mb-4 text-lg font-bold text-ink">{s} <span className="text-sm font-semibold text-ink/40">{list.length}</span></h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-x-3 gap-y-6">
                {list.map((e) => (
                  <button key={e.key} type="button" onClick={() => setOpenKey(e.key)} className="group flex flex-col items-center text-center">
                    <span className="transition group-hover:-translate-y-1"><Cover e={e} /></span>
                    <span className="mt-2 text-[13px] font-semibold leading-snug break-keep text-ink">{e.name}</span>
                    <span className="text-[12px] font-semibold text-indigo">{e.uses.length}명</span>
                  </button>
                ))}
              </div>
            </section>
          ))
        )
      ) : people.length === 0 ? (
        <p className="py-12 text-center text-sm text-ink/50">조건에 맞는 학생이 없습니다.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {people.map(({ s, items }) => (
            <section key={s.id} className="rounded-2xl border border-ink/[0.07] bg-white p-5">
              <StudentHead s={s} />
              {KINDS.map((k) => {
                const mine = items.filter((x) => x.e.kind === k.key);
                return mine.length === 0 ? null : (
                  <div key={k.key} className="mt-3">
                    <h3 className="text-[12px] font-bold text-ink/45">{k.label}</h3>
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                      {mine.map(({ e, u }) => (
                        <li key={e.key}>
                          <button type="button" onClick={() => setOpenKey(e.key)} title={sourceText(u)} className="rounded-lg bg-ink/[0.04] px-2 py-1 text-[13px] text-ink/80 hover:bg-indigo/10">
                            <span className="text-ink/45">{e.subject}</span> {u.shelfNames.length ? u.shelfNames.join(", ") : e.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      )}

      {open && <Detail e={open} byId={byId} onClose={() => setOpenKey(null)} />}
    </div>
  );
}

function StudentHead({ s }: { s: LibraryStudent }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <Link href={`/mentor/students/${s.id}`} className="font-bold text-ink hover:text-indigo hover:underline">{s.name}</Link>
      <span className="text-[12px] text-ink/50">{[s.grade, s.mentor && `${s.mentor}T`, s.ended && "코칭 종료"].filter(Boolean).join(" · ")}</span>
    </div>
  );
}

function Detail({ e, byId, onClose }: { e: LibraryEntry; byId: Map<string, LibraryStudent>; onClose: () => void }) {
  useEffect(() => {
    const f = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [onClose]);
  // 코칭 중인 학생 먼저, 그다음 많이 적은 순서
  const uses = [...e.uses].sort(
    (a, b) => Number(byId.get(a.studentId)?.ended) - Number(byId.get(b.studentId)?.ended) || b.planCount - a.planCount
  );
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`${e.name} 쓰는 학생`} onClick={(ev) => ev.stopPropagation()} className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-xl">
        <div className="flex items-center gap-4 border-b border-ink/[0.07] p-5">
          <Cover e={e} small />
          <div className="min-w-0 flex-1">
            <div className="text-[12px] text-ink/50">{e.subject} · {KINDS.find((k) => k.key === e.kind)?.label}</div>
            <h2 className="text-lg font-bold text-ink">{e.name} <span className="text-indigo">{uses.length}명</span></h2>
          </div>
          <button type="button" autoFocus onClick={onClose} aria-label="닫기" className="rounded-lg px-2 py-1 text-xl leading-none text-ink/40 hover:bg-ink/[0.05]">×</button>
        </div>
        <ul className="divide-y divide-ink/[0.06] overflow-y-auto px-5">
          {uses.map((u) => {
            const s = byId.get(u.studentId);
            return !s ? null : (
              <li key={u.studentId} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StudentHead s={s} />
                  <span className="flex items-center gap-1.5 text-[12px] text-ink/50"><Status u={u} />{sourceText(u)}</span>
                </div>
                {u.shelfNames.length > 0 && <p className="mt-1 text-[13px] font-semibold text-ink/75">{u.shelfNames.join(", ")}</p>}
                {u.samples.map((t) => <p key={t} className="mt-0.5 text-[12px] text-ink/55 break-words">{t}</p>)}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
