"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ReviewOverviewRow } from "@/lib/review/overview";
import { scheduledLabel } from "@/app/mentor/review/status-badge";

const DAY_MS = 24 * 3600e3;

/** 한국 시간 M/D HH:MM */
function when(iso: string | null) {
  if (!iso) return null;
  const k = new Date(new Date(iso).getTime() + 9 * 3600e3);
  const hh = String(k.getUTCHours()).padStart(2, "0");
  const mm = String(k.getUTCMinutes()).padStart(2, "0");
  const day = `${k.getUTCMonth() + 1}/${k.getUTCDate()}`;
  // 발송 예약은 날짜만 쓰므로 0시면 시각 없이
  return hh === "00" && mm === "00" ? day : `${day} ${hh}:${mm}`;
}

/** 얼마나 지났는지: 5시간, 1일 3시간 */
function ago(iso: string, now: number) {
  const h = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 3600e3));
  if (h < 24) return `${h}시간`;
  const d = Math.floor(h / 24);
  const rest = h % 24;
  return rest ? `${d}일 ${rest}시간` : `${d}일`;
}

type Todo = {
  key: string;
  studentName: string;
  mentorName: string | null;
  /** 이 할 일에 해당하는 테스트들 (새 테스트 만들기는 빈 목록) */
  items: ReviewOverviewRow[];
  /** 리마인드·기다림: 마지막으로 보낸 시각과 푼 시각 중 늦은 쪽 / 새 테스트: 마지막 응시 시각 */
  since: string | null;
  /** since 가 링크를 보낸 시각인지 테스트를 푼 시각인지 (리마인드·기다림만) */
  sinceKind?: "sent" | "solved";
};

/**
 * 학생마다 지금 해야 할 일을 하나로 정한다.
 * - 문제 풀이 중이 있으면: 그 학생에게 마지막으로 링크를 보낸 시각과 마지막으로 푼 시각 중
 *   늦은 쪽부터 24시간이 넘었으면 리마인드, 아니면 기다리는 중
 * - 풀이 중은 없고 링크 공유 전이 있으면: 링크 공유
 * - 전부 진행 완료면: 새 테스트 만들기
 */
function buildTodos(rows: ReviewOverviewRow[], now: number) {
  const groups = new Map<string, ReviewOverviewRow[]>();
  for (const r of rows) {
    if (!r.studentName) continue;
    const k = `${r.mentorName ?? ""}|${r.studentName}`;
    const list = groups.get(k) ?? [];
    list.push(r);
    groups.set(k, list);
  }
  const share: Todo[] = [];
  const remind: Todo[] = [];
  const waiting: Todo[] = [];
  const create: Todo[] = [];
  for (const [key, list] of groups) {
    const base = { key, studentName: list[0].studentName as string, mentorName: list[0].mentorName };
    const solving = list.filter((r) => r.status === "문제 풀이 중");
    // 발송 대기 중(카톡 예약)은 이미 보낼 준비가 끝난 것: 링크 공유 필요가 아니라 기다리는 쪽
    const pending = list.filter((r) => r.status === "발송 대기 중");
    const notShared = list.filter((r) => r.status === "링크 공유 전");
    if (solving.length > 0 || pending.length > 0) {
      // 학생 단위로 본다: 가장 최근에 링크를 보낸(또는 보낼 예약) 시각과 가장 최근에 테스트를 푼 시각 중
      // 늦은 쪽부터 24시간. 그 안이면 다른 안 푼 테스트가 오래됐어도 리마인드하지 않고 기다린다
      const latest = (vals: (string | null)[]) =>
        vals.filter((v): v is string => !!v).sort((a, b) => new Date(a).getTime() - new Date(b).getTime()).pop() ?? null;
      const lastSent = latest([...solving.map((r) => r.sharedAt), ...pending.map((r) => r.scheduledSendAt)]);
      const lastSolved = latest(list.map((r) => r.lastAt));
      const solvedLater = !!lastSolved && (!lastSent || new Date(lastSolved) > new Date(lastSent));
      const since = solvedLater ? lastSolved : lastSent;
      const todo = {
        ...base,
        items: [...pending, ...solving],
        since,
        sinceKind: (solvedLater ? "solved" : "sent") as Todo["sinceKind"],
      };
      if (since && now - new Date(since).getTime() >= DAY_MS) remind.push(todo);
      else waiting.push(todo);
    } else if (notShared.length > 0) {
      share.push({ ...base, items: notShared, since: null });
    } else {
      const last = list.map((r) => r.lastAt).filter((v): v is string => !!v).sort().pop() ?? null;
      create.push({ ...base, items: [], since: last });
    }
  }
  const byName = (a: Todo, b: Todo) => a.studentName.localeCompare(b.studentName, "ko");
  // 리마인드는 마지막으로 보내거나 푼 지 오래된 학생 먼저, 새 테스트는 마지막으로 푼 지 오래된 학생 먼저
  const oldFirst = (a: Todo, b: Todo) => (a.since ?? "").localeCompare(b.since ?? "") || byName(a, b);
  remind.sort(oldFirst);
  create.sort(oldFirst);
  share.sort(byName);
  waiting.sort(oldFirst);
  return { share, remind, waiting, create };
}

