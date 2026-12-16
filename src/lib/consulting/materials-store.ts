import "server-only";
import { getServiceClient } from "@/lib/supabase";
import { BOOK_KINDS, BOOK_STATUSES, PHOTO_FILE_RE, subjectOrder, toMaterialSubject, type BookRow, type Lecture, type StudyMaterials, type TrashedBook } from "./materials";
import { TEXTBOOK_COVERS } from "./textbooks";

// 달력·주간 일정과 같은 비공개 버킷에, 학생마다 파일 하나로 저장한다.
const BUCKET = "student-schedules";
const pathOf = (studentId: string) => `materials/${studentId}.json`;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

const STATUS_KEYS = BOOK_STATUSES.map((s) => s.key as string);
function normalizeStatus(v: unknown): BookRow["status"] {
  const out: Record<string, string> = {};
  if (v && typeof v === "object") {
    for (const [k, s] of Object.entries(v as Record<string, unknown>).slice(0, 40)) {
      const name = k.trim().slice(0, 100);
      if (name && typeof s === "string" && STATUS_KEYS.includes(s)) out[name] = s;
    }
  }
  return out as BookRow["status"];
}

const KIND_KEYS = BOOK_KINDS.map((s) => s.key as string);
function normalizeKind(v: unknown): BookRow["kind"] {
  const out: Record<string, string> = {};
  if (v && typeof v === "object") {
    for (const [k, s] of Object.entries(v as Record<string, unknown>).slice(0, 40)) {
      const name = k.trim().slice(0, 100);
      if (name && typeof s === "string" && KIND_KEYS.includes(s)) out[name] = s;
    }
  }
  return out as BookRow["kind"];
}

function normalizePhotos(v: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (v && typeof v === "object") {
    for (const [k, f] of Object.entries(v as Record<string, unknown>).slice(0, 40)) {
      const name = k.trim().slice(0, 100);
      if (name && typeof f === "string" && PHOTO_FILE_RE.test(f)) out[name] = f;
    }
  }
  return out;
}

export function normalizeMaterials(v: unknown): StudyMaterials {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const lectures = (Array.isArray(o.lectures) ? o.lectures : [])
    .map((x) => {
      const r = (x || {}) as Record<string, unknown>;
      const status = typeof r.status === "string" && STATUS_KEYS.includes(r.status) ? r.status : undefined;
      return { subject: toMaterialSubject(str(r.subject, 20)), course: str(r.course, 100), note: str(r.note, 200), ...(status ? { status } : {}) } as Lecture;
    })
    .filter((r) => r.subject || r.course)
    .slice(0, 30);
  const books = (Array.isArray(o.books) ? o.books : [])
    .map((x) => {
      const r = (x || {}) as Record<string, unknown>;
      const textbook = str(r.textbook, 60);
      return {
        subject: toMaterialSubject(str(r.subject, 20)),
        books: str(r.books, 200),
        textbook: TEXTBOOK_COVERS.includes(textbook) ? textbook : "",
        status: normalizeStatus(r.status),
        kind: normalizeKind(r.kind),
        photos: normalizePhotos(r.photos),
      } as BookRow;
    })
    .filter((r) => r.subject || r.books || r.textbook)
    .sort((a, b) => subjectOrder(a.subject) - subjectOrder(b.subject))
    .slice(0, 30);
  const bookTrash = (Array.isArray(o.bookTrash) ? o.bookTrash : [])
    .map((x) => {
      const r = (x || {}) as Record<string, unknown>;
      const textbook = str(r.textbook, 60);
      const status = typeof r.status === "string" && STATUS_KEYS.includes(r.status) ? r.status : undefined;
      const kind = typeof r.kind === "string" && KIND_KEYS.includes(r.kind) ? r.kind : undefined;
      const photo = typeof r.photo === "string" && PHOTO_FILE_RE.test(r.photo) ? r.photo : undefined;
      return {
        id: str(r.id, 60) || Math.random().toString(36).slice(2, 12),
        subject: toMaterialSubject(str(r.subject, 20)),
        name: str(r.name, 100),
        ...(TEXTBOOK_COVERS.includes(textbook) ? { textbook } : {}),
        ...(status ? { status } : {}),
        ...(kind ? { kind } : {}),
        ...(photo ? { photo } : {}),
        at: str(r.at, 40) || new Date().toISOString(),
      } as TrashedBook;
    })
    .filter((r) => r.name)
    .slice(0, 100);
  return { lectures, books, bookTrash };
}

export async function loadMaterials(studentId: string): Promise<StudyMaterials> {
  const { data, error } = await getServiceClient().storage.from(BUCKET).download(pathOf(studentId));
  if (error || !data) return normalizeMaterials(null);
  try {
    return normalizeMaterials(JSON.parse(await data.text()));
  } catch {
    return normalizeMaterials(null);
  }
}

/** 직접 올린 표지 사진: 같은 버킷 covers/{학생}/{파일} */
export const coverPathOf = (studentId: string, file: string) => `covers/${studentId}/${file}`;

export async function saveMaterials(studentId: string, m: StudyMaterials) {
  const body = new Blob([JSON.stringify(m)], { type: "application/json" });
  const { error } = await getServiceClient()
    .storage.from(BUCKET)
    .upload(pathOf(studentId), body, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}
