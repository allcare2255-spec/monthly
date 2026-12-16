import "server-only";
import { getServiceClient } from "@/lib/supabase";
import type { CheckItem } from "./checks";

// 달력·고정 일정과 같은 비공개 버킷에, 학생마다 파일 하나로 저장한다.
const BUCKET = "student-schedules";
const pathOf = (studentId: string) => `checks/${studentId}.json`;

export function normalizeCheck(v: unknown): CheckItem | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const text = typeof o.text === "string" ? o.text.replace(/\s*\n\s*/g, " ").trim().slice(0, 200) : "";
  if (!text) return null;
  return {
    id: typeof o.id === "string" && o.id ? o.id.slice(0, 64) : crypto.randomUUID(),
    text,
    answer: typeof o.answer === "string" ? o.answer.replace(/\s*\n\s*/g, " ").trim().slice(0, 300) : "",
    done: o.done === true,
  };
}

export async function loadChecks(studentId: string): Promise<CheckItem[]> {
  const { data, error } = await getServiceClient().storage.from(BUCKET).download(pathOf(studentId));
  if (error || !data) return [];
  try {
    const parsed = JSON.parse(await data.text());
    return Array.isArray(parsed) ? (parsed.map(normalizeCheck).filter(Boolean) as CheckItem[]) : [];
  } catch {
    return [];
  }
}

export async function saveChecks(studentId: string, list: CheckItem[]) {
  const body = new Blob([JSON.stringify(list)], { type: "application/json" });
  const { error } = await getServiceClient()
    .storage.from(BUCKET)
    .upload(pathOf(studentId), body, { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}
