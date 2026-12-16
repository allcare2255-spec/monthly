import type { ReactNode } from "react";
import type { RoutineItem, RoutineKind, WeeklyRoutine } from "@/lib/consulting/routines";

const DAYS = ["월", "화", "수", "목", "금", "토", "일"];

// 시간 눈금 범위와 1시간 높이(px)
/** 기본 시작 시각. 이보다 이른 일정(7:30 등교 등)이 있으면 그 시각부터 그린다 */
const DEFAULT_START_H = 8;
const END_H = 24;
const HOUR_PX_WIDE = 42;
const HOUR_PX_COMPACT = 40;

// 달력 화면의 분류 색과 같은 계열
const KIND: Record<RoutineKind, { block: string; bar: string }> = {
  school: { block: "bg-slate-100 text-ink border-slate-200", bar: "bg-slate-400" },
  academy: { block: "bg-emerald-50 text-emerald-900 border-emerald-200", bar: "bg-emerald-500" },
  study: { block: "bg-sky-50 text-sky-900 border-sky-200", bar: "bg-indigo" },
  talk: { block: "bg-pink-50 text-pink-800 border-pink-200", bar: "bg-fuchsia" },
  consult: { block: "bg-violet-50 text-violet-900 border-violet-200", bar: "bg-violet-500" },
  move: { block: "bg-orange-50 text-orange-900 border-orange-200", bar: "bg-sunset" },
};

const LEGEND: { kind: RoutineKind; label: string }[] = [
  { kind: "school", label: "학교" },
  { kind: "academy", label: "학원" },
  { kind: "talk", label: "소통" },
  { kind: "consult", label: "컨설팅" },
  { kind: "move", label: "이동" },
];

const toMin = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + (m || 0);
};

type Placed = RoutineItem & { s: number; e: number; point: boolean; open: boolean; lane: number; lanes: number };

/** 시간 문자열로 나눈다: "08:00~17:30" 은 막대, "22:00" 은 시작 표시, "19:40~" 은 시작만 정해진 막대(1시간 길이로 그림), 그 외("점심", "")는 시간 미정 */
function split(items: RoutineItem[]) {
  const timed: Placed[] = [];
  const untimed: RoutineItem[] = [];
  for (const it of items) {
    const range = it.time.match(/^(\d{1,2}:\d{2})\s*~\s*(\d{1,2}:\d{2})$/);
    const point = it.time.match(/^(\d{1,2}:\d{2})$/);
    const open = it.time.match(/^(\d{1,2}:\d{2})\s*~$/);
    if (range) timed.push({ ...it, s: toMin(range[1]), e: toMin(range[2]), point: false, open: false, lane: 0, lanes: 1 });
    else if (point) {
      const s = toMin(point[1]);
      timed.push({ ...it, s, e: s + 30, point: true, open: false, lane: 0, lanes: 1 });
    } else if (open) {
      const s = toMin(open[1]);
      timed.push({ ...it, s, e: s + 60, point: false, open: true, lane: 0, lanes: 1 });
    } else untimed.push(it);
  }
  // 겹치는 일정은 나란히: 시작 순으로 빈 줄(lane)에 넣고, 서로 겹치는 묶음마다 줄 수를 맞춘다
  timed.sort((a, b) => a.s - b.s || b.e - a.e);
  let group: Placed[] = [];
  let groupEnd = -1;
  const flush = () => {
    const n = Math.max(1, ...group.map((g) => g.lane + 1));
    group.forEach((g) => (g.lanes = n));
    group = [];
  };
  for (const t of timed) {
    if (group.length && t.s >= groupEnd) flush();
    const laneEnds: number[] = [];
    group.forEach((g) => (laneEnds[g.lane] = Math.max(laneEnds[g.lane] ?? -1, g.e)));
    let lane = 0;
    while (laneEnds[lane] !== undefined && laneEnds[lane] > t.s) lane++;
    t.lane = lane;
    group.push(t);
    groupEnd = Math.max(groupEnd, t.e);
  }
  if (group.length) flush();
  return { timed, untimed };
}

const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

