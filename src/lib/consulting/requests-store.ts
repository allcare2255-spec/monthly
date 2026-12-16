import "server-only";
import { getServiceClient } from "@/lib/supabase";
import { REQUEST_SOURCE_KEYS, type StudentRequest } from "./requests";

// 달력·주간 일정과 같은 비공개 버킷에, 학생마다 파일 하나로 저장한다.
const BUCKET = "student-schedules";
const pathOf = (studentId: string) => `requests/${studentId}.json`;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeRequest(v: unknown): StudentRequest | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const text = typeof o.text === "string" ? o.text.replace(/\s*\n\s*/g, " ").trim().slice(0, 300) : "";
  if (!text) return null;
  return {
    id: typeof o.id === "string" && o.id ? o.id.slice(0, 64) : crypto.randomUUID(),
    source: REQUEST_SOURCE_KEYS.includes(o.source as never) ? (o.source as StudentRequest["source"]) : "mentor",
    date: typeof o.date === "string" && DATE_RE.test(o.date) ? o.date : "",
    dateNote: typeof o.dateNote === "string" ? o.dateNote.trim().slice(0, 20) : "",
    text,
    detail: typeof o.detail === "string" ? o.detail.trim().slice(0, 3000) : "",
  };
}

export async function loadRequests(studentId: string): Promise<StudentRequest[]> {
  const { data, error } = await getServiceClient().storage.from(BUCKET).download(pathOf(studentId));
  if (error || !data) return [];
  try {
    const parsed = JSON.parse(await data.text());
    return Array.isArray(parsed) ? (parsed.map(normalizeRequest).filter(Boolean) as StudentRequest[]) : [];
  } catch {
    return [];
  }
}

export async function saveRequests(studentId: string, list: StudentRequest[]) {
  const body = new Blob([JSON.stringify(list)], { type: "application/json" });
  const { error } = await getServiceClient()
    .storage.from(BUCKET)
    .upload(pathOf(studentId), body, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}
