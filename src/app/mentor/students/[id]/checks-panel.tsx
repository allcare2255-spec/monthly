"use client";

import { useState } from "react";
import type { CheckItem } from "@/lib/consulting/checks";

type Draft = { id?: string; text: string; answer: string; done: boolean };

/** 학생 화면 오른쪽, 요청 사항 위: 확인이 필요한 것 (한 줄씩). 확인하면 체크하고 결과를 적는다 */
export function ChecksPanel({ studentId, initial }: { studentId: string; initial: CheckItem[] }) {
  const [list, setList] = useState<CheckItem[]>(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(check: Draft) {
    const res = await fetch("/api/checks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, action: "upsert", check }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "저장하지 못했습니다");
    setList(j.checks);
  }

  async function save() {
    if (!draft) return;
    if (!draft.text.trim()) {
      setError("확인할 내용을 적어주세요");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await send(draft);
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했습니다");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(c: CheckItem) {
    const prev = list;
    setList(list.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)));
    setError(null);
    try {
      await send({ ...c, done: !c.done });
    } catch (e) {
      setList(prev);
      setError(e instanceof Error ? e.message : "저장하지 못했습니다");
    }
  }

  // 아직 확인 안 한 것 먼저, 확인한 것은 아래로
  const sorted = [...list.filter((c) => !c.done), ...list.filter((c) => c.done)];
  const left = list.filter((c) => !c.done).length;
  const input =
    "h-8 w-full rounded-md border border-ink/15 bg-white px-2 text-xs text-ink placeholder:text-ink/35 focus:outline-none focus:border-indigo";

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-ink">
          확인 필요
          {left > 0 && (
            <span className="rounded-full bg-sunset/15 px-2 py-0.5 text-[11px] font-semibold leading-none text-[#C2410C]">{left}</span>
          )}
        </h2>
        {!draft && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setDraft({ text: "", answer: "", done: false });
            }}
            className="rounded-lg border border-ink/10 px-2.5 py-1 text-xs font-semibold text-indigo hover:bg-indigo/5"
          >
            + 추가
          </button>
        )}
      </div>
      <div className={`rounded-2xl bg-white border shadow-sm ${draft ? "border-indigo/30" : "border-ink/5"}`}>

      <div className="px-5 py-4">
        {draft && (
          <div className="mb-3 space-y-1.5 rounded-lg border border-ink/[0.06] p-2">
            <input
              autoFocus
              value={draft.text}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && save()}
              placeholder="확인할 것 (예: 방학 시작일)"
              className={input}
            />
            <input
              value={draft.answer}
              onChange={(e) => setDraft({ ...draft, answer: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && save()}
              placeholder="확인한 결과 (선택, 예: 12/31부터)"
              className={input}
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setDraft(null)}
                disabled={saving}
                className="rounded-lg border border-ink/10 px-2.5 py-1 text-xs font-semibold text-ink/60 hover:bg-ink/5"
              >
                취소
              </button>
              <button type="button" onClick={save} disabled={saving} className="btn-gradient rounded-lg px-3 py-1 text-xs font-semibold">
                {saving ? "저장 중…" : "저장"}
              </button>
            </div>
          </div>
        )}

        {list.length === 0 && !draft ? (
          <p className="text-sm text-ink/40">확인할 것이 없습니다.</p>
        ) : (
          <ul className="divide-y divide-ink/[0.04]">
            {sorted.map((c) => (
              <li key={c.id} className="group flex items-start gap-2.5 py-2">
                <button
                  type="button"
                  onClick={() => toggle(c)}
                  aria-label={c.done ? "확인 안 함으로 되돌리기" : "확인함"}
                  className={`mt-[1px] h-[18px] w-[18px] shrink-0 rounded-full border-2 grid place-items-center transition ${
                    c.done ? "border-transparent bg-ink/30 text-white" : "border-indigo hover:bg-indigo/10"
                  }`}
                >
                  {c.done && (
                    <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M2.5 6.2 5 8.5l4.5-5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className={`text-[13px] leading-snug ${c.done ? "text-ink/40 line-through" : "text-ink/85"}`}>{c.text}</div>
                  {c.answer && <div className="mt-0.5 text-[12px] text-indigo">→ {c.answer}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setDraft({ ...c });
                  }}
                  className="shrink-0 text-[11px] text-ink/40 opacity-0 hover:text-indigo group-hover:opacity-100"
                >
                  수정
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && <p className="pt-2 text-xs text-rose">{error}</p>}
      </div>
    </div>
    </section>
  );
}
