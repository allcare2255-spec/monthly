import "server-only";
import { getServiceClient } from "@/lib/supabase";

/**
 * 영단어 퀴즈 '말하기' 목소리 (비공개 저장소).
 * 경로: {세트 id}/{단어 번호(0부터)}/{저장 시각}.{확장자}
 * 멘토·관리자만 서명된 주소(1시간)로 재생한다.
 */
export const VOICE_BUCKET = "vocab-voice";
const MAX_BYTES = 1_500_000;

const EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
};

export async function saveVoice(setId: string, index: number, type: string, body: ArrayBuffer) {
  const base = (type || "").split(";")[0].trim().toLowerCase();
  const ext = EXT[base];
  if (!ext) throw new Error("지원하지 않는 형식");
  if (body.byteLength < 500 || body.byteLength > MAX_BYTES) throw new Error("크기 오류");
  const path = `${setId}/${index}/${Date.now()}.${ext}`;
  const { error } = await getServiceClient()
    .storage.from(VOICE_BUCKET)
    .upload(path, body, { contentType: base, upsert: false });
  if (error) throw new Error(error.message);
}

export interface VoiceClip {
  index: number;
  url: string;
  at: string;
}

/** 세트의 목소리 목록 (단어 번호별, 오래된 순). 실패해도 빈 목록. */
export async function listVoices(setId: string, count: number): Promise<VoiceClip[]> {
  try {
    const store = getServiceClient().storage.from(VOICE_BUCKET);
    const paths: { index: number; path: string; at: string }[] = [];
    await Promise.all(
      Array.from({ length: count }, async (_, i) => {
        const { data } = await store.list(`${setId}/${i}`, { limit: 100, sortBy: { column: "name", order: "asc" } });
        for (const f of data || []) {
          const ms = Number(f.name.split(".")[0]);
          paths.push({ index: i, path: `${setId}/${i}/${f.name}`, at: Number.isFinite(ms) ? new Date(ms).toISOString() : "" });
        }
      })
    );
    if (paths.length === 0) return [];
    const { data: signed } = await store.createSignedUrls(paths.map((p) => p.path), 3600);
    const urlOf = new Map((signed || []).map((s) => [s.path, s.signedUrl]));
    return paths
      .map((p) => ({ index: p.index, url: urlOf.get(p.path) || "", at: p.at }))
      .filter((c) => c.url)
      .sort((a, b) => a.index - b.index || a.at.localeCompare(b.at));
  } catch (e) {
    console.error("[목소리] 목록 실패:", e);
    return [];
  }
}
