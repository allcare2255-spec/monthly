import type { RoutineKind, WeeklyRoutine } from "@/lib/consulting/routines";

const DAYS = ["월", "화", "수", "목", "금", "토", "일"];

// 달력 화면의 분류 색과 같은 계열
const KIND: Record<RoutineKind, { chip: string; bar: string }> = {
  school: { chip: "bg-ink/[0.04] text-ink", bar: "bg-ink/25" },
  academy: { chip: "bg-emerald-50 text-emerald-800", bar: "bg-emerald-500" },
  study: { chip: "bg-indigo/[0.07] text-sky-800", bar: "bg-indigo" },
  talk: { chip: "bg-fuchsia/10 text-pink-700", bar: "bg-fuchsia" },
  consult: { chip: "bg-violet-50 text-violet-800", bar: "bg-violet-500" },
  move: { chip: "bg-sunset/10 text-orange-800", bar: "bg-sunset" },
};

const LEGEND: { kind: RoutineKind; label: string }[] = [
  { kind: "school", label: "학교" },
  { kind: "academy", label: "학원" },
  { kind: "study", label: "공부" },
  { kind: "talk", label: "소통" },
  { kind: "consult", label: "컨설팅" },
  { kind: "move", label: "이동" },
];

/** 학생 주간 일정표: 위쪽 매일 공통 띠 + 월~일 7칸 */
export function WeeklyRoutineCard({ routine }: { routine: WeeklyRoutine }) {
  // 오늘 요일 (KST) 강조, 0=월
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  const today = (kst.getUTCDay() + 6) % 7;

  return (
    <section className="rounded-2xl bg-white border border-ink/5 shadow-sm no-print">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/5 px-5 py-3.5">
        <div className="flex items-baseline gap-2">
          <h2 className="text-base font-bold text-ink">주간 일정</h2>
          <span className="text-xs text-ink/50">
            {routine.asOf} 기준{routine.period ? ` · ${routine.period}` : ""}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink/55">
          {LEGEND.map((l) => (
            <span key={l.kind} className="inline-flex items-center gap-1">
              <span className={`h-2 w-2 rounded-full ${KIND[l.kind].bar}`} />
              {l.label}
            </span>
          ))}
        </div>
      </div>

      <div className="p-5 space-y-4">
        {/* 매일 공통 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {routine.daily.map((d) => (
            <div key={d.label} className="rounded-xl bg-gradient-to-br from-indigo/[0.06] to-fuchsia/[0.04] border border-indigo/10 px-3.5 py-2.5">
              <div className="text-[11px] font-semibold text-indigo">{d.label}</div>
              <div className="text-sm font-bold text-ink mt-0.5">{d.value}</div>
              {d.sub && <div className="text-[11px] text-ink/55 mt-0.5 leading-snug">{d.sub}</div>}
            </div>
          ))}
        </div>

        {/* 월~일 */}
        <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
          {routine.days.map((items, i) => {
            const isToday = i === today;
            const weekend = i >= 5;
            return (
              <div
                key={i}
                className={`rounded-xl border p-2 min-h-[120px] ${
                  isToday ? "border-indigo/50 bg-indigo/[0.03]" : "border-ink/[0.07]"
                }`}
              >
                <div className="flex items-center justify-between px-1 pb-1.5">
                  <span
                    className={`text-xs font-bold ${
                      i === 6 ? "text-rose" : i === 5 ? "text-indigo" : "text-ink/70"
                    }`}
                  >
                    {DAYS[i]}
                  </span>
                  {isToday && (
                    <span className="rounded-full bg-indigo px-1.5 py-px text-[10px] font-bold text-white">오늘</span>
                  )}
                </div>
                <div className="space-y-1">
                  {items.length === 0 && (
                    <p className="px-1 pt-1 text-[11px] text-ink/40">{weekend ? "집" : "-"}</p>
                  )}
                  {items.map((it, j) => (
                    <div key={j} className={`relative rounded-md pl-2.5 pr-1.5 py-1.5 ${KIND[it.kind].chip}`}>
                      <span className={`absolute left-0 top-1 bottom-1 w-[3px] rounded-full ${KIND[it.kind].bar}`} />
                      {it.time && <div className="text-[10px] opacity-70 leading-tight">{it.time}</div>}
                      <div className="text-xs font-semibold leading-snug">{it.label}</div>
                      {it.note && <div className="text-[10px] opacity-70 leading-snug mt-0.5">{it.note}</div>}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
