import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase";
import { loadRequests, normalizeRequest, saveRequests } from "@/lib/consulting/requests-store";

export const dynamic = "force-dynamic";

/** 학생 요청 사항 추가·수정, 멘토 메모 삭제: 관리자, 또는 그 학생 담당 멘토 */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const studentId = String(body?.studentId || "");
  if (!studentId) return NextResponse.json({ error: "학생이 없습니다" }, { status: 400 });

  if (session.role !== "admin") {
    const { data } = await getServiceClient()
      .from("coaching_students")
      .select("mentor_id")
      .eq("id", studentId)
      .maybeSingle();
    if (!data || data.mentor_id !== session.mentorId) {
      return NextResponse.json({ error: "권한이 없습니다" }, { status: 403 });
    }
  }

  try {
    const list = await loadRequests(studentId);
    // 학부모·학생 요청은 지우지 않는다 (추가·수정만)
    if (body?.action === "upsert") {
      const item = normalizeRequest(body?.request);
      if (!item) return NextResponse.json({ error: "내용을 적어주세요" }, { status: 400 });
      const i = list.findIndex((r) => r.id === item.id);
      if (i >= 0) list[i] = item;
      else list.push(item);
      await saveRequests(studentId, list);
      return NextResponse.json({ ok: true, requests: list });
    }
    // 멘토 메모만 지울 수 있다. 학부모·학생 요청은 남긴다
    if (body?.action === "delete") {
      const id = String(body?.id || "");
      const target = list.find((r) => r.id === id);
      if (!target) return NextResponse.json({ error: "이미 없는 항목입니다" }, { status: 404 });
      if (target.source !== "mentor") {
        return NextResponse.json({ error: "멘토 메모만 지울 수 있습니다" }, { status: 400 });
      }
      const next = list.filter((r) => r.id !== id);
      await saveRequests(studentId, next);
      return NextResponse.json({ ok: true, requests: next });
    }
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "저장 실패" }, { status: 500 });
  }
  return NextResponse.json({ error: "알 수 없는 요청" }, { status: 400 });
}
