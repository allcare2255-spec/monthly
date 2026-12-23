import "server-only";
import { getServiceClient } from "@/lib/supabase";

/** 복습 테스트 제공 일정에 관리자가 직접 넣는 한 학생 몫: 학생 이름 + 과목 목록 (done: 관리자가 손으로 체크한 풀이 완료) */
export type SendMemoEntry = { student: string; subjects: string[]; done?: boolean };

/**
 * 저장된 내용 → 항목 목록. 지금은 JSON 배열로 저장하고,
 * 예전 글 메모('김수아 수학 PDF')는 줄마다 첫 단어를 학생, 나머지를 과목으로 읽는다.
 */
function parseBody(body: string): SendMemoEntry[] {
  try {
    const v = JSON.parse(body);
    if (Array.isArray(v)) {
      return v
        .map((e) => ({
          student: String(e?.student ?? "").trim(),
          subjects: Array.isArray(e?.subjects) ? e.subjects.map((s: unknown) => String(s).trim()).filter(Boolean) : [],
          ...(e?.done === true ? { done: true } : {}),
        }))
        .filter((e) => e.student || e.subjects.length);
    }
  } catch {
    /* 예전 글 메모 */
  }
  return body
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [student, ...rest] = l.split(/\s+/);
      return { student, subjects: rest.length ? [rest.join(" ")] : [] };
    });
}

/** 날짜별 항목 전부 { 'YYYY-MM-DD': [...] }. 표가 아직 없으면 빈 값 */
export async function listSendMemos(): Promise<Record<string, SendMemoEntry[]>> {
  const { data, error } = await getServiceClient().from("send_day_memos").select("day, body");
  if (error || !data) return {};
  const out: Record<string, SendMemoEntry[]> = {};
  for (const r of data as { day: string; body: string }[]) {
    const list = r.body ? parseBody(r.body) : [];
    if (list.length) out[r.day] = list;
  }
  return out;
}

/** 그 날 항목 전체를 저장 (비면 지움) */
export async function saveSendMemo(day: string, entries: SendMemoEntry[]) {
  const sb = getServiceClient();
  const { error } = entries.length
    ? await sb.from("send_day_memos").upsert({ day, body: JSON.stringify(entries), updated_at: new Date().toISOString() })
    : await sb.from("send_day_memos").delete().eq("day", day);
  if (error) throw new Error(error.message);
}
