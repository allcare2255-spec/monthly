import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getReviewSetById, setReviewSetSchedule } from "@/lib/review/store";

export const runtime = "nodejs";

/**
 * 관리자만: 발송 예약 시각 넣기/고치기/지우기 (카톡 예약 메시지로 보낼 때).
 * body: { at: ISO 문자열 | null }. 멘토는 볼 수만 있고 바꿀 수 없다.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "관리자만 바꿀 수 있습니다." }, { status: 403 });
  }
  const { id } = await params;
  const set = await getReviewSetById(id);
  if (!set) return NextResponse.json({ error: "찾을 수 없습니다." }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const raw = body?.at;
  let at: string | null = null;
  if (raw) {
    const t = new Date(String(raw));
    if (Number.isNaN(t.getTime())) return NextResponse.json({ error: "날짜가 올바르지 않습니다." }, { status: 400 });
    at = t.toISOString();
  }
  try {
    await setReviewSetSchedule(id, at);
  } catch (e: any) {
    const msg = String(e?.message || "");
    if (/scheduled_send_at/.test(msg)) {
      return NextResponse.json(
        { error: "발송 예약 칸이 아직 DB에 없습니다. 20261218_review_scheduled_send.sql 을 SQL Editor 에서 실행해 주세요." },
        { status: 500 }
      );
    }
    return NextResponse.json({ error: msg || "저장 실패" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, at });
}
