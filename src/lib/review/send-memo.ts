import "server-only";
import { getServiceClient } from "@/lib/supabase";

/** 날짜별 메모 전부 { 'YYYY-MM-DD': 내용 }. 표가 아직 없으면 빈 값 */
export async function listSendMemos(): Promise<Record<string, string>> {
  const { data, error } = await getServiceClient().from("send_day_memos").select("day, body");
  if (error || !data) return {};
  const out: Record<string, string> = {};
  for (const r of data as { day: string; body: string }[]) if (r.body) out[r.day] = r.body;
  return out;
}

/** 메모 저장 (빈 내용이면 지움) */
export async function saveSendMemo(day: string, body: string) {
  const sb = getServiceClient();
  const { error } = body.trim()
    ? await sb.from("send_day_memos").upsert({ day, body, updated_at: new Date().toISOString() })
    : await sb.from("send_day_memos").delete().eq("day", day);
  if (error) throw new Error(error.message);
}
