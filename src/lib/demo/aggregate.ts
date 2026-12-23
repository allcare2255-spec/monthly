import { DEMO_STEPS } from "@/app/demo/demo-steps";
import { getServiceClient } from "@/lib/supabase";

export type DemoLink = {
  code: string;
  label: string;
  who_type: string | null;
  grade: string | null;
  channel: string | null;
  contact: string | null;
  memo: string | null;
  created_at: string;
  created_by: string | null;
};

type EventRow = {
  id: number;
  created_at: string;
  visitor_id: string;
  session_id: string;
  code: string | null;
  visit_no: number | null;
  event: string;
  step_index: number | null;
  from_index: number | null;
  max_step: number | null;
  dwell_ms: number | null;
  step_ms: number | null;
  active_ms: number | null;
  nav: string | null;
  scroll_pct: number | null;
  back_count: number | null;
  chip_count: number | null;
  consult_from: string | null;
  referrer: string | null;
  entry_path: string | null;
  device: string | null;
  os: string | null;
  browser: string | null;
  inapp: string | null;
  viewport_w: number | null;
  lang: string | null;
  tz: string | null;
  ip_hash: string | null;
  geo_city: string | null;
  geo_country: string | null;
};

export type DemoSession = {
  sessionId: string;
  visitorId: string;
  code: string | null;
  visitNo: number;
  firstAt: string;
  lastAt: string;
  maxStep: number;
  completed: boolean;
  dwellMs: number;
  activeMs: number;
  consult: string | null;
  consultAts: string[]; // 상담 버튼을 누른 시각들 (카톡 대화와 맞춰 보는 단서)
  backCount: number;
  chipCount: number;
  device: string | null;
  os: string | null;
  browser: string | null;
  inapp: string | null;
  city: string | null;
  referrer: string | null;
  stepMs: number[];
  scrollPct: number[];
  events: number;
};

/** 기기 1대 = 1명. 링크 하나를 여러 분께 돌려쓰므로 이름 대신 번호로 구분한다. */
export type DemoVisitor = {
  visitorId: string;
  no: number; // 처음 들어온 순서 (기간을 바꿔도 그대로)
  codes: string[];
  sessions: DemoSession[]; // 기간 내 방문, 최근 것부터
  firstAt: string;
  lastAt: string;
  repeat: boolean;
  maxStep: number;
  completed: boolean;
  consult: boolean;
  consultAt: string | null; // 가장 최근에 누른 시각
  activeMs: number;
  stepMs: number[];
  scrollPct: number[];
  device: string | null;
  os: string | null;
  inapp: string | null;
  city: string | null;
  referrer: string | null;
};

export type DemoStats = {
  steps: { key: string; label: string }[];
  visitors: DemoVisitor[];
  summary: {
    visits: number;
    visitors: number;
    repeatVisitors: number;
    completed: number;
    consult: number;
    avgActiveMs: number;
    medActiveMs: number;
    avgMaxStep: number;
  };
  funnel: { index: number; label: string; reached: number; leftHere: number; medMs: number }[];
  devices: { label: string; n: number }[];
  sources: { label: string; n: number }[];
};

const LAST = DEMO_STEPS.length - 1;
/** 카톡에서 창을 닫았다 이 시간 안에 다시 열면 같은 방문으로 본다. */
const SAME_VISIT_MS = 30 * 60_000;

