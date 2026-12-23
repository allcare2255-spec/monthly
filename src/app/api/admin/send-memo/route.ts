import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { saveSendMemo, type SendMemoEntry } from "@/lib/review/send-memo";

export const runtime = "nodejs";

/** 관리자만: 복습 테스트 제공 일정의 날짜별 메모 저장. body: { day: 'YYYY-MM-DD', entries: { student, subjects[], done? }[] } */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "관리자만 저장할 수 있습니다." }, { status: 403 });
  }
  const b = await req.json().catch(() => ({}));
  const day = String(b?.day ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return NextResponse.json({ error: "날짜가 올바르지 않습니다." }, { status: 400 });
  const entries: SendMemoEntry[] = (Array.isArray(b?.entries) ? b.entries : [])
    .slice(0, 100)
    .map((e: any) => ({
      student: String(e?.student ?? "").trim().slice(0, 50),
      subjects: (Array.isArray(e?.subjects) ? e.subjects : [])
        .map((x: unknown) => String(x).trim().slice(0, 100))
        .filter(Boolean)
        .slice(0, 30),
      ...(e?.done === true ? { done: true } : {}),
    }))
    .filter((e: SendMemoEntry) => e.student || e.subjects.length);
  try {
    await saveSendMemo(day, entries);
  } catch (e: any) {
    const msg = String(e?.message || "");
    if (/send_day_memos/.test(msg)) {
      return NextResponse.json(
        { error: "메모 표가 아직 DB에 없습니다. 20261218_send_day_memo.sql 을 SQL Editor 에서 실행해 주세요." },
        { status: 500 }
      );
    }
    return NextResponse.json({ error: msg || "저장 실패" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
