"use client";

import { useEffect, useRef, useState } from "react";
import { BOOK_KINDS, BOOK_STATUSES, MATERIAL_SUBJECTS, bookKindOf, photoUrl, type BookKind, type BookRow, type BookStatus, type Lecture, type TrashedBook } from "@/lib/consulting/materials";
import { TEXTBOOK_COVERS, coverUrl, splitTextbook } from "@/lib/consulting/textbooks";

type Part = "lectures" | "books";
type Row = Lecture | BookRow;

const TITLE: Record<Part, string> = { lectures: "인강", books: "교과서·문제집" };

/**
 * 학생 화면 오른쪽: 교과서·문제집 칸 / 인강 칸.
 * 따로 수정 화면 없이 서재·표에서 바로 고치고, 고칠 때마다 바로 저장한다.
 */
export function MaterialsPanel({
  studentId,
  part,
  initial,
  initialTrash = [],
}: {
  studentId: string;
  part: Part;
  initial: Row[];
  /** 교과서·문제집 휴지통 (books 칸만) */
  initialTrash?: TrashedBook[];
}) {
  const [rows, setRows] = useState<Row[]>(initial);
  const [trash, setTrash] = useState<TrashedBook[]>(initialTrash);
  const [showTrash, setShowTrash] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 이 칸 부분만 보낸다 (다른 칸 내용은 서버에서 그대로 둔다). 먼저 화면에 반영하고, 실패하면 되돌린다
  // 책을 빼거나 되살릴 때는 휴지통도 같이 보낸다
  async function persist(next: Row[], nextTrash?: TrashedBook[]) {
    const prev = rows;
    const prevTrash = trash;
    setRows(next);
    if (nextTrash) setTrash(nextTrash);
    setError(null);
    try {
      const res = await fetch("/api/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, materials: { [part]: next, ...(nextTrash ? { bookTrash: nextTrash } : {}) } }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
      setRows(j.materials[part]);
      if (part === "books") setTrash(j.materials.bookTrash ?? []);
    } catch (e) {
      setRows(prev);
      setTrash(prevTrash);
      setError(e instanceof Error ? e.message : "저장하지 못했습니다");
    }
  }

  /** 휴지통의 책을 원래 과목 선반으로 되돌린다 (선반이 없으면 새로 만든다) */
  function restore(t: TrashedBook) {
    const books = rows as BookRow[];
    const idx = books.findIndex((r) => r.subject === t.subject);
    const row: BookRow = idx >= 0 ? books[idx] : { subject: t.subject, books: "", textbook: "" };
    const isText = t.name === "교과서";
    if (namesOf(row).includes(t.name) || (isText && row.textbook)) {
      window.alert(`${t.subject} 선반에 같은 이름의 책이 이미 있어요. 그 책 이름을 바꾼 뒤 복원해 주세요.`);
      return;
    }
    const nextRow: BookRow = {
      ...row,
      books: [...namesOf(row), t.name].join(", "),
      textbook: isText && t.textbook ? t.textbook : row.textbook,
      status: { ...(row.status ?? {}), ...(t.status ? { [t.name]: t.status } : {}) },
      kind: { ...(row.kind ?? {}), ...(t.kind ? { [t.name]: t.kind } : {}) },
      photos: { ...(row.photos ?? {}), ...(t.photo ? { [t.name]: t.photo } : {}) },
    };
    const next = idx >= 0 ? books.map((r, i) => (i === idx ? nextRow : r)) : [...books, nextRow];
    void persist(next, trash.filter((x) => x.id !== t.id));
  }
  function purge(t: TrashedBook) {
    if (!window.confirm(`휴지통에서 영구삭제할까요?\n\n${t.subject} · ${t.name}\n\n영구삭제하면 복원할 수 없어요.`)) return;
    void persist(rows, trash.filter((x) => x.id !== t.id));
  }

  // 표지 사진 고르는 창: 어느 과목의 어느 책인지
  const [picking, setPicking] = useState<{ subject: string; book: string; has: boolean } | null>(null);
  function onPhotoSaved(books: BookRow[]) {
    setRows(books);
    setPicking(null);
  }
  const pickingRow = picking ? (rows as BookRow[]).find((r) => r.subject === picking.subject) : undefined;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-ink">{TITLE[part]}</h2>
        {part === "books" && (
          <button
            type="button"
            onClick={() => setShowTrash((v) => !v)}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold border transition ${
              showTrash ? "bg-ink/80 text-white border-ink/80" : "bg-white text-ink/55 border-ink/10 hover:text-ink"
            }`}
          >
            🗑 휴지통 {trash.length > 0 && `(${trash.length})`}
          </button>
        )}
      </div>
      <div className="rounded-2xl bg-white border border-ink/5 shadow-sm">

      <div className="px-5 py-4">
        {part === "books" && showTrash ? (
          <TrashList items={trash} onRestore={restore} onPurge={purge} />
        ) : part === "lectures" ? (
          <LectureTable rows={rows as Lecture[]} onSave={(next) => void persist(next)} />
        ) : (
          <Shelf
            rows={rows as BookRow[]}
            studentId={studentId}
            onSave={(next, nextTrash) => void persist(next, nextTrash)}
            trash={trash}
            onPickCover={(subject, book, has) => setPicking({ subject, book, has })}
          />
        )}
        {error && <p className="pt-2 text-xs text-rose">{error}</p>}
      </div>
      {picking && (
        <CoverPicker
          studentId={studentId}
          target={picking}
          textbook={picking.book === "교과서" ? (pickingRow?.textbook ?? "") : null}
          onTextbook={(v) => {
            const next = (rows as BookRow[]).map((r) => (r.subject === picking.subject ? { ...r, textbook: v } : r));
            setPicking(null);
            void persist(next);
          }}
          onClose={() => setPicking(null)}
          onSaved={onPhotoSaved}
        />
      )}
    </div>
    </section>
  );
}

/**
 * 인강 표: 수정 화면 없이 바로 고친다.
 * - 과목: 눌러서 고르기 / 강의·기록: 눌러서 그 자리에서 입력 / 상태: 눌러서 고르기
 * - 왼쪽 손잡이(⋮⋮)를 끌어 순서 바꾸기, 오른쪽 ×로 줄 삭제, 아래 '+ 인강 추가'
 */
function LectureTable({ rows, onSave }: { rows: Lecture[]; onSave: (next: Lecture[]) => void }) {
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  // 새로 추가한 줄: 강의를 적기 전까지는 저장하지 않고 화면에만 둔다
  const [adding, setAdding] = useState<Lecture | null>(null);

  const update = (i: number, patch: Partial<Lecture>) => {
    const cur = rows[i];
    if (Object.entries(patch).every(([k, v]) => (cur as Record<string, unknown>)[k] === v)) return;
    onSave(rows.map((r, ri) => (ri === i ? { ...r, ...patch } : r)));
  };
  const move = (from: number, to: number) => {
    if (from === to) return;
    const next = rows.slice();
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    onSave(next);
  };
  const removeRow = (i: number) => {
    const r = rows[i];
    if (!window.confirm(`이 인강을 지울까요?\n\n${[r.subject, r.course].filter(Boolean).join(" · ")}`)) return;
    onSave(rows.filter((_, ri) => ri !== i));
  };

  const th = "py-1.5 pr-3 text-left text-[11px] font-semibold text-ink/45";
  const td = "py-1 pr-3 align-top text-[13px] leading-snug";

  return (
    <div>
      <table className="w-full">
        <thead>
          <tr className="border-b border-ink/[0.06]">
            <th className="w-[22px]" />
            <th className={`${th} w-[84px]`}>과목</th>
            <th className={`${th} w-[32%]`}>강의</th>
            <th className={th}>기록</th>
            <th className={`${th} w-[70px]`}>상태</th>
            <th className="w-[26px]" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={`${i}-${r.course}`}
              onDragOver={(e) => {
                if (dragFrom === null) return;
                e.preventDefault();
                setDragOver(i);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragFrom !== null) move(dragFrom, i);
                setDragFrom(null);
                setDragOver(null);
              }}
              className={`group border-b border-ink/[0.04] last:border-0 ${dragFrom === i ? "opacity-40" : ""} ${
                dragOver === i && dragFrom !== null && dragFrom !== i
                  ? dragFrom < i
                    ? "shadow-[inset_0_-2px_0_#0ea5e9]"
                    : "shadow-[inset_0_2px_0_#0ea5e9]"
                  : ""
              }`}
            >
              <td className="py-1 align-top">
                <span
                  draggable
                  onDragStart={(e) => {
                    setDragFrom(i);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(i));
                  }}
                  onDragEnd={() => {
                    setDragFrom(null);
                    setDragOver(null);
                  }}
                  title="끌어서 순서 바꾸기"
                  className="mt-[3px] grid h-6 w-5 cursor-grab place-items-center rounded text-[13px] leading-none text-ink/25 hover:bg-ink/5 hover:text-ink/60 active:cursor-grabbing"
                >
                  ⋮⋮
                </span>
              </td>
              <td className={`${td} w-[84px]`}>
                <select
                  value={r.subject}
                  onChange={(e) => update(i, { subject: e.target.value as Lecture["subject"] })}
                  title="눌러서 과목 바꾸기"
                  className={`-mx-1 w-full cursor-pointer appearance-none rounded-md bg-transparent px-1 py-1 text-[13px] font-semibold hover:bg-indigo/5 focus:outline-none focus:ring-1 focus:ring-indigo/50 ${
                    r.subject ? "text-ink" : "text-ink/30"
                  }`}
                >
                  <option value="">과목</option>
                  {MATERIAL_SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </td>
              <td className={`${td} text-ink/85`}>
                <EditCell value={r.course} placeholder="강의 적기" title="눌러서 강의 고치기" onSave={(v) => v && update(i, { course: v })} />
              </td>
              <td className={`${td} text-ink/60`}>
                <EditCell value={r.note ?? ""} placeholder="기록 추가" title="눌러서 기록 고치기" onSave={(v) => update(i, { note: v })} />
              </td>
              <td className="py-1 pr-3 align-top">
                <StatusTag value={r.status} onChange={(st) => update(i, { status: st || undefined })} />
              </td>
              <td className="py-1 align-top text-right">
                <button
                  type="button"
                  onClick={() => removeRow(i)}
                  aria-label="이 인강 삭제"
                  className="mt-[3px] h-6 w-6 rounded text-ink/30 opacity-0 transition hover:bg-rose/10 hover:text-rose group-hover:opacity-100 focus:opacity-100"
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
          {adding && (
            <tr className="border-t border-ink/[0.04]">
              <td />
              <td className={`${td} w-[84px]`}>
                <select
                  value={adding.subject}
                  onChange={(e) => setAdding({ ...adding, subject: e.target.value as Lecture["subject"] })}
                  className={`-mx-1 w-full rounded-md border border-ink/15 bg-white px-1 py-1 text-[13px] font-semibold focus:outline-none focus:border-indigo ${
                    adding.subject ? "text-ink" : "text-ink/35"
                  }`}
                >
                  <option value="">과목</option>
                  {MATERIAL_SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </td>
              <td className={td} colSpan={3}>
                <EditCell
                  value=""
                  startOpen
                  placeholder="강의명을 적고 Enter"
                  title=""
                  onSave={(v) => {
                    const a = adding;
                    setAdding(null);
                    if (v) onSave([...rows, { ...a, course: v }]);
                  }}
                  onCancel={() => setAdding(null)}
                />
              </td>
              <td />
            </tr>
          )}
        </tbody>
      </table>
      {rows.length === 0 && !adding && <p className="py-2 text-sm text-ink/40">듣는 인강이 없습니다.</p>}
      {!adding && (
        <button
          type="button"
          onClick={() => setAdding({ subject: "" as Lecture["subject"], course: "", note: "" })}
          className="mt-2 text-[12px] font-semibold text-indigo hover:underline"
        >
          + 인강 추가
        </button>
      )}
    </div>
  );
}

/** 표 안의 한 칸: 누르면 그 자리에서 입력칸이 되고, Enter나 다른 곳을 누르면 저장, Esc는 취소 */
function EditCell({
  value,
  onSave,
  onCancel,
  placeholder,
  title,
  startOpen,
}: {
  value: string;
  onSave: (v: string) => void;
  onCancel?: () => void;
  placeholder: string;
  title: string;
  startOpen?: boolean;
}) {
  const [text, setText] = useState<string | null>(startOpen ? value : null);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);
  useEffect(() => {
    if (text !== null && ref.current) {
      ref.current.focus();
      const n = ref.current.value.length;
      ref.current.setSelectionRange(n, n);
    }
    // 처음 열 때만 커서를 끝으로
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text === null]);

  if (text === null) {
    return (
      <button
        type="button"
        onClick={() => setText(value)}
        title={title}
        className="block w-full min-h-[28px] rounded-md px-2 py-1 -mx-2 text-left hover:bg-indigo/5 cursor-text"
      >
        {value || <span className="text-ink/30">{placeholder}</span>}
      </button>
    );
  }
  const done = (save: boolean) => {
    const v = (text ?? "").trim();
    // 새 줄(startOpen)에서 아무것도 안 적고 다른 곳(과목 고르기 등)을 누르면 그대로 둔다
    if (save && startOpen && !v) return;
    setText(null);
    if (save) onSave(v);
    else onCancel?.();
  };
  return (
    <textarea
      ref={ref}
      rows={1}
      value={text}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => done(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          done(true);
        } else if (e.key === "Escape") {
          e.preventDefault();
          done(false);
        }
      }}
      className="block w-full resize-none overflow-hidden rounded-md border border-indigo/50 bg-white px-2 py-1 -mx-2 text-[13px] leading-snug text-ink placeholder:text-ink/35 focus:outline-none"
    />
  );
}

// 사진 없는 책의 기본 표지: 튀지 않게 연회색 한 가지로 통일
const PLAIN = { bg: "bg-[#F4F5F7]", spine: "border-ink/15", text: "text-ink/60" };

type ShelfBook = { name: string; cover: string | null; photo?: string | null };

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
  // 직접 올린 사진이 있으면 그것을 표지로
  for (const b of out) b.photo = r.photos?.[b.name] ?? null;
  return out;
}

// 표지 크기 (선반 위치를 맞추려고 고정)
const COVER_W = "w-[84px]";
const COVER_H = "h-[112px]";

function Cover({ b, subject, studentId }: { b: ShelfBook; subject: string; studentId: string }) {
  const box = `${COVER_W} ${COVER_H} rounded-[3px] shadow-[0_4px_10px_rgba(11,16,32,0.12)]`;
  if (b.photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl(studentId, b.photo)}
        alt={`${subject} ${b.name} 표지`}
        loading="lazy"
        className={`${box} object-cover ring-1 ring-black/[0.04]`}
      />
    );
  }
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

/** 책 이름 목록 (쉼표로 이어 저장) */
const namesOf = (r: BookRow) =>
  r.books
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
/** 책 이름에는 쉼표를 못 쓴다 (쉼표로 이어 저장하므로) */
const cleanName = (v: string) => v.replace(/[,\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
/** 이름 기준으로 붙은 상태·사진을 다른 이름으로 옮기거나 뺀다 */
function moveKey<T>(m: Record<string, T> | undefined, from: string, to: string | null) {
  const out = { ...(m ?? {}) };
  if (from in out) {
    if (to) out[to] = out[from];
    delete out[from];
  }
  return out;
}

/**
 * 서재: 과목마다 선반 하나, 책을 한 권씩 꽂는다. 수정 화면 없이 여기서 바로 고친다.
 * - 선반 끝 빈 책(+)을 누르면 책 모양 그대로 제목을 적어 추가
 * - 책 이름을 누르면 이름 고치기, 표지에 마우스를 올리면 ×로 빼기
 * - 표지를 누르면 사진 넣기 (교과서는 표지 교과서 고르기도)
 * - 맨 끝 '+ 과목 추가'로 과목 선반을 새로 만든다
 */
function Shelf({
  rows,
  studentId,
  onSave,
  trash,
  onPickCover,
}: {
  rows: BookRow[];
  studentId: string;
  onSave: (next: BookRow[], nextTrash?: TrashedBook[]) => void;
  trash: TrashedBook[];
  onPickCover: (subject: string, book: string, has: boolean) => void;
}) {
  const [addingSubject, setAddingSubject] = useState(false);
  // 방금 만든 과목은 빈 책 칸을 바로 열어 둔다
  const [openAdd, setOpenAdd] = useState<string | null>(null);

  const patch = (i: number, fn: (r: BookRow) => BookRow) => onSave(rows.map((r, ri) => (ri === i ? fn(r) : r)));

  function addBook(i: number, raw: string) {
    const name = cleanName(raw);
    const r = rows[i];
    if (!name || namesOf(r).includes(name) || (name === "교과서" && r.textbook)) return;
    patch(i, (x) => ({ ...x, books: [...namesOf(x), name].join(", ") }));
  }
  function renameBook(i: number, from: string, raw: string) {
    const to = cleanName(raw);
    const r = rows[i];
    if (!to || to === from || namesOf(r).includes(to)) return;
    patch(i, (x) => ({
      ...x,
      books: namesOf(x)
        .map((n) => (n === from ? to : n))
        .join(", "),
      status: moveKey(x.status, from, to),
      kind: moveKey(x.kind, from, to),
      photos: moveKey(x.photos, from, to),
    }));
  }
  /** 뺀 책을 휴지통에 담을 모양으로 (상태·구분·사진을 함께 보관) */
  const toTrash = (r: BookRow, name: string): TrashedBook => ({
    id: Math.random().toString(36).slice(2, 12),
    subject: r.subject,
    name,
    ...(name === "교과서" && r.textbook ? { textbook: r.textbook } : {}),
    ...(r.status?.[name] ? { status: r.status[name] } : {}),
    ...(r.kind?.[name] ? { kind: r.kind[name] } : {}),
    ...(r.photos?.[name] ? { photo: r.photos[name] } : {}),
    at: new Date().toISOString(),
  });
  function removeBook(i: number, name: string) {
    const r = rows[i];
    if (!window.confirm(`이 책을 휴지통으로 옮길까요?\n\n${r.subject} · ${name}\n\n휴지통에서 언제든 복원할 수 있어요.`)) return;
    const nextRow: BookRow = {
      ...r,
      books: namesOf(r)
        .filter((n) => n !== name)
        .join(", "),
      textbook: name === "교과서" ? "" : r.textbook,
      status: moveKey(r.status, name, null),
      kind: moveKey(r.kind, name, null),
      photos: moveKey(r.photos, name, null),
    };
    onSave(
      rows.map((x, ri) => (ri === i ? nextRow : x)),
      [toTrash(r, name), ...trash],
    );
  }
  function removeSubject(i: number) {
    const r = rows[i];
    const list = booksOf(r);
    if (list.length && !window.confirm(`${r.subject} 선반을 통째로 뺄까요? (책 ${list.length}권)\n\n책은 휴지통으로 옮겨지고, 언제든 복원할 수 있어요.`)) return;
    onSave(
      rows.filter((_, ri) => ri !== i),
      list.length ? [...list.map((b) => toTrash(r, b.name)), ...trash] : undefined,
    );
  }
  const usedSubjects = new Set(rows.map((r) => r.subject));
  const freeSubjects = MATERIAL_SUBJECTS.filter((s) => !usedSubjects.has(s));

  return (
    // 과목 묶음을 옆으로 나란히, 사이는 책 한 권 폭만큼 (자리가 모자라면 다음 줄로)
    <div className="flex flex-wrap items-start gap-x-[100px] gap-y-6">
      {rows.map((r, i) => {
        const books = booksOf(r);
        return (
          <div key={`${r.subject}-${i}`} className="group/sub min-w-0">
            <div className="mb-2 flex items-center gap-1.5">
              <span className="text-[13px] font-bold text-ink">{r.subject || "과목"}</span>
              <button
                type="button"
                onClick={() => removeSubject(i)}
                title="이 과목 선반 빼기"
                className="rounded px-1 text-[11px] text-ink/30 opacity-0 transition hover:bg-rose/10 hover:text-rose group-hover/sub:opacity-100 focus:opacity-100"
              >
                ×
              </button>
            </div>
            <div className="relative">
              {/* 선반: 표지 바로 아래, 이 과목 책들 폭만큼 */}
              <div className="absolute left-0 right-0 top-[136px] h-[5px] rounded-full bg-gradient-to-b from-[#f4f5f8] to-[#e6e8ee] shadow-[0_3px_4px_-1px_rgba(11,16,32,0.08)]" />
              <div className="relative flex flex-wrap items-start gap-2 px-1">
                {books.map((b, bi) => {
                  const pub = b.cover ? splitTextbook(b.cover).publisher : null;
                  // 완료·중단한 책은 흐리게 (표지 흑백, 이름 회색)
                  const st = r.status?.[b.name];
                  const off = st === "done" || st === "stopped";
                  return (
                    <div key={`${b.name}-${bi}`} className="group/bk w-[100px] flex flex-col items-center text-center" title={b.cover ?? b.name}>
                      {/* 책 구분 (학교·학원·자습): 누르면 바꾸기 */}
                      <KindTag
                        value={bookKindOf(r, b.name)}
                        onChange={(k) => patch(i, (x) => ({ ...x, kind: { ...(x.kind ?? {}), [b.name]: k } }))}
                      />
                      <div className="relative">
                        {/* 표지를 누르면 사진 넣기 (붙여넣기·파일) */}
                        <button
                          type="button"
                          onClick={() => onPickCover(r.subject, b.name, !!b.photo)}
                          className={`group/cv relative block transition ${off ? "grayscale opacity-45" : ""}`}
                          aria-label={`${b.name} 표지 사진 넣기`}
                        >
                          <Cover b={b} subject={r.subject} studentId={studentId} />
                          <span className="absolute inset-0 flex items-end justify-center rounded-[3px] bg-ink/0 pb-1.5 opacity-0 transition group-hover/cv:bg-ink/25 group-hover/cv:opacity-100">
                            <span className="rounded-full bg-white/95 px-2 py-0.5 text-[10.5px] font-semibold text-ink shadow-sm">
                              {b.name === "교과서" ? "표지 바꾸기" : "사진 넣기"}
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBook(i, b.name)}
                          aria-label={`${b.name} 빼기`}
                          className="absolute -right-2 -top-2 grid h-5 w-5 place-items-center rounded-full bg-white text-[12px] leading-none text-ink/45 opacity-0 shadow ring-1 ring-ink/10 transition hover:bg-rose hover:text-white group-hover/bk:opacity-100 focus:opacity-100"
                        >
                          ×
                        </button>
                      </div>
                      <div className="mt-3 w-full px-0.5">
                        {b.name === "교과서" ? (
                          <div className={`text-[12px] font-bold leading-snug ${off ? "text-ink/35" : "text-ink"}`}>교과서</div>
                        ) : (
                          <BookName value={b.name} dim={off} onSave={(v) => renameBook(i, b.name, v)} />
                        )}
                        {pub && <div className="text-[11px] text-ink/50 truncate">{pub}</div>}
                        <StatusTag
                          value={r.status?.[b.name]}
                          onChange={(stv) =>
                            patch(i, (x) => {
                              const status = { ...(x.status ?? {}) };
                              if (stv) status[b.name] = stv;
                              else delete status[b.name];
                              return { ...x, status };
                            })
                          }
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="pt-6">
                <AddBookSlot
                  startOpen={openAdd === r.subject}
                  onAdd={(v) => addBook(i, v)}
                  onClose={() => setOpenAdd(null)}
                />
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* 과목 추가: 아직 선반이 없는 과목 중에서 고른다 */}
      {freeSubjects.length > 0 && (
        <div className="min-w-0">
          <div className="mb-2 h-[19.5px]" />
          {addingSubject ? (
            <select
              autoFocus
              defaultValue=""
              onBlur={() => setAddingSubject(false)}
              onChange={(e) => {
                const s = e.target.value;
                setAddingSubject(false);
                if (!s) return;
                setOpenAdd(s);
                onSave([...rows, { subject: s, books: "", textbook: "" }]);
              }}
              className="h-9 rounded-lg border border-indigo/50 bg-white px-2 text-[13px] font-semibold text-ink focus:outline-none"
            >
              <option value="">과목 고르기</option>
              {freeSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          ) : (
            <button
              type="button"
              onClick={() => setAddingSubject(true)}
              className="rounded-lg border border-dashed border-ink/20 px-3 py-2 text-[12px] font-semibold text-ink/50 hover:border-indigo hover:text-indigo"
            >
              + 과목 추가
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** 선반 끝의 빈 책: 누르면 책 모양 그대로 제목 입력칸이 된다. Enter·바깥 클릭이면 추가, Esc는 취소 */
function AddBookSlot({ startOpen, onAdd, onClose }: { startOpen: boolean; onAdd: (v: string) => void; onClose: () => void }) {
  const [text, setText] = useState<string | null>(startOpen ? "" : null);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (startOpen) setText("");
  }, [startOpen]);
  useEffect(() => {
    if (text !== null) ref.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text === null]);

  const box = `${COVER_W} ${COVER_H} rounded-[3px]`;
  const done = (save: boolean) => {
    const v = (text ?? "").trim();
    setText(null);
    onClose();
    if (save && v) onAdd(v);
  };
  return (
    <div className="w-[100px] flex flex-col items-center">
      {text === null ? (
        <button
          type="button"
          onClick={() => setText("")}
          title="책 추가"
          className={`${box} flex flex-col items-center justify-center gap-1 border-2 border-dashed border-ink/15 bg-white text-ink/35 transition hover:border-indigo hover:bg-indigo/5 hover:text-indigo`}
        >
          <span className="text-2xl leading-none">+</span>
          <span className="text-[11px] font-semibold">책 추가</span>
        </button>
      ) : (
        <div className={`${box} ${PLAIN.bg} border-l-[5px] ${PLAIN.spine} shadow-[0_4px_10px_rgba(11,16,32,0.12)] ring-2 ring-indigo/60`}>
          <textarea
            ref={ref}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => done(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                done(true);
              } else if (e.key === "Escape") {
                e.preventDefault();
                done(false);
              }
            }}
            placeholder="책 제목 적고 Enter"
            className="h-full w-full resize-none bg-transparent px-1.5 py-2 text-[12px] font-bold leading-tight text-ink placeholder:font-medium placeholder:text-ink/35 focus:outline-none"
          />
        </div>
      )}
    </div>
  );
}

/** 책 이름: 누르면 그 자리에서 고치기 */
function BookName({ value, dim, onSave }: { value: string; dim: boolean; onSave: (v: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (text !== null && ref.current) {
      ref.current.focus();
      ref.current.select();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text === null]);
  if (text === null) {
    return (
      <button
        type="button"
        onClick={() => setText(value)}
        title="눌러서 이름 고치기"
        className={`w-full rounded px-0.5 text-[12px] font-bold leading-snug break-keep line-clamp-2 hover:bg-indigo/5 cursor-text ${dim ? "text-ink/35" : "text-ink"}`}
      >
        {value}
      </button>
    );
  }
  const done = (save: boolean) => {
    const v = text.trim();
    setText(null);
    if (save && v) onSave(v);
  };
  return (
    <textarea
      ref={ref}
      rows={2}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => done(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          done(true);
        } else if (e.key === "Escape") {
          e.preventDefault();
          done(false);
        }
      }}
      className="block w-full resize-none rounded border border-indigo/50 bg-white px-1 py-0.5 text-center text-[12px] font-bold leading-snug text-ink focus:outline-none"
    />
  );
}

/** 교과서·문제집 휴지통: 뺀 책 목록, 복원·영구삭제 */
function TrashList({
  items,
  onRestore,
  onPurge,
}: {
  items: TrashedBook[];
  onRestore: (t: TrashedBook) => void;
  onPurge: (t: TrashedBook) => void;
}) {
  if (items.length === 0) return <p className="py-6 text-center text-sm text-ink/45">휴지통이 비어 있습니다.</p>;
  const when = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : `${d.getMonth() + 1}/${d.getDate()} 뺌`;
  };
  return (
    <div>
      <p className="pb-2 text-[11px] text-ink/45">뺀 책은 서재에 보이지 않아요. 복원하면 원래 과목 선반에 상태·구분·사진과 함께 돌아가요.</p>
      <ul className="divide-y divide-ink/[0.06]">
        {items.map((t) => (
          <li key={t.id} className="flex items-center gap-3 py-2.5">
            <span className="w-14 shrink-0 text-[13px] font-bold text-ink/70">{t.subject}</span>
            <span className="min-w-0 flex-1 truncate text-[14px] text-ink">
              {t.name}
              {t.textbook && <span className="ml-1.5 text-[12px] text-ink/45">{splitTextbook(t.textbook).publisher}</span>}
            </span>
            <span className="shrink-0 text-[12px] text-ink/40">{when(t.at)}</span>
            <button
              type="button"
              onClick={() => onRestore(t)}
              className="shrink-0 rounded-lg px-2.5 py-1 text-[12px] font-semibold text-indigo hover:bg-indigo/5"
            >
              복원
            </button>
            <button
              type="button"
              onClick={() => onPurge(t)}
              className="shrink-0 rounded-lg px-2.5 py-1 text-[12px] font-semibold text-rose/80 hover:bg-rose/5"
            >
              영구삭제
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 책 구분 태그 (표지 위): 누르면 학교·학원·자습 중에서 고른다 */
function KindTag({ value, onChange }: { value: BookKind; onChange: (k: BookKind) => void }) {
  const cur = BOOK_KINDS.find((s) => s.key === value) ?? BOOK_KINDS[2];
  return (
    <label className="relative mb-1.5 inline-flex h-[18px]">
      <span className={`rounded px-1.5 text-[11px] font-bold leading-[18px] ${cur.cls}`}>{cur.label}</span>
      <select
        value={cur.key}
        onChange={(e) => onChange(e.target.value as BookKind)}
        aria-label="책 구분"
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {BOOK_KINDS.map((s) => (
          <option key={s.key} value={s.key}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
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

/** 사진을 표지 크기에 맞게 줄여 webp로 (가로 최대 360px) */
async function shrink(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 360 / bmp.width);
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const out = await new Promise<Blob | null>((res) => c.toBlob(res, "image/webp", 0.85));
  return out ?? file;
}

/** 표지 사진 넣기 창: Ctrl+V 붙여넣기, 끌어다 놓기, 파일 고르기 */
function CoverPicker({
  studentId,
  target,
  textbook,
  onTextbook,
  onClose,
  onSaved,
}: {
  studentId: string;
  target: { subject: string; book: string; has: boolean };
  /** 교과서일 때만: 지금 표지로 쓰는 교과서 이름 (아니면 null) */
  textbook: string | null;
  onTextbook: (v: string) => void;
  onClose: () => void;
  onSaved: (books: BookRow[]) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [tb, setTb] = useState(textbook ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function send(extra: (fd: FormData) => void | Promise<void>) {
    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.set("studentId", studentId);
      fd.set("subject", target.subject);
      fd.set("book", target.book);
      await extra(fd);
      const res = await fetch("/api/materials/cover", { method: "POST", body: fd });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
      onSaved(j.materials.books);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "저장하지 못했습니다");
      setBusy(false);
    }
  }

  function upload(file: File | Blob | null | undefined) {
    if (!file || busy) return;
    if (!file.type.startsWith("image/")) {
      setErr("사진 파일만 넣을 수 있어요");
      return;
    }
    void send(async (fd) => fd.set("file", await shrink(file), "cover.webp"));
  }

  // 창이 열려 있는 동안 Ctrl+V 로 사진 붙여넣기, Esc 로 닫기
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      if (item) {
        e.preventDefault();
        upload(item.getAsFile());
      }
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("keydown", onKey);
    };
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-ink">표지 사진 넣기</h3>
            <p className="mt-0.5 text-xs text-ink/55">
              {target.subject} · {target.book}
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-xs text-ink/45 hover:text-ink">
            닫기
          </button>
        </div>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            upload(e.dataTransfer.files?.[0]);
          }}
          className={`mt-4 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
            over ? "border-indigo bg-indigo/5" : "border-ink/15 bg-ink/[0.02]"
          }`}
        >
          {busy ? (
            <p className="text-sm font-semibold text-indigo">올리는 중…</p>
          ) : (
            <>
              <p className="text-sm font-semibold text-ink">
                <kbd className="rounded border border-ink/15 bg-white px-1.5 py-0.5 text-xs">Ctrl</kbd> +{" "}
                <kbd className="rounded border border-ink/15 bg-white px-1.5 py-0.5 text-xs">V</kbd> 로 붙여넣기
              </p>
              <p className="text-xs text-ink/50">또는 사진을 여기로 끌어다 놓기</p>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="mt-1 rounded-lg bg-indigo px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet"
              >
                파일 선택
              </button>
            </>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => upload(e.target.files?.[0])}
          />
        </div>
        {err && <p className="mt-2 text-xs text-rose">{err}</p>}
        {textbook !== null && !busy && (
          // 교과서: 사진 대신 출판사 교과서 표지를 고를 수도 있다
          <div className="mt-4 border-t border-ink/[0.06] pt-3">
            <p className="text-xs font-semibold text-ink/70">또는 교과서 표지 고르기</p>
            <datalist id={`textbook-list-${studentId}`}>
              {TEXTBOOK_COVERS.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
            <div className="mt-1.5 flex gap-1.5">
              <input
                list={`textbook-list-${studentId}`}
                value={tb}
                onChange={(e) => setTb(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing && (tb === "" || TEXTBOOK_COVERS.includes(tb))) onTextbook(tb);
                }}
                placeholder="출판사나 과목을 쳐서 고르기 (예: 천재 공통국어2)"
                className="h-8 min-w-0 flex-1 rounded-md border border-ink/15 bg-white px-2 text-xs text-ink placeholder:text-ink/35 focus:outline-none focus:border-indigo"
              />
              <button
                type="button"
                disabled={tb === (textbook ?? "") || (tb !== "" && !TEXTBOOK_COVERS.includes(tb))}
                onClick={() => onTextbook(tb)}
                className="rounded-md bg-indigo px-2.5 text-xs font-semibold text-white disabled:opacity-40"
              >
                쓰기
              </button>
            </div>
          </div>
        )}
        {target.has && !busy && (
          <button
            type="button"
            onClick={() => void send((fd) => fd.set("remove", "1"))}
            className="mt-3 text-xs text-ink/50 hover:text-rose"
          >
            올린 사진 빼고 기본 표지로
          </button>
        )}
      </div>
    </div>
  );
}
