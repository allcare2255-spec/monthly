"use client";

import { Fragment, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { DemoLink, DemoStats, DemoVisitor } from "@/lib/demo/aggregate";

const RANGES: { label: string; value: string }[] = [
  { label: "7일", value: "7" },
  { label: "30일", value: "30" },
  { label: "90일", value: "90" },
  { label: "전체", value: "all" },
];

function ms(v: number) {
  if (!v) return "-";
  const s = Math.round(v / 1000);
  if (s < 60) return `${s}초`;
  const m = Math.floor(s / 60);
  return `${m}분 ${s % 60}초`;
}
function when(iso: string) {
  return new Date(iso).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
const CITY: Record<string, string> = {
  Seoul: "서울", Busan: "부산", Daegu: "대구", Incheon: "인천", Gwangju: "광주", Daejeon: "대전", Ulsan: "울산",
  Sejong: "세종", Suwon: "수원", "Seongnam-si": "성남", "Goyang-si": "고양", "Hwaseong-si": "화성", "Anyang-si": "안양",
  "Guri-si": "구리", Yangju: "양주", Munsan: "문산", Pyeongtaek: "평택", Cheonan: "천안", Asan: "아산", Boryeong: "보령",
  Jeonju: "전주", Iksan: "익산", Jeongeup: "정읍", Gwangyang: "광양", Gyeongju: "경주", Changwon: "창원", Kimhae: "김해",
  "Jeju City": "제주", "Geumcheon-gu": "서울 금천", "Seocho-gu": "서울 서초",
};
const DEVICE: Record<string, string> = { mobile: "휴대폰", tablet: "태블릿", desktop: "컴퓨터" };
function pct(a: number, b: number) {
  return b ? Math.round((a / b) * 100) : 0;
}

export function DemoView({
  stats,
  links,
  days,
}: {
  stats: DemoStats;
  links: DemoLink[];
  days: number | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    label: "",
    who_type: "parent",
    grade: "",
    channel: "카카오채널",
    contact: "",
    memo: "",
    code: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const linkUrl = (code: string) => `${origin}/demo?c=${code}`;

  const byCode = useMemo(() => {
    const m = new Map<string, DemoVisitor[]>();
    for (const v of stats.visitors) for (const c of v.codes) m.set(c, [...(m.get(c) ?? []), v]);
    return m;
  }, [stats.visitors]);

  const maxReach = stats.funnel[0]?.reached || 1;

  async function create() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/demo/links", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "발급에 실패했어요");
      await navigator.clipboard.writeText(linkUrl(json.link.code)).catch(() => {});
      setCopied(json.link.code);
      setForm({ label: "", who_type: "parent", grade: "", channel: "카카오채널", contact: "", memo: "", code: "" });
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "발급에 실패했어요");
    } finally {
      setSaving(false);
    }
  }

  async function copy(code: string) {
    await navigator.clipboard.writeText(linkUrl(code)).catch(() => {});
    setCopied(code);
    setTimeout(() => setCopied((c) => (c === code ? null : c)), 2000);
  }

  return (
    <div className="space-y-9">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.25em] text-indigo">Demo funnel</div>
          <h1 className="text-gradient mt-2 text-4xl font-extrabold">개인 링크 &amp; 집계</h1>
          <p className="mt-2 text-sm text-ink/55">
            체험 페이지를 몇 분이 어디까지 보셨는지 확인해요. 기기 1대를 1명으로 세요.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl bg-white p-1 shadow-sm">
          {RANGES.map((r) => {
            const active = (days === null ? "all" : String(days)) === r.value;
            return (
              <button
                key={r.value}
                onClick={() => router.push(`/admin/demo?days=${r.value}`)}
                className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition ${
                  active ? "bg-ink text-white" : "text-ink/55 hover:bg-ink/[0.04]"
                }`}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 요약 */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="방문자" value={stats.summary.visitors} unit="명" />
        <Stat label="방문" value={stats.summary.visits} unit="번 · 30분 안에 다시 열면 1번" />
        <Stat label="다시 온 분" value={stats.summary.repeatVisitors} unit="명" />
        <Stat
          label="끝까지 봄"
          value={stats.summary.completed}
          unit={`명 · ${pct(stats.summary.completed, stats.summary.visitors)}%`}
        />
        <Stat
          label="상담 버튼"
          value={stats.summary.consult}
          unit={`명 · ${pct(stats.summary.consult, stats.summary.visitors)}%`}
          highlight
        />
        <Stat label="방문당 평균 체류" value={ms(stats.summary.avgActiveMs)} unit={`중앙값 ${ms(stats.summary.medActiveMs)}`} />
      </div>

      {/* 퍼널 */}
      <section className="rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold">단계별 이탈</h2>
          <span className="text-[12px] text-ink/45">평균 {stats.summary.avgMaxStep}단계까지 봄 · 시간은 중앙값</span>
        </div>
        <div className="mt-4 space-y-1.5">
          {stats.funnel.map((f) => (
            <div key={f.index} className="flex items-center gap-3">
              <div className="w-28 shrink-0 text-right text-[12.5px] font-semibold text-ink/70">
                {f.index + 1}. {f.label}
              </div>
              <div className="relative h-7 flex-1 overflow-hidden rounded-lg bg-ink/[0.04]">
                <div
                  className="h-full rounded-lg bg-gradient-to-r from-sky-400 to-sky-600 transition-all"
                  style={{ width: `${pct(f.reached, maxReach)}%` }}
                />
                <div className="absolute inset-y-0 left-2.5 flex items-center gap-2 text-[12px] font-bold text-white mix-blend-difference">
                  {f.reached}명
                  <span className="font-medium opacity-80">{pct(f.reached, maxReach)}%</span>
                </div>
              </div>
              <div className="w-24 shrink-0 text-[12px] text-ink/45">{ms(f.medMs)}</div>
              <div className="w-20 shrink-0 text-[12px] font-semibold text-rose-500">
                {f.leftHere > 0 ? `−${f.leftHere} 이탈` : ""}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 개인 링크 */}
      <section className="rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">발급한 개인 링크</h2>
            <p className="mt-1 text-[12.5px] text-ink/50">한 링크를 여러 분께 보내면 인원수로 보여요. 특정 한 분만 따로 보고 싶을 때 새로 발급하세요.</p>
          </div>
          <button
            onClick={() => setOpen((v) => !v)}
            className="rounded-xl bg-ink px-4 py-2 text-[13px] font-bold text-white transition hover:bg-ink/85"
          >
            {open ? "닫기" : "+ 링크 발급"}
          </button>
        </div>

        {open && (
          <div className="mt-4 rounded-2xl border border-ink/[0.07] bg-ink/[0.02] p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="받는 분 *" value={form.label} onChange={(v) => setForm({ ...form, label: v })} placeholder="고2 김OO 학부모님" />
              <Select
                label="구분"
                value={form.who_type}
                onChange={(v) => setForm({ ...form, who_type: v })}
                options={[
                  ["parent", "학부모"],
                  ["student", "학생"],
                  ["etc", "기타"],
                ]}
              />
              <Field label="학년" value={form.grade} onChange={(v) => setForm({ ...form, grade: v })} placeholder="고2" />
              <Field label="상담 경로" value={form.channel} onChange={(v) => setForm({ ...form, channel: v })} placeholder="카카오채널" />
              <Field label="연락처 · 카톡 닉네임" value={form.contact} onChange={(v) => setForm({ ...form, contact: v })} placeholder="구분용 메모" />
              <Field label="직접 지정할 코드" value={form.code} onChange={(v) => setForm({ ...form, code: v })} placeholder="비우면 자동 생성" />
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label="상담 메모" value={form.memo} onChange={(v) => setForm({ ...form, memo: v })} placeholder="상담 내용, 고민 등" />
              </div>
            </div>
            {error && <div className="mt-3 text-[13px] font-semibold text-rose-500">{error}</div>}
            <button
              onClick={create}
              disabled={saving || !form.label.trim()}
              className="mt-4 rounded-xl bg-sky-600 px-5 py-2.5 text-[13px] font-bold text-white transition hover:bg-sky-700 disabled:opacity-40"
            >
              {saving ? "발급 중…" : "발급하고 링크 복사"}
            </button>
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-ink/[0.07] text-[11.5px] text-ink/45">
                <th className="py-2 text-left font-semibold">받는 분</th>
                <th className="py-2 text-left font-semibold">발급일</th>
                <th className="py-2 text-center font-semibold">방문</th>
                <th className="py-2 text-left font-semibold">어디까지 봤나</th>
                <th className="py-2 text-center font-semibold">체류</th>
                <th className="py-2 text-center font-semibold">상담</th>
                <th className="py-2 text-left font-semibold">마지막 방문</th>
                <th className="py-2 text-right font-semibold">링크</th>
              </tr>
            </thead>
            <tbody>
              {links.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-ink/40">
                    아직 발급한 링크가 없어요. 상담 오신 분께 드릴 링크를 발급해보세요.
                  </td>
                </tr>
              )}
              {links.map((l) => {
                const vs = byCode.get(l.code) ?? [];
                const shared = vs.length > 1;
                const visits = vs.reduce((a, v) => a + v.sessions.length, 0);
                const best = vs.reduce((a, v) => Math.max(a, v.maxStep), -1);
                const done = vs.filter((v) => v.completed).length;
                const total = vs.reduce((a, v) => a + v.activeMs, 0);
                const consulted = vs.filter((v) => v.consult).length;
                const last = vs[0];
                return (
                  <tr key={l.code} className="border-b border-ink/[0.05] hover:bg-ink/[0.015]">
                    <td className="py-2.5">
                      <div className="font-bold text-ink/85">{l.label}</div>
                      <div className="text-[11.5px] text-ink/45">
                        {[l.grade, l.channel, l.contact].filter(Boolean).join(" · ")}
                        {l.memo ? ` · ${l.memo}` : ""}
                      </div>
                    </td>
                    <td className="py-2.5 text-ink/55">{when(l.created_at)}</td>
                    <td className="py-2.5 text-center font-bold">{shared ? `${vs.length}명 · ${visits}번` : visits || <span className="text-ink/30">0</span>}</td>
                    <td className="py-2.5">
                      {best < 0 ? (
                        <span className="text-ink/35">{days === null ? "아직 안 열어봄" : "이 기간엔 방문 없음"}</span>
                      ) : shared ? (
                        <span className="font-semibold text-ink/75">끝까지 본 분 {done}명</span>
                      ) : (
                        <span className="font-semibold text-ink/75">
                          {best + 1}. {stats.steps[best]?.label}
                          {best >= stats.steps.length - 1 && (
                            <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700">
                              완주
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-center text-ink/60">{shared ? `1명당 ${ms(total / vs.length)}` : ms(total)}</td>
                    <td className="py-2.5 text-center">
                      {shared && consulted ? `${consulted}명` : consulted ? <span className="text-[15px]">✅</span> : <span className="text-ink/25">-</span>}
                    </td>
                    <td className="py-2.5 text-ink/55">{last ? when(last.lastAt) : "-"}</td>
                    <td className="py-2.5 text-right">
                      <button
                        onClick={() => copy(l.code)}
                        className="rounded-lg bg-ink/[0.05] px-2.5 py-1.5 text-[12px] font-semibold text-ink/70 transition hover:bg-ink/10"
                      >
                        {copied === l.code ? "복사됨!" : "복사"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 방문자 */}
      <section className="rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold">방문자</h2>
        <p className="mt-1 text-[12.5px] text-ink/50">
          상담 버튼을 누르면 카톡 채팅창이 열려요. 그 시각 바로 뒤에 온 카톡과 맞춰 보세요. 번호는 처음 들어온 순서예요. 지역은 인터넷 접속 위치라 실제와 다를 수 있어요. 행을 누르면 단계별 체류 시간을 봅니다
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-ink/[0.07] text-[11.5px] text-ink/45">
                <th className="py-2 text-left font-semibold">누구</th>
                <th className="py-2 text-left font-semibold">최근 들어온 시각</th>
                <th className="py-2 text-left font-semibold">상담 버튼 누른 시각</th>
                <th className="py-2 text-center font-semibold">방문</th>
                <th className="py-2 text-left font-semibold">어디까지</th>
                <th className="py-2 text-center font-semibold">체류</th>
                <th className="py-2 text-left font-semibold">지역 · 기기</th>
              </tr>
            </thead>
            <tbody>
              {stats.visitors.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-ink/40">
                    아직 방문 기록이 없어요.
                  </td>
                </tr>
              )}
              {stats.visitors.slice(0, 200).map((v) => {
                // 한 분만 쓴 링크면 받는 분 이름을 함께 보여준다
                const own = links.find((l) => v.codes.includes(l.code) && !l.label.startsWith("공용"));
                const opened = detail === v.visitorId;
                return (
                  <Fragment key={v.visitorId}>
                    <tr
                      onClick={() => setDetail(opened ? null : v.visitorId)}
                      className="cursor-pointer border-b border-ink/[0.05] hover:bg-ink/[0.015]"
                    >
                      <td className="py-2.5 whitespace-nowrap font-bold text-ink/85">
                        방문자 {v.no}
                        {own && byCode.get(own.code)?.length === 1 && (
                          <span className="ml-1.5 font-semibold text-ink/55">{own.label}</span>
                        )}
                      </td>
                      <td className="py-2.5 whitespace-nowrap text-ink/55">{when(v.sessions[0].firstAt)}</td>
                      <td className="py-2.5 whitespace-nowrap font-bold text-sky-700">
                        {v.consultAt ? when(v.consultAt) : <span className="font-normal text-ink/25">-</span>}
                      </td>
                      <td className="py-2.5 text-center text-ink/75">{v.sessions.length}번</td>
                      <td className="py-2.5 text-ink/75">
                        {v.maxStep + 1}. {stats.steps[v.maxStep]?.label}
                        {v.completed && <span className="ml-1.5 text-[11px] font-bold text-emerald-600">끝까지 봄</span>}
                      </td>
                      <td className="py-2.5 text-center text-ink/60">{ms(v.activeMs)}</td>
                      <td className="py-2.5 text-[12px] text-ink/50">
                        {[v.city && (CITY[v.city] ?? v.city), v.device && (DEVICE[v.device] ?? v.device), v.os]
                          .filter(Boolean)
                          .join(" · ")}
                      </td>
                    </tr>
                    {opened && (
                      <tr>
                        <td colSpan={7} className="py-3">
                          <VisitorDetail v={v} steps={stats.steps} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 기기 · 유입 */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Breakdown title="기기" rows={stats.devices} total={stats.summary.visitors} />
        <Breakdown title="유입 경로" rows={stats.sources} total={stats.summary.visitors} />
      </div>
    </div>
  );
}

function VisitorDetail({ v, steps }: { v: DemoVisitor; steps: DemoStats["steps"] }) {
  return (
    <div className="rounded-2xl border border-ink/[0.07] bg-ink/[0.02] p-4">
      <div className="text-[13px] font-bold">단계별 머문 시간</div>
      <div className="mt-2.5 grid gap-1 sm:grid-cols-2">
        {steps.map((st, i) => (
          <div
            key={st.key}
            className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-[12.5px] ${
              i > v.maxStep ? "text-ink/25" : "bg-white text-ink/75"
            }`}
          >
            <span>
              {i + 1}. {st.label}
            </span>
            <span className="font-semibold">
              {i > v.maxStep ? "안 봄" : ms(v.stepMs[i])}
              {v.scrollPct[i] > 0 && i <= v.maxStep && (
                <span className="ml-1.5 text-[11px] text-ink/40">↓{v.scrollPct[i]}%</span>
              )}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 text-[13px] font-bold">방문한 날</div>
      <div className="mt-1.5 space-y-1 text-[12.5px] text-ink/60">
        {v.sessions.map((s) => (
          <div key={s.sessionId}>
            {when(s.firstAt)} · {s.visitNo}번째 · {s.maxStep + 1}. {steps[s.maxStep]?.label}까지 · {ms(s.activeMs)}
            {s.consultAts.length > 0 && (
              <span className="font-semibold text-sky-700"> · 상담 버튼 {s.consultAts.map(when).join(", ")}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
  highlight,
}: {
  label: string;
  value: number | string;
  unit?: string;
  highlight?: boolean;
}) {
  return (
    <div className={`rounded-2xl p-4 shadow-sm ${highlight ? "bg-sky-600 text-white" : "bg-white"}`}>
      <div className={`text-[11.5px] font-semibold ${highlight ? "text-white/70" : "text-ink/45"}`}>{label}</div>
      <div className="mt-1 text-2xl font-extrabold">{value}</div>
      {unit && <div className={`text-[11px] ${highlight ? "text-white/65" : "text-ink/40"}`}>{unit}</div>}
    </div>
  );
}

function Breakdown({ title, rows, total }: { title: string; rows: { label: string; n: number }[]; total: number }) {
  return (
    <section className="rounded-3xl bg-white p-6 shadow-sm">
      <h2 className="text-[15px] font-bold">{title}</h2>
      <div className="mt-3 space-y-1.5">
        {rows.length === 0 && <div className="text-[13px] text-ink/35">기록 없음</div>}
        {rows.slice(0, 8).map((r) => (
          <div key={r.label} className="flex items-center gap-3 text-[12.5px]">
            <span className="w-40 shrink-0 truncate text-ink/65">{r.label}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink/[0.06]">
              <div className="h-full rounded-full bg-indigo/60" style={{ width: `${pct(r.n, total)}%` }} />
            </div>
            <span className="w-12 shrink-0 text-right font-semibold text-ink/55">{r.n}명</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="text-[11.5px] font-semibold text-ink/50">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full rounded-xl border border-ink/[0.1] bg-white px-3 py-2 text-[13px] outline-none focus:border-sky-400"
      />
    </label>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <label className="block">
      <span className="text-[11.5px] font-semibold text-ink/50">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border border-ink/[0.1] bg-white px-3 py-2 text-[13px] outline-none focus:border-sky-400"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