export function ReviewStatusView({ rows }: { rows: ReviewOverviewRow[] }) {
  const [mentor, setMentor] = useState("");
  const [now] = useState(() => Date.now());

  // 코칭 종료 학생은 할 일이 없으니 뺀다
  const active = useMemo(() => rows.filter((r) => !r.studentEnded), [rows]);
  const mentors = useMemo(
    () => Array.from(new Set(active.map((r) => r.mentorName).filter(Boolean) as string[])).sort(),
    [active]
  );
  const todos = useMemo(
    () => buildTodos(active.filter((r) => !mentor || r.mentorName === mentor), now),
    [active, mentor, now]
  );

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[11px] uppercase tracking-[0.25em] text-indigo font-semibold">Review</div>
        <h1 className="text-3xl font-extrabold text-gradient mt-1">복습 테스트 상태</h1>
        <p className="text-ink/55 mt-2 text-sm">
          학생별로 지금 해야 할 일을 모았습니다. 리마인드는 그 학생에게 마지막으로 링크를 보내거나 학생이 마지막으로 테스트를 푼 때(둘 중 늦은 쪽)부터 24시간이 지났는데 남은 테스트를 안 푼 경우입니다. 그 24시간 동안은 기다리는 중에 있습니다. 테스트 이름을 누르면 그 테스트로 갑니다. 코칭 종료 학생은 나오지 않습니다.
        </p>
      </div>

      <select
        value={mentor}
        onChange={(e) => setMentor(e.target.value)}
        className="rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm"
      >
        <option value="">모든 멘토</option>
        {mentors.map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>

      <div className="grid gap-4 lg:grid-cols-3">
        <TodoColumn
          title="링크 공유 필요"
          hint="풀고 있거나 발송 예약된 테스트 없이 링크 공유 전만 남은 학생"
          tone="border-indigo/30 bg-indigo/[0.04]"
          head="text-indigo"
          list={todos.share}
          note={(t) => `공유 전 ${t.items.length}개`}
        />
        <TodoColumn
          title="리마인드 필요"
          hint="마지막으로 보내거나 푼 지 24시간이 지났는데 남은 테스트를 안 푼 학생"
          tone="border-rose/30 bg-rose/[0.04]"
          head="text-rose"
          list={todos.remind}
          note={(t) =>
          !t.since
            ? ""
            : new Date(t.since).getTime() > now
              ? `${when(t.since)} 예약 발송 · 그때부터 24시간`
              : `${t.sinceKind === "solved" ? "마지막으로 풂" : "마지막으로 보냄"} ${when(t.since)} · ${ago(t.since, now)} 지남`
        }
        />
        <TodoColumn
          title="새 테스트 만들기"
          hint="낸 테스트를 모두 진행 완료한 학생"
          tone="border-emerald-600/30 bg-emerald-600/[0.04]"
          head="text-emerald-700"
          list={todos.create}
          note={(t) => (t.since ? `마지막 응시 ${when(t.since)} · ${ago(t.since, now)} 전` : "")}
        />
      </div>

      <TodoColumn
        title="기다리는 중"
        hint="마지막으로 보내거나 푼 지 24시간이 안 됐거나, 카톡 예약 발송을 기다리는 학생 (아직 재촉하지 않아도 됨)"
        tone="border-ink/10 bg-white"
        head="text-ink/60"
        list={todos.waiting}
        note={(t) => (t.since ? `${t.sinceKind === "solved" ? "마지막으로 풂" : "마지막으로 보냄"} ${when(t.since)} · ${ago(t.since, now)} 지남` : "")}
      />
    </div>
  );
}

function TodoColumn({
  title,
  hint,
  tone,
  head,
  list,
  note,
}: {
  title: string;
  hint: string;
  tone: string;
  head: string;
  list: Todo[];
  note: (t: Todo) => string;
}) {
  return (
    <section className={`rounded-2xl border px-4 py-3 ${tone}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={`font-extrabold ${head}`}>{title}</h2>
        <div className={`text-2xl font-extrabold tabular-nums ${head}`}>{list.length}명</div>
      </div>
      <p className="text-[11px] text-ink/45 mb-2">{hint}</p>
      {list.length === 0 ? (
        <p className="text-xs text-ink/35 py-2">해당 학생 없음</p>
      ) : (
        <ul className="space-y-1.5">
          {list.map((t) => (
            <li key={t.key} className="rounded-lg bg-white/90 border border-ink/5 px-3 py-2">
              <div className="text-sm font-bold text-ink">
                {t.studentName}
                {t.mentorName && <span className="text-[11px] font-normal text-ink/40"> · {t.mentorName} 멘토</span>}
              </div>
              {note(t) && <div className="text-[11px] text-ink/55">{note(t)}</div>}
              {t.items.length > 0 && (
                <ul className="mt-1 space-y-0.5">
                  {t.items.map((r) => (
                    <li key={r.id} className="text-[12px] truncate">
                      <Link href={`/mentor/review/${r.id}?from=status`} className="text-ink/75 hover:text-indigo hover:underline">
                        {r.unit}
                      </Link>
                      {r.status === "발송 대기 중" && r.scheduledSendAt && (
                        <span className="ml-1 text-[11px] text-sky-700">({scheduledLabel(r.scheduledSendAt)})</span>
                      )}
                      <span className="text-ink/35"> · {r.code}</span>
                      {r.shareLog.length > 0 && (
                        <div className="text-[11px] text-ink/45 whitespace-normal">
                          복사 {r.shareLog.length}회: {r.shareLog.map((l) => when(l.at) + (l.by && l.by !== "(이전 기록)" ? ` ${l.by}` : "")).join(", ")}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
