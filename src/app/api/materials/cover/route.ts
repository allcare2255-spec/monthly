import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getServiceClient } from "@/lib/supabase";
import { PHOTO_FILE_RE } from "@/lib/consulting/materials";
import { coverPathOf, loadMaterials, normalizeMaterials, saveMaterials } from "@/lib/consulting/materials-store";

export const dynamic = "force-dynamic";

const BUCKET = "student-schedules";
const MAX_BYTES = 3 * 1024 * 1024;
const EXT: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

/** 관리자, 또는 그 학생 담당 멘토만 */
async function allowed(studentId: string) {
  const session = await getSession();
  if (!session) return false;
  if (session.role === "admin") return true;
  const { data } = await getServiceClient().from("coaching_students").select("mentor_id").eq("id", studentId).maybeSingle();
  return !!data && data.mentor_id === session.mentorId;
}

/** 표지 사진 보기 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const studentId = url.searchParams.get("s") || "";
  const file = url.searchParams.get("f") || "";
  if (!studentId || !PHOTO_FILE_RE.test(file)) return new NextResponse("bad request", { status: 400 });
  if (!(await allowed(studentId))) return new NextResponse("forbidden", { status: 403 });
  const { data, error } = await getServiceClient().storage.from(BUCKET).download(coverPathOf(studentId, file));
  if (error || !data) return new NextResponse("not found", { status: 404 });
  const ext = file.split(".").pop() as string;
  const type = Object.keys(EXT).find((k) => EXT[k] === ext) ?? "application/octet-stream";
  // 파일 이름이 올릴 때마다 새로 정해지므로 오래 캐시해도 된다
  return new NextResponse(data, { headers: { "Content-Type": type, "Cache-Control": "private, max-age=31536000, immutable" } });
}

/**
 * 표지 사진 올리기 / 빼기 (form: studentId, subject, book, file 또는 remove=1)
 * 사진을 빼도 파일은 지우지 않고 책과의 연결만 끊는다
 */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "잘못된 요청입니다" }, { status: 400 });
  const studentId = String(form.get("studentId") || "");
  const subject = String(form.get("subject") || "");
  const book = String(form.get("book") || "").trim().slice(0, 100);
  if (!studentId || !book) return NextResponse.json({ error: "학생·책 정보가 없습니다" }, { status: 400 });
  if (!(await allowed(studentId))) return NextResponse.json({ error: "권한이 없습니다" }, { status: 403 });

  const current = await loadMaterials(studentId);
  const row = current.books.find((r) => r.subject === subject);
  if (!row) return NextResponse.json({ error: "과목을 찾지 못했습니다" }, { status: 404 });
  const photos = { ...(row.photos ?? {}) };

  if (form.get("remove")) {
    delete photos[book];
  } else {
    const f = form.get("file");
    if (!(f instanceof Blob)) return NextResponse.json({ error: "사진이 없습니다" }, { status: 400 });
    const ext = EXT[f.type];
    if (!ext) return NextResponse.json({ error: "jpg, png, webp 사진만 넣을 수 있어요" }, { status: 400 });
    if (f.size > MAX_BYTES) return NextResponse.json({ error: "사진이 너무 큽니다 (3MB 이하)" }, { status: 400 });
    const file = `${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}.${ext}`;
    const { error } = await getServiceClient()
      .storage.from(BUCKET)
      .upload(coverPathOf(studentId, file), f, { contentType: f.type, cacheControl: "31536000" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    photos[book] = file;
  }

  try {
    const materials = normalizeMaterials({
      ...current,
      books: current.books.map((r) => (r === row ? { ...r, photos } : r)),
    });
    await saveMaterials(studentId, materials);
    return NextResponse.json({ ok: true, materials });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "저장 실패" }, { status: 500 });
  }
}
