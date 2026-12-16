"use client";

import { useState } from "react";
import { BOOK_STATUSES, MATERIAL_SUBJECTS, type BookRow, type BookStatus, type Lecture } from "@/lib/consulting/materials";
import { TEXTBOOK_COVERS, coverUrl, splitTextbook } from "@/lib/consulting/textbooks";

type Part = "lectures" | "books";
type Row = Lecture | BookRow;

const CONFIG: Record<Part, { title: string; empty: string; add: string; placeholder: string }> = {
  lectures: { title: "인강", empty: "듣는 인강이 없습니다.", add: "+ 인강 추가", placeholder: "강좌 (예: EBS 수학 강의 (함수 파트))" },
  books: { title: "교과서·문제집", empty: "적은 교재가 없습니다.", add: "+ 과목 추가", placeholder: "교재 (쉼표로 여럿, 예: 교과서, 쎈)" },
};

// 두 표가 같은 모양(과목 + 내용 한 칸)이라 하나로 그린다. 인강은 course, 교재는 books 칸
const textOf = (part: Part, r: Row) => (part === "lectures" ? (r as Lecture).course : (r as BookRow).books);
const withText = (part: Part, r: Row, v: string): Row =>
  part === "lectures" ? { ...(r as Lecture), course: v } : { ...(r as BookRow), books: v };
const blank = (part: Part): Row => (part === "lectures" ? { subject: "", course: "", note: "" } : { subject: "", books: "", textbook: "" });