/** 이벤트 전량, PostgREST 페이지 제한을 피해 1000건씩 끊어 읽는다. */
async function fetchEvents(): Promise<EventRow[]> {
  const sb = getServiceClient();
  const out: EventRow[] = [];
  const size = 1000;
  for (let page = 0; page < 200; page++) {
    const { data, error } = await sb
      .from("demo_events")
      .select(
        "id,created_at,visitor_id,session_id,code,visit_no,event,step_index,from_index,max_step,dwell_ms,step_ms,active_ms,nav,scroll_pct,back_count,chip_count,consult_from,referrer,entry_path,device,os,browser,inapp,viewport_w,lang,tz,ip_hash,geo_city,geo_country",
      )
      .order("id", { ascending: true })
      .range(page * size, page * size + size - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as unknown as EventRow[];
    out.push(...rows);
    if (rows.length < size) break;
  }
  return out;
}

function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

function mergeInto(a: DemoSession, b: DemoSession) {
  if (b.lastAt > a.lastAt) a.lastAt = b.lastAt;
  a.code ??= b.code;
  a.referrer ??= b.referrer;
  a.consult ??= b.consult;
  a.consultAts.push(...b.consultAts);
  a.maxStep = Math.max(a.maxStep, b.maxStep);
  a.dwellMs += b.dwellMs;
  a.activeMs += b.activeMs;
  a.backCount += b.backCount;
  a.chipCount += b.chipCount;
  a.events += b.events;
  b.stepMs.forEach((v, i) => (a.stepMs[i] += v));
  b.scrollPct.forEach((v, i) => (a.scrollPct[i] = Math.max(a.scrollPct[i], v)));
}

export async function loadDemoStats(days: number | null): Promise<DemoStats> {
  // 방문자 번호와 몇 번째 방문인지는 전체 기록으로 정하고, 기간은 마지막에 거른다.
  const rows = await fetchEvents();

  const map = new Map<string, DemoSession>();
  const clock = new Map<string, { active: number; dwell: number }>(); // 직전 이벤트의 누적 시간
  for (const r of rows) {
    let s = map.get(r.session_id);
    if (!s) {
      s = {
        sessionId: r.session_id,
        visitorId: r.visitor_id,
        code: r.code,
        visitNo: r.visit_no ?? 1,
        firstAt: r.created_at,
        lastAt: r.created_at,
        maxStep: 0,
        completed: false,
        dwellMs: 0,
        activeMs: 0,
        consult: null,
        consultAts: [],
        backCount: 0,
        chipCount: 0,
        device: r.device,
        os: r.os,
        browser: r.browser,
        inapp: r.inapp,
        city: r.geo_city,
        referrer: r.referrer,
        stepMs: new Array(DEMO_STEPS.length).fill(0),
        scrollPct: new Array(DEMO_STEPS.length).fill(0),
        events: 0,
      };
      map.set(r.session_id, s);
    }
    s.events += 1;
    s.lastAt = r.created_at;
    if (r.code && !s.code) s.code = r.code;
    if (r.referrer && !s.referrer) s.referrer = r.referrer;
    if (r.device && !s.device) s.device = r.device;
    if (r.inapp && !s.inapp) s.inapp = r.inapp;
    if (r.geo_city && !s.city) s.city = r.geo_city;
    // 누적 시간의 증가분만 더한다. 새로고침(view)하면 누적이 0부터 다시 시작한다.
    const prev = (r.event !== "view" && clock.get(r.session_id)) || { active: 0, dwell: 0 };
    const activeNow = Math.max(prev.active, r.active_ms ?? 0);
    const dwellNow = Math.max(prev.dwell, r.dwell_ms ?? 0);
    const spent = activeNow - prev.active;
    clock.set(r.session_id, { active: activeNow, dwell: dwellNow });
    s.activeMs += spent;
    s.dwellMs += dwellNow - prev.dwell;
    s.maxStep = Math.max(s.maxStep, r.max_step ?? 0, r.step_index ?? 0);
    s.backCount = Math.max(s.backCount, r.back_count ?? 0);
    s.chipCount = Math.max(s.chipCount, r.chip_count ?? 0);
    if (r.event === "consult") {
      s.consult = r.consult_from || "footer";
      s.consultAts.push(r.created_at);
    }

    // step 이벤트의 시간과 스크롤은 직전 단계 것이다. 창만 열어둔 시간은 넣지 않는다.
    const at = r.event === "step" && r.from_index != null ? r.from_index : r.step_index;
    if (at != null && at >= 0 && at < DEMO_STEPS.length) {
      s.stepMs[at] += spent;
      s.scrollPct[at] = Math.max(s.scrollPct[at], r.scroll_pct ?? 0);
    }
  }

  // 기기별로 묶고, 금방 다시 연 것은 앞 방문에 합친다.
  const byVisitor = new Map<string, DemoSession[]>();
  for (const s of [...map.values()].sort((a, b) => Date.parse(a.firstAt) - Date.parse(b.firstAt))) {
    const list = byVisitor.get(s.visitorId) ?? [];
    byVisitor.set(s.visitorId, list);
    const last = list[list.length - 1];
    if (last && Date.parse(s.firstAt) - Date.parse(last.lastAt) < SAME_VISIT_MS) mergeInto(last, s);
    else {
      s.visitNo = list.length + 1;
      list.push(s);
    }
  }

  const since = days ? Date.now() - days * 86400_000 : 0;
  const visitors: DemoVisitor[] = [];
  let no = 0;
  for (const [visitorId, all] of byVisitor) {
    no += 1;
    const ss = all.filter((s) => Date.parse(s.lastAt) >= since).reverse();
    if (!ss.length) continue;
    for (const s of ss) s.completed = s.maxStep >= LAST;
    const maxStep = Math.max(...ss.map((s) => s.maxStep));
    visitors.push({
      visitorId,
      no,
      codes: [...new Set(ss.map((s) => s.code).filter((c): c is string => !!c))],
      sessions: ss,
      firstAt: ss[ss.length - 1].firstAt,
      lastAt: ss[0].lastAt,
      repeat: ss[0].visitNo > 1,
      maxStep,
      completed: maxStep >= LAST,
      consult: ss.some((s) => s.consult),
      consultAt: ss.flatMap((s) => s.consultAts).sort().pop() ?? null,
      activeMs: ss.reduce((a, s) => a + s.activeMs, 0),
      stepMs: DEMO_STEPS.map((_, i) => ss.reduce((a, s) => a + s.stepMs[i], 0)),
      scrollPct: DEMO_STEPS.map((_, i) => Math.max(...ss.map((s) => s.scrollPct[i]))),
      device: ss[0].device,
      os: ss[0].os,
      inapp: ss[0].inapp,
      city: ss[0].city,
      referrer: ss.find((s) => s.referrer)?.referrer ?? null,
    });
  }
  visitors.sort((a, b) => Date.parse(b.lastAt) - Date.parse(a.lastAt));

  const actives = visitors.flatMap((v) => v.sessions.map((s) => s.activeMs));
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const summary = {
    visits: actives.length,
    visitors: visitors.length,
    repeatVisitors: visitors.filter((v) => v.repeat).length,
    completed: visitors.filter((v) => v.completed).length,
    consult: visitors.filter((v) => v.consult).length,
    avgActiveMs: Math.round(mean(actives)),
    medActiveMs: median(actives),
    avgMaxStep: Math.round(mean(visitors.map((v) => v.maxStep + 1)) * 10) / 10,
  };

  const funnel = DEMO_STEPS.map((st, i) => {
    const reached = visitors.filter((v) => v.maxStep >= i);
    return {
      index: i,
      label: st.label,
      reached: reached.length,
      // 마지막 단계는 이탈이 아니라 끝까지 본 것
      leftHere: i === LAST ? 0 : reached.filter((v) => v.maxStep === i).length,
      medMs: median(reached.map((v) => v.stepMs[i]).filter((m) => m > 0)),
    };
  });

  const tally = (pick: (v: DemoVisitor) => string) => {
    const m = new Map<string, number>();
    for (const v of visitors) {
      const k = pick(v);
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n);
  };

  const devices = tally((s) => [s.device ?? "?", s.os ?? ""].filter(Boolean).join(" · "));
  const sources = tally((s) => {
    if (s.inapp) return `${s.inapp} 인앱`;
    if (!s.referrer) return "링크 직접 열기";
    try {
      return new URL(s.referrer).hostname;
    } catch {
      return s.referrer.slice(0, 40);
    }
  });

  return { steps: DEMO_STEPS, visitors, summary, funnel, devices, sources };
}

export async function loadDemoLinks(): Promise<DemoLink[]> {
  const { data, error } = await getServiceClient()
    .from("demo_links")
    .select("code,label,who_type,grade,channel,contact,memo,created_at,created_by")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as DemoLink[];
}
