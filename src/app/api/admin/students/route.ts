import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase";
import { mondayOf } from "@/lib/dates";
import { generateToken } from "@/lib/consulting/store";

export async function POST(req: Request) {
  const session = await getSession();
  if (session?.role !== "admin") return NextResponse.json({ error: "권한 없음" }, { status: 403 });
  const body = await req.json();
  const { name, grade, phone, parent_phone, high_school, mentor_id, coaching_start_date } = body;
  if (!name?.trim()) return NextResponse.json({ error: "이름을 입력해주세요" }, { status: 400 });
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("coaching_students")
    .insert({
      name: name.trim(),
      grade: grade || null,
      phone: phone || null,
      parent_phone: parent_phone || null,
      high_school: high_school || null,
      mentor_id: mentor_id || null,
      // 코칭은 항상 월요일 시작 → 입력 요일과 무관하게 그 주 월요일로 보정
      coaching_start_date: coaching_start_date ? mondayOf(coaching_start_date) : null,
      // 학생 컨설팅 폼 공개 링크 토큰 자동 발급
      consulting_token: generateToken(),
    })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ student: data });
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (session?.role !== "admin") return NextResponse.json({ error: "권한 없음" }, { status: 403 });
  const { id, ...patch } = await req.json();
  // 코칭 시작일이 변경되는 경우에도 월요일로 보정
  if (patch.coaching_start_date) patch.coaching_start_date = mondayOf(patch.coaching_start_date);
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("coaching_students")
    .update(patch)
    .eq("id", id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ student: data });
}

export async function DELETE(req: Request) {
  const session = await getSession();
  if (session?.role !== "admin") return NextResponse.json({ error: "권한 없음" }, { status: 403 });
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "학생 id가 없습니다" }, { status: 400 });
  const supabase = getServiceClient();
  // 학생은 실제로 지우지 않고 휴지통으로 보낸다(deleted_at 기록).
  // 행이 남아 있으므로 레포트·사이클·컨설팅 기록이 모두 보존되고, 복구하면 그대로 돌아온다.
  // 컬럼이 아직 없으면(마이그레이션 전) 오류를 돌려주고 절대 실제 삭제로 넘어가지 않는다.
  const { error } = await supabase
    .from("coaching_students")
    .update({ deleted_at: new Date().toISOString(), deleted_by: "admin" })
    .eq("id", id);
  if (error) return NextResponse.json({ error: `휴지통 이동 실패: ${error.message}` }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// 휴지통에서 복구
export async function PUT(req: Request) {
  const session = await getSession();
  if (session?.role !== "admin") return NextResponse.json({ error: "권한 없음" }, { status: 403 });
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "학생 id가 없습니다" }, { status: 400 });
  const supabase = getServiceClient();
  const { error } = await supabase
    .from("coaching_students")
    .update({ deleted_at: null, deleted_by: null })
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