/** 학생 화면 오른쪽, 고정 일정과 요청 사항 사이: 교과서·문제집 칸 / 인강 칸 (각각 따로 수정) */
export function MaterialsPanel({ studentId, part, initial }: { studentId: string; part: Part; initial: Row[] }) {
  const cfg = CONFIG[part];
  const [rows, setRows] = useState<Row[]>(initial);
  const [draft, setDraft] = useState<Row[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      // 이 칸 부분만 보낸다. 다른 칸 내용은 서버에서 그대로 둔다
      const res = await fetch("/api/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, materials: { [part]: draft } }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
      setRows(j.materials[part]);
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했습니다");
    } finally {
      setSaving(false);
    }
  }

  // 서재에서 책 상태를 바꾸면 바로 저장 (수정 버튼 없이)
  async function setStatus(rowIndex: number, name: string, st: BookStatus | "") {
    const prev = rows;
    const next = (rows as BookRow[]).map((r, i) => {
      if (i !== rowIndex) return r;
      const status = { ...(r.status ?? {}) };
      if (st) status[name] = st;
      else delete status[name];
      return { ...r, status };
    });
    setRows(next);
    setError(null);
    try {
      const res = await fetch("/api/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, materials: { books: next } }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
      setRows(j.materials.books);
    } catch (e) {
      setRows(prev);
      setError(e instanceof Error ? e.message : "저장하지 못했습니다");
    }
  }

  const btn = "rounded-lg border border-ink/10 px-2.5 py-1 text-xs font-semibold";
  const input =
    "h-8 w-full rounded-md border border-ink/15 bg-white px-2 text-xs text-ink placeholder:text-ink/35 focus:outline-none focus:border-indigo";
  const td = "py-2 pr-3 align-top text-[13px] text-ink/85 leading-snug";

  return (
    <section className={`rounded-2xl bg-white border shadow-sm ${draft ? "border-indigo/30" : "border-ink/5"}`}>
      <div className="flex items-center justify-between gap-2 px-5 py-3.5">
        <h2 className="text-base font-bold text-ink">{cfg.title}</h2>
        {draft ? (
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setDraft(null)} disabled={saving} className={`${btn} text-ink/60 hover:bg-ink/5`}>
              취소
            </button>
            <button type="button" onClick={save} disabled={saving} className="btn-gradient rounded-lg px-3 py-1 text-xs font-semibold">
              {saving ? "저장 중…" : "저장"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setDraft(rows.map((r) => ({ ...r })));
            }}
            className={`${btn} text-indigo hover:bg-indigo/5`}
          >
            수정
          </button>
        )}
      </div>

      <div className="px-5 pb-4">
        {draft ? (
          <div className="space-y-1.5">
            {part === "books" && (
              <datalist id={`textbook-list-${studentId}`}>
                {TEXTBOOK_COVERS.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            )}
            {draft.map((r, i) => (
              <div key={i} className="rounded-lg border border-ink/[0.06] p-1.5 space-y-1">
              <div className="grid grid-cols-[72px_minmax(0,1fr)_22px] gap-1 items-center">
                <select
                  value={r.subject}
                  onChange={(e) => setDraft(draft.map((x, xi) => (xi === i ? { ...x, subject: e.target.value } : x)))}
                  className={`${input} px-1 ${r.subject ? "" : "text-ink/35"}`}
                >
                  <option value="">과목</option>
                  {MATERIAL_SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  value={textOf(part, r)}
                  onChange={(e) => setDraft(draft.map((x, xi) => (xi === i ? withText(part, x, e.target.value) : x)))}
                  placeholder={cfg.placeholder}
                  className={input}
                />
                <button
                  type="button"
                  onClick={() => setDraft(draft.filter((_, xi) => xi !== i))}
                  className="h-6 w-6 rounded text-ink/40 hover:bg-rose/10 hover:text-rose"
                  aria-label="이 줄 삭제"
                >
                  ×
                </button>
              </div>
              {part === "lectures" && (
                <div className="grid grid-cols-[72px_minmax(0,1fr)_22px] gap-1 items-center">
                  <span className="text-[11px] text-ink/45 pl-1">기록</span>
                  <input
                    value={(r as Lecture).note ?? ""}
                    onChange={(e) => setDraft(draft.map((x, xi) => (xi === i ? { ...(x as Lecture), note: e.target.value } : x)))}
                    placeholder="기록 (선택, 예: 개념이 막힐 때만 듣기로 함)"
                    className={input}
                  />
                  <span />
                </div>
              )}
              {part === "books" && (
                <div className="grid grid-cols-[72px_minmax(0,1fr)_22px] gap-1 items-center">
                  <span className="text-[11px] text-ink/45 pl-1">표지 교과서</span>
                  <input
                    list={`textbook-list-${studentId}`}
                    value={(r as BookRow).textbook ?? ""}
                    onChange={(e) => setDraft(draft.map((x, xi) => (xi === i ? { ...(x as BookRow), textbook: e.target.value } : x)))}
                    placeholder="출판사나 과목을 쳐서 고르기 (예: 천재 공통국어2)"
                    className={input}
                  />
                  <span />
                </div>
              )}
              </div>
            ))}
            <button
              type="button"
              onClick={() => setDraft([...draft, blank(part)])}
              className="text-[11px] font-semibold text-indigo hover:underline"
            >
              {cfg.add}
            </button>
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-ink/40">{cfg.empty}</p>
        ) : part === "books" ? (
          <Shelf rows={rows as BookRow[]} onStatus={setStatus} />
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-ink/[0.06]">
                <th className="py-1.5 pr-3 text-left text-[11px] font-semibold text-ink/45 w-[72px]">과목</th>
                <th className="py-1.5 pr-3 text-left text-[11px] font-semibold text-ink/45">강좌</th>
                <th className="py-1.5 pr-3 text-left text-[11px] font-semibold text-ink/45">기록</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-ink/[0.04] last:border-0">
                  <td className={`${td} w-[72px] font-semibold whitespace-nowrap`}>{r.subject}</td>
                  <td className={td}>{textOf(part, r)}</td>
                  <td className={`${td} text-ink/60`}>{(r as Lecture).note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {error && <p className="pt-2 text-xs text-rose">{error}</p>}
      </div>
    </section>
  );
}

// 사진 없는 책의 기본 표지: 튀지 않게 연회색 한 가지로 통일
const PLAIN = { bg: "bg-[#F4F5F7]", spine: "border-ink/15", text: "text-ink/60" };

type ShelfBook = { name: string; cover: string | null };

/** 한 과목의 책들: 교과서(표지 있으면 표지) 먼저, 나머지는 적힌 순서대로 */
function booksOf(r: BookRow): ShelfBook[] {
  const cover = r.textbook && TEXTBOOK_COVERS.includes(r.textbook) ? r.textbook : null;
  const names = r.books
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const out: ShelfBook[] = [];
  if (cover || names.includes("교과서")) out.push({ name: "교과서", cover });
  for (const n of names) if (n !== "교과서") out.push({ name: n, cover: null });
  return out;
}

// 표지 크기 (선반 위치를 맞추려고 고정)
const COVER_W = "w-[84px]";
const COVER_H = "h-[112px]";

function Cover({ b, subject }: { b: ShelfBook; subject: string }) {
  const box = `${COVER_W} ${COVER_H} rounded-[3px] shadow-[0_4px_10px_rgba(11,16,32,0.12)]`;
  if (b.cover) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={coverUrl(b.cover)}
        alt={`${subject} 교과서 ${splitTextbook(b.cover).publisher}`}
        loading="lazy"
        className={`${box} object-cover ring-1 ring-black/[0.04]`}
      />
    );
  }
  return (
    <div className={`${box} ${PLAIN.bg} border-l-[5px] ${PLAIN.spine} flex items-start px-1.5 py-2 text-left`}>
      <span className={`text-[12px] font-bold leading-tight break-keep line-clamp-5 ${PLAIN.text}`}>{b.name}</span>
    </div>
  );
}

/** 서재: 과목마다 한 줄 선반, 책을 한 권씩 꽂고 아래에 책 이름(굵게)과 출판사를 적는다 */
function Shelf({ rows, onStatus }: { rows: BookRow[]; onStatus: (rowIndex: number, name: string, st: BookStatus | "") => void }) {
  return (
    // 과목 묶음을 옆으로 나란히, 사이는 책 한 권 폭만큼 (자리가 모자라면 다음 줄로)
    <div className="flex flex-wrap gap-x-[100px] gap-y-6">
      {rows.map((r, i) => {
        const books = booksOf(r);
        const list = books.length ? books : [{ name: r.subject || "교재", cover: null }];
        return (
          <div key={i} className="min-w-0">
            <div className="mb-2 text-[13px] font-bold text-ink">{r.subject}</div>
            <div className="relative">
              {/* 선반: 표지 바로 아래, 이 과목 책들 폭만큼 */}
              <div className="absolute left-0 right-0 top-[112px] h-[5px] rounded-full bg-gradient-to-b from-[#f4f5f8] to-[#e6e8ee] shadow-[0_3px_4px_-1px_rgba(11,16,32,0.08)]" />
              <div className="relative flex flex-wrap items-start gap-2 px-1">
                {list.map((b, bi) => {
                  const pub = b.cover ? splitTextbook(b.cover).publisher : null;
                  // 완료·중단한 책은 흐리게 (표지 흑백, 이름 회색)
                  const st = r.status?.[b.name];
                  const off = st === "done" || st === "stopped";
                  return (
                    <div key={bi} className="w-[100px] flex flex-col items-center text-center" title={b.cover ?? b.name}>
                      <div className={`transition ${off ? "grayscale opacity-45" : ""}`}>
                        <Cover b={b} subject={r.subject} />
                      </div>
                      <div className="mt-3 w-full px-0.5">
                        <div className={`text-[12px] font-bold leading-snug break-keep line-clamp-2 ${off ? "text-ink/35" : "text-ink"}`}>{b.name}</div>
                        {pub && <div className="text-[11px] text-ink/50 truncate">{pub}</div>}
                        <StatusTag value={r.status?.[b.name]} onChange={(st) => onStatus(i, b.name, st)} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** 진행 상태 태그: 누르면 예정·진행 중·완료·중단 중에서 고른다 (비어 있으면 회색 "상태") */
function StatusTag({ value, onChange }: { value?: BookStatus; onChange: (st: BookStatus | "") => void }) {
  const cur = BOOK_STATUSES.find((s) => s.key === value);
  return (
    <label className="relative mt-1 inline-flex">
      <span
        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
          cur ? cur.cls : "border border-dashed border-ink/15 text-ink/35"
        }`}
      >
        {cur ? cur.label : "상태"}
      </span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value as BookStatus | "")}
        aria-label="진행 상태"
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        <option value="">없음</option>
        {BOOK_STATUSES.map((s) => (
          <option key={s.key} value={s.key}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
}