/** 학생 시간표: 왼쪽 시간 눈금 + 월~일 7칸, 일정은 시간 길이만큼 막대로 */
export function WeeklyRoutineCard({
  routine,
  alwaysOpen = false,
  compact = false,
  action,
}: {
  routine: WeeklyRoutine;
  alwaysOpen?: boolean;
  /** 좁은 칸(학생 화면 오른쪽)용: 최소 폭 없이, 시간 눈금을 짧게 */
  compact?: boolean;
  /** 제목 줄 오른쪽 버튼 (학생 화면의 '수정') */
  action?: ReactNode;
}) {
  const HOUR_PX = compact ? HOUR_PX_COMPACT : HOUR_PX_WIDE;
  const cols = compact ? "grid-cols-[30px_repeat(7,minmax(0,1fr))] gap-x-1" : "grid-cols-[44px_repeat(7,1fr)] gap-x-1.5";
  const days = routine.days.map(split);
  const earliest = Math.min(...days.flatMap((d) => d.timed.map((t) => t.s)), DEFAULT_START_H * 60);
  const START_H = Math.max(0, Math.floor(earliest / 60));
  const GRID_H = (END_H - START_H) * HOUR_PX;
  const hours = Array.from({ length: END_H - START_H + 1 }, (_, i) => START_H + i);
  const hasUntimed = days.some((d) => d.untimed.length > 0);

  const titleBlock = (
    <div>
      <div className="flex items-baseline gap-2">
        <h2 className="text-base font-bold text-ink">시간표</h2>
        <span className="text-xs text-ink/50">
          {routine.asOf} 기준{routine.period ? ` · ${routine.period}` : ""}
        </span>
      </div>
    </div>
  );
  const legend = (
    <span className="inline-flex flex-wrap items-center gap-3 text-[11px] text-ink/55">
      {LEGEND.map((l) => (
        <span key={l.kind} className="inline-flex items-center gap-1">
          <span className={`h-2 w-2 rounded-full ${KIND[l.kind].bar}`} />
          {l.label}
        </span>
      ))}
    </span>
  );
  const body = (
        <div className={compact ? "@container p-3" : "p-5 overflow-x-auto"}>
          <div className={compact ? "" : "min-w-[680px]"}>
            {/* 요일 머리 */}
            <div className={`grid ${cols} pb-2`}>
              <div />
              {DAYS.map((d, i) => (
                <div
                  key={d}
                  className={`text-center ${compact ? "text-xs @3xl:text-sm" : "text-sm"} font-bold ${
                    i === 6 ? "text-rose" : i === 5 ? "text-indigo" : "text-ink/70"
                  }`}
                >
                  {d}
                </div>
              ))}
            </div>

            {/* 시간표 */}
            <div className={`grid ${cols}`}>
              {/* 시간 눈금 */}
              <div className="relative" style={{ height: GRID_H }}>
                {hours.map((h) => (
                  <div
                    key={h}
                    className={`absolute right-1.5 -translate-y-1/2 ${compact ? "text-[11px] @3xl:text-xs" : "text-xs"} tabular-nums text-ink/50`}
                    style={{ top: (h - START_H) * HOUR_PX }}
                  >
                    {compact ? h : `${h}:00`}
                  </div>
                ))}
              </div>

              {days.map((d, i) => (
                <div key={i} className="relative rounded-lg bg-ink/[0.015]" style={{ height: GRID_H }}>
                  {/* 시간 줄 */}
                  {hours.map((h) => (
                    <div
                      key={h}
                      className={`absolute inset-x-0 border-t ${h % 2 === 0 ? "border-ink/[0.08]" : "border-ink/[0.04]"}`}
                      style={{ top: (h - START_H) * HOUR_PX }}
                    />
                  ))}

                  {d.timed.map((t, j) => {
                    const top = ((t.s - START_H * 60) / 60) * HOUR_PX;
                    const height = Math.max(((Math.min(t.e, END_H * 60) - t.s) / 60) * HOUR_PX, 16);
                    // 겹치는 일정은 칸을 나눠 나란히 놓는다
                    const leftPct = (t.lane / t.lanes) * 100;
                    const widthPct = 100 / t.lanes;
                    const tall = height >= 44;
                    const timeText = t.point ? hhmm(t.s) : t.open ? `${hhmm(t.s)}~` : `${hhmm(t.s)}~${hhmm(t.e)}`;
                    const big = compact ? "text-[11.5px] @3xl:text-[13px]" : "text-[13px]";
                    return (
                      <div
                        key={j}
                        title={`${timeText} ${t.label}`}
                        className={`absolute overflow-hidden rounded-md border px-1.5 ${KIND[t.kind].block} ${
                          t.point || t.open ? "border-dashed" : ""
                        } ${t.open ? "[mask-image:linear-gradient(to_bottom,black_65%,transparent)]" : ""} ${tall ? "py-1" : "flex items-center"}`}
                        style={{
                          top: top + 1,
                          height: height - 2,
                          left: `calc(${leftPct}% + 2px)`,
                          width: `calc(${widthPct}% - 4px)`,
                          zIndex: 1 + t.lane,
                        }}
                      >
                        {tall ? (
                          <>
                            <div className={`${big} font-bold tabular-nums leading-tight whitespace-nowrap`}>
                            {compact && !t.point && !t.open ? (
                              <>
                                {hhmm(t.s)}
                                <br />~{hhmm(t.e)}
                              </>
                            ) : (
                              timeText
                            )}
                          </div>
                            <div className={`${big} leading-snug mt-0.5 ${t.lanes > 1 ? "truncate" : "line-clamp-2"}`}>{t.label}</div>
                          </>
                        ) : (
                          <div className={`truncate ${compact ? "text-[11px] @3xl:text-xs" : "text-xs"} leading-none`}>
                            <span className="font-bold tabular-nums">{timeText.includes("~") && !t.open ? hhmm(t.s) : timeText}</span> {t.label}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {i === 5 && d.timed.length === 0 && d.untimed.length === 0 && (
                    <div className="absolute inset-x-0 top-3 text-center text-[11px] text-ink/40">집</div>
                  )}
                </div>
              ))}
            </div>

            {/* 시간이 정해지지 않은 일정 (점심 전화, 귀가 등) */}
            {hasUntimed && (
              <div className={`grid ${cols} mt-2 pt-2 border-t border-ink/[0.07]`}>
                <div className="text-right pr-1.5 text-[11px] leading-tight text-ink/50 pt-1">
                  시간
                  <br />
                  미정
                </div>
                {days.map((d, i) => (
                  <div key={i} className="space-y-1">
                    {d.untimed.map((u, j) => (
                      <div key={j} className={`rounded-md border px-1.5 py-1 ${compact ? "text-[11.5px] @3xl:text-[12.5px]" : "text-[12.5px]"} leading-snug ${KIND[u.kind].block}`}>
                        {u.time && <span className="font-bold">{u.time} </span>}
                        {u.label}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
  );

  // 학생 화면: 항상 펼친 채로
  if (alwaysOpen) {
    return (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {titleBlock}
          <div className="flex flex-wrap items-center gap-3">
            {legend}
            {action}
          </div>
        </div>
      <div className="rounded-2xl bg-white border border-ink/5 shadow-sm no-print">
        {body}
      </div>
    </section>
    );
  }

  return (
    // 컨설팅 화면: 기본은 접힘, 제목 줄을 누르면 펼쳐진다
    <details className="group rounded-2xl bg-white border border-ink/5 shadow-sm no-print">
      <summary className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden select-none group-open:border-b group-open:border-ink/5">
        {titleBlock}
        <div className="flex flex-wrap items-center gap-3">
          <span className="hidden group-open:inline-flex">{legend}</span>
          <span className="rounded-lg border border-ink/10 px-2.5 py-1 text-xs font-semibold text-indigo hover:bg-indigo/5">
            <span className="group-open:hidden">펼치기 ▼</span>
            <span className="hidden group-open:inline">접기 ▲</span>
          </span>
        </div>
      </summary>
      {body}
    </details>
  );
}
