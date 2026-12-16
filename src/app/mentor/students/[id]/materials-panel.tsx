"use client";

import { useEffect, useRef, useState } from "react";
import { BOOK_STATUSES, MATERIAL_SUBJECTS, photoUrl, type BookRow, type BookStatus, type Lecture } from "@/lib/consulting/materials";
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

  // 인강 표의 기록 칸: 수정 화면으로 바꾸지 않고 그 자리에서 고쳐 바로 저장
  async function saveNote(rowIndex: number, note: string) {
    const prev = rows;
    if (((prev[rowIndex] as Lecture).note ?? "") === note) return;
    const next = (rows as Lecture[]).map((r, i) => (i === rowIndex ? { ...r, note } : r));
    setRows(next);
    setError(null);
    try {
      const res = await fetch("/api/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, materials: { lectures: next } }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
      setRows(j.materials.lectures);
    } catch (e) {
      setRows(prev);
      setError(e instanceof Error ? e.message : "저장하지 못했습니다");
    }
  }

  // 표지 사진 고르는 창: 어느 과목의 어느 책인지
  const [picking, setPicking] = useState<{ subject: string; book: string; has: boolean } | null>(null);
  function onPhotoSaved(books: BookRow[]) {
    setRows(books);
    setPicking(null);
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
          <Shelf
            rows={rows as BookRow[]}
            studentId={studentId}
            onStatus={setStatus}
            onPickCover={(subject, book, has) => setPicking({ subject, book, has })}
          />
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
                  <td className={`${td} text-ink/60 py-1`}>
                    <NoteCell value={(r as Lecture).note ?? ""} onSave={(v) => saveNote(i, v)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {error && <p className="pt-2 text-xs text-rose">{error}</p>}
      </div>
      {picking && (
        <CoverPicker studentId={studentId} target={picking} onClose={() => setPicking(null)} onSaved={onPhotoSaved} />
      )}
    </section>
  );
}

/** 표 안의 기록 한 칸: 누르면 그 자리에서 입력칸이 되고, Enter나 다른 곳을 누르면 저장, Esc는 취소 */
function NoteCell({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [text, setText] = useState<string | null>(null);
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
        title="눌러서 기록 고치기"
        className="block w-full min-h-[28px] rounded-md px-2 py-1 -mx-2 text-left hover:bg-indigo/5 cursor-text"
      >
        {value || <span className="text-ink/30">기록 추가</span>}
      </button>
    );
  }
  const done = (save: boolean) => {
    const v = (text ?? "").trim();
    setText(null);
    if (save) onSave(v);
  };
  return (
    <textarea
      ref={ref}
      rows={1}
      value={text}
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
      className="block w-full resize-none overflow-hidden rounded-md border border-indigo/50 bg-white px-2 py-1 -mx-2 text-[13px] leading-snug text-ink focus:outline-none"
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

/** 서재: 과목마다 한 줄 선반, 책을 한 권씩 꽂고 아래에 책 이름(굵게)과 출판사를 적는다 */
function Shelf({
  rows,
  studentId,
  onStatus,
  onPickCover,
}: {
  rows: BookRow[];
  studentId: string;
  onStatus: (rowIndex: number, name: string, st: BookStatus | "") => void;
  onPickCover: (subject: string, book: string, has: boolean) => void;
}) {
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
                      {/* 표지를 누르면 사진 넣기 (붙여넣기·파일) */}
                      <button
                        type="button"
                        onClick={() => onPickCover(r.subject, b.name, !!b.photo)}
                        className={`group/cv relative transition ${off ? "grayscale opacity-45" : ""}`}
                        aria-label={`${b.name} 표지 사진 넣기`}
                      >
                        <Cover b={b} subject={r.subject} studentId={studentId} />
                        <span className="absolute inset-0 flex items-end justify-center rounded-[3px] bg-ink/0 pb-1.5 opacity-0 transition group-hover/cv:bg-ink/25 group-hover/cv:opacity-100">
                          <span className="rounded-full bg-white/95 px-2 py-0.5 text-[10.5px] font-semibold text-ink shadow-sm">
                            사진 넣기
                          </span>
                        </span>
                      </button>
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
  onClose,
  onSaved,
}: {
  studentId: string;
  target: { subject: string; book: string; has: boolean };
  onClose: () => void;
  onSaved: (books: BookRow[]) => void;
}) {
  const [busy, setBusy] = useState(false);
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
