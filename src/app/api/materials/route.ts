import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase";
import { loadMaterials, normalizeMaterials, saveMaterials } from "@/lib/consulting/materials-store";

export const dynamic = "force-dynamic";

/** 학생 인강·교재 저장: 관리자, 또는 그 학생 담당 멘토 */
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

  // 인강 칸과 교재 칸이 따로 저장하므로, 보낸 부분만 바꾸고 나머지는 저장된 값을 유지한다
  const sent = (body?.materials && typeof body.materials === "object" ? body.materials : {}) as Record<string, unknown>;
  let materials;
  try {
    const current = await loadMaterials(studentId);
    materials = normalizeMaterials({
      lectures: "lectures" in sent ? sent.lectures : current.lectures,
      books: "books" in sent ? sent.books : current.books,
      bookTrash: "bookTrash" in sent ? sent.bookTrash : current.bookTrash,
    });
    await saveMaterials(studentId, materials);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "저장 실패" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, materials });
}
