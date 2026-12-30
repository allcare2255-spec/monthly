"use client";

import { Rich } from "@/components/review/rich";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReviewStatusBadge } from "../status-badge";
import type { ReviewSet, ReviewAttempt, QuestionType } from "@/types";
import { plainBody, partAnswerText, circled } from "@/lib/review/cloze";
import { fmtDuration, isRetryAttempt } from "@/lib/review/format";

// 손글씨(필기체) 폰트, 응원 문구용 (layout.tsx 에서 Google Fonts 로 로드).
const handwritingFont = "'Nanum Pen Script', cursive";

const TYPE_LABEL: Record<QuestionType, string> = {
  multiple_choice: "객관식",
  ox: "OX",
  short_answer: "단답",
  essay: "서술형",
  cloze: "빈칸·선택·배열",
};

type VoiceClip = { index: number; url: string; at: string };

export function ReviewDetail({
  set,
  attempts,
  vocab = false,
  voices = [],
  back = { href: "/mentor/review", label: "복습 목록" },
  isAdmin = false,
}: {
  set: ReviewSet;
  attempts: ReviewAttempt[];
  vocab?: boolean;
  voices?: VoiceClip[];
  back?: { href: string; label: string };
  /** 관리자만 발송 예약을 넣고 고치고 지울 수 있다 (멘토는 보기만) */
  isAdmin?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [openAttempt, setOpenAttempt] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const sheetRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/quiz/${set.code}` : "";
  const copyLink = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    // 진행상황 '문제 풀이 중' 으로. 다시 복사하면 공유 시각이 새로 기록됨(리마인드 24시간 새로 셈)
    fetch(`/api/review/sets/${set.id}/shared`, { method: "POST" }).catch(() => {});
    setTimeout(() => setCopied(false), 1500);
  };

  // ── 발송 예약 (카톡 예약 메시지) ──
  const router = useRouter();
  const scheduledAt = set.scheduledSendAt ?? null;
  const scheduledFuture = !!scheduledAt && new Date(scheduledAt).getTime() > Date.now();
  /** ISO → 날짜 입력값 YYYY-MM-DD (한국 시간 기준) */
  const toDateInput = (iso: string | null) => {
    if (!iso) return "";
    return new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10);
  };
  const [schedInput, setSchedInput] = useState(toDateInput(scheduledAt));
  const [schedSaving, setSchedSaving] = useState(false);
  const saveSchedule = async (value: string | null) => {
    setSchedSaving(true);
    try {
      const res = await fetch(`/api/review/sets/${set.id}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // 날짜만 고르므로 그 날 0시(한국 시간)로 저장
        body: JSON.stringify({ at: value ? new Date(`${value}T00:00:00+09:00`).toISOString() : null }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(j.error || "저장에 실패했습니다.");
        return;
      }
      if (!value) setSchedInput("");
      router.refresh();
    } finally {
      setSchedSaving(false);
    }
  };

  const saveSheet = async (a: ReviewAttempt) => {
    const node = sheetRefs.current[a.id];
    if (!node) return;
    setSavingId(a.id);
    try {
      const { toPng } = await import("html-to-image");
      // 손글씨 웹폰트가 로드된 뒤 캡처 (첫 저장 시 폰트 누락 방지)
      if (document.fonts?.ready) await document.fonts.ready;
      const dataUrl = await toPng(node, { backgroundColor: "#ffffff", pixelRatio: 2 });
      const dateStr = new Date(a.completed_at).toISOString().slice(0, 10);
      const link = document.createElement("a");
      link.download = `복습결과지_${(a.student_name || "학생").trim()}_${set.code}_${dateStr}.png`;
      link.href = dataUrl;
      link.click();
    } catch (e) {
      console.error(e);
      alert("이미지 저장에 실패했습니다. 화면 스크린샷으로 저장해 주세요.");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-7">
      <div>
        <Link href={back.href} className="text-sm text-ink/55 hover:text-indigo">← {back.label}</Link>
        <h1 className="text-3xl font-extrabold text-gradient mt-2">{set.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-mono font-bold bg-indigo/10 text-indigo rounded-full px-2.5 py-1">{set.code}</span>
          {set.subject && <span className="bg-ink/5 text-ink/60 rounded-full px-2.5 py-1">{set.subject}</span>}
          <span className="text-ink/40 px-1">{new Date(set.createdAt).toLocaleString("ko-KR")}</span>
        </div>
      </div>

      {/* 링크 */}
      <div className="glass rounded-2xl p-5">
        <label className="text-[11px] font-semibold text-ink/55 uppercase tracking-[0.12em]">학생 공유 링크</label>
        <div className="mt-1.5 flex items-center gap-2">
          <input
            readOnly
            value={shareUrl}
            className="w-full rounded-xl border border-ink/10 px-3 py-2.5 text-sm bg-ink/[0.02] outline-none"
          />
          <button onClick={copyLink} className="btn-gradient rounded-xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap">
            {copied ? "복사됨" : "링크 복사"}
          </button>
        </div>
        <p className="text-xs text-ink/45 mt-2">같은 링크로 언제든 다시 풀 수 있고, 풀 때마다 아래 응시 기록에 쌓입니다.</p>

        {/* 발송 예약: 보이는 건 모두, 넣고 고치고 지우는 건 관리자만 */}
        {scheduledFuture && (
          <div className="mt-3 text-[11px]">
            <ReviewStatusBadge status="발송 대기 중" scheduledAt={scheduledAt} />
          </div>
        )}
        {isAdmin && (
          <div className="mt-3 pt-3 border-t border-ink/5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-ink/60">발송 예약</span>
              <input
                type="date"
                value={schedInput}
                onChange={(e) => setSchedInput(e.target.value)}
                className="rounded-lg border border-ink/10 px-2.5 py-1.5 text-sm outline-none focus:border-indigo"
              />
              <button
                type="button"
                disabled={!schedInput || schedSaving}
                onClick={() => saveSchedule(schedInput)}
                className="rounded-lg bg-sky-600 text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
              >
                {scheduledAt ? "예약 바꾸기" : "예약 저장"}
              </button>
              {scheduledAt && (
                <button
                  type="button"
                  disabled={schedSaving}
                  onClick={() => saveSchedule(null)}
                  className="rounded-lg border border-ink/10 px-3 py-1.5 text-xs text-ink/60 hover:text-rose disabled:opacity-40"
                >
                  예약 지우기
                </button>
              )}
            </div>
            <p className="text-[11px] text-ink/40 mt-1.5">
              카톡 예약 메시지로 보낼 때 그 날짜를 넣으세요. 그 전날까지 &apos;발송 대기 중&apos;(날짜 태그)으로 보이고, 그 날이 되면(0시) 자동으로 &apos;문제 풀이 중&apos;이 됩니다. 관리자만 바꿀 수 있습니다.
            </p>
          </div>
        )}
      </div>

      {/* 학생에게 보이는 맨 위 안내문 */}
      {set.notice && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
          <div className="text-xs font-bold text-amber-700 mb-1">학생 화면 맨 위 안내문</div>
          {set.notice}
        </div>
      )}

      {/* 세트 멘토 메모 */}
      {/* 영단어 퀴즈: 학생 '말하기' 목소리 (단어별) */}
      {vocab && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-ink">
            학생 목소리 <span className="text-ink/40">({voices.length})</span>
          </h2>
          {voices.length === 0 ? (
            <p className="text-sm text-ink/45 py-6 text-center rounded-2xl bg-white border border-ink/5">
              아직 녹음된 목소리가 없습니다. 학생이 🎤 말하기를 누르면 단어별로 쌓입니다.
            </p>
          ) : (
            <div className="rounded-2xl bg-white border border-ink/5 divide-y divide-ink/5">
              {set.questions.map((q, i) => {
                const clips = voices.filter((v) => v.index === i);
                if (clips.length === 0) return null;
                return (
                  <div key={i} className="px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="w-40 shrink-0">
                      <div className="font-bold text-ink">{q.answer}</div>
                      <div className="text-xs text-ink/50">{q.question}</div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {clips.map((c, k) => (
                        <div key={k} className="flex items-center gap-1.5">
                          <audio controls preload="none" src={c.url} className="h-9 w-56" />
                          <span className="text-[11px] text-ink/40">
                            {c.at ? new Date(c.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {set.mentorNote && !vocab && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
          <div className="text-xs font-bold text-amber-700 mb-1">🔒 멘토 메모 (전체)</div>
          {set.mentorNote}
        </div>
      )}

      {/* 응시 기록 */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-ink">응시 기록 <span className="text-ink/40">({attempts.length})</span></h2>
        {attempts.length === 0 ? (
          <p className="text-sm text-ink/45 py-6 text-center rounded-2xl bg-white border border-ink/5">아직 응시한 학생이 없습니다.</p>
        ) : (
          <div className="space-y-2">
            {attempts.map((a) => (
              <div key={a.id} className="rounded-2xl bg-white border border-ink/5 shadow-sm overflow-hidden">
                <button
                  onClick={() => setOpenAttempt(openAttempt === a.id ? null : a.id)}
                  className="w-full flex items-center justify-between p-4 text-left hover:bg-ink/[0.02]"
                >
                  <div>
                    <div className="font-bold text-ink">
                      {a.student_name || "(이름 없음)"}
                      {isRetryAttempt(a.title) && (
                        <span className="ml-1.5 align-middle text-[11px] font-semibold text-rose bg-rose/10 rounded-full px-2 py-0.5">오답 다시 풀기</span>
                      )}
                    </div>
                    <div className="text-xs text-ink/45 mt-0.5">
                      {new Date(a.completed_at).toLocaleString("ko-KR")}
                      {fmtDuration(a.duration_sec) && <span> · 풀이 {fmtDuration(a.duration_sec)}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xl font-extrabold text-gradient">{a.score_percent}점</span>
                    <span className="text-xs text-ink/50">{a.correct}/{a.total}</span>
                    <span className="text-ink/30 text-sm">{openAttempt === a.id ? "▲" : "▼"}</span>
                  </div>
                </button>
                {openAttempt === a.id && (
                  <div className="border-t border-ink/5 p-4 space-y-3 bg-ink/[0.01]">
                    <div className="flex justify-end">
                      <button
                        onClick={() => saveSheet(a)}
                        disabled={savingId === a.id}
                        className="btn-gradient rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60"
                      >
                        {savingId === a.id ? "저장 중…" : "📷 결과지 이미지 저장"}
                      </button>
                    </div>

                    {/* 캡처 대상 결과지 */}
                    <div
                      ref={(el) => { sheetRefs.current[a.id] = el; }}
                      className="rounded-2xl bg-white border border-ink/10 p-6 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-4 border-b border-ink/10 pb-3">
                        <div>
                          <div className="text-xs tracking-[0.18em] text-indigo font-bold">SKY MATE 오늘의 복습 결과</div>
                          <div className="text-lg font-extrabold text-ink mt-0.5">{set.title}</div>
                          <div className="text-xs text-ink/50 mt-1">
                            {a.student_name || "(이름 없음)"} · {set.subject || "복습"} · {new Date(a.completed_at).toLocaleString("ko-KR")}
                          </div>
                          <div className="text-xs text-ink/60 mt-1">
                            복습지 코드: <span className="font-mono font-bold text-indigo">{set.code}</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-3xl font-extrabold text-gradient leading-none">{a.score_percent}점</div>
                          <div className="text-xs text-ink/50 mt-1">{a.correct} / {a.total} 정답</div>
                        </div>
                      </div>

                      {a.result.map((it) => (
                        <div key={it.index} className={`rounded-xl border-l-4 bg-white p-3 text-sm ${it.isCorrect ? "border-emerald-400" : "border-rose"}`}>
                          <div className="flex items-center justify-between gap-2">
                            <div className="font-semibold text-ink">{it.index + 1}. {it.question}</div>
                            <span className={`shrink-0 text-xs font-bold ${it.isCorrect ? "text-emerald-600" : "text-rose"}`}>
                              {it.isCorrect ? "○ 정답" : it.score > 0 ? `△ ${Math.round(it.score * 100)}%` : "✕ 오답"}
                            </span>
                          </div>
                          {it.detail && <div className="text-ink/50 mt-1 text-xs leading-relaxed"><Rich text={it.detail} /></div>}
                          {it.parts && it.parts.length > 0 ? (
                            <div className="mt-1 space-y-0.5">
                              {it.parts.map((p, pi) => (
                                <div key={pi} className={p.ok ? "text-emerald-700" : "text-ink/70"}>
                                  {it.parts!.length > 1 ? `${circled(pi)} ` : ""}
                                  {p.ok ? "✓ " : "✗ "}
                                  {p.student || "(무응답)"}
                                  {!p.ok && <span className="text-emerald-700 font-semibold"> → {p.correct}</span>}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <>
                              <div className="text-ink/60 mt-1">학생 답: {it.studentAnswer || "(무응답)"}</div>
                              {!it.isCorrect && <div className="text-emerald-700">정답: {it.correctAnswer}</div>}
                            </>
                          )}
                          {!it.isCorrect && it.explanation && (
                            <div className="text-ink/55 mt-1 rounded-lg bg-ink/[0.03] p-2">📘 해설: {it.explanation}</div>
                          )}
                          {it.feedback && <div className="text-ink/50 mt-1">💬 {it.feedback}</div>}
                        </div>
                      ))}

                      <div className="text-center pt-4 mt-2 border-t border-ink/10">
                        <div
                          style={{ fontFamily: handwritingFont }}
                          className="text-5xl text-indigo leading-tight"
                        >
                          오늘도 정말 고생 많았어요!
                        </div>
                        <div className="text-xs text-ink/50 mt-2">
                          SKY MATE 복습 결과지 · 복습지 코드 <span className="font-mono font-bold text-indigo">{set.code}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 문제 내용 (정답·멘토메모 포함) */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-ink">문제 내용 <span className="text-ink/40">({set.questions.length})</span></h2>
        {set.questions.map((q, i) => (
          <div key={i} className="rounded-2xl bg-white border border-ink/5 p-4 shadow-sm space-y-2">
            <span className="rounded-full bg-indigo/10 px-3 py-1 text-xs font-semibold text-indigo">
              {i + 1}. {TYPE_LABEL[q.type]} · {q.difficulty}
            </span>
            <p className="text-sm font-medium">{q.question}</p>
            {q.type !== "cloze" && q.context && <p className="text-sm text-ink/50 whitespace-pre-wrap">{q.context}</p>}
            {q.type !== "cloze" && q.body && (
              <p className="text-sm text-ink/70 whitespace-pre-wrap rounded-lg border border-ink/10 p-2">{q.body}</p>
            )}
            {q.type === "cloze" && (
              <>
                {q.context && <p className="text-sm text-ink/50">{q.context}</p>}
                <p className="text-sm text-ink/80 leading-relaxed"><Rich text={plainBody(q, true)} /></p>
                <p className="text-sm text-emerald-700">
                  정답:{" "}
                  {(q.parts ?? [])
                    .map((p, pi) => `${(q.parts ?? []).length > 1 ? circled(pi) + " " : ""}${partAnswerText(p)}${
                      p.kind === "input" && p.answers.length > 1 ? ` (${p.answers.slice(1).join(", ")}도 정답)` : ""
                    }`)
                    .join("  ")}
                </p>
              </>
            )}
            {(q.options ?? []).length > 0 && (
              <ul className="text-sm text-ink/60 list-disc pl-5">
                {q.options.map((o, oi) => (
                  <li key={oi} className={o === q.answer ? "text-emerald-700 font-semibold" : ""}>{o}</li>
                ))}
              </ul>
            )}
            {q.type !== "cloze" && <p className="text-sm text-emerald-700">정답: {q.answer}</p>}
            {q.explanation && <p className="text-sm text-ink/55 rounded-lg bg-ink/[0.03] p-2">📘 {q.explanation}</p>}
            {q.mentorNote && (
              <p className="text-sm text-amber-900 rounded-lg bg-amber-50 ring-1 ring-amber-100 p-2">🔒 {q.mentorNote}</p>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
