// 테스트 과목(경영지도사 1차) 문제를 연도별 '계산 문제'/'비계산 문제' 단원에 넣는다.
// 사용: node scripts/question-bank-build-test.mjs scripts/question-bank-src .
// 다른 과목(과학·사회·한국사) 문항과 코드는 그대로 둔다.
import fs from "fs"; import path from "path"; import crypto from "crypto";
const [, , srcDir, repo] = process.argv;
const outPath = path.join(repo, "src/lib/question-bank/questions.json");
const calc = JSON.parse(fs.readFileSync(path.join(repo, "scripts/question-bank-test-calc.json"), "utf8"));
const unitsPath = path.join(repo, "src/lib/question-bank/units-test.json");
const units = JSON.parse(fs.readFileSync(unitsPath, "utf8"));
// 단원별 트리: 과목마다 단원 이름 목록과 문항 번호 → 단원 번호
const topics = JSON.parse(fs.readFileSync(path.join(repo, "scripts/question-bank-test-topics.json"), "utf8"));
const prev = JSON.parse(fs.readFileSync(outPath, "utf8"));
const used = new Set(); const prevCode = new Map();
for (const list of Object.values(prev)) for (const q of list) { used.add(q.code); prevCode.set(q.sig, q.code); }
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ", DIG = "23456789", ALL = ALPHA + DIG;
function makeCode(sig) {
  if (prevCode.has(sig)) return prevCode.get(sig);
  for (let salt = 0; ; salt++) {
    const h = crypto.createHash("sha256").update(sig + "#" + salt).digest();
    let c = ""; for (let i = 0; i < 6; i++) c += ALL[h[i] % ALL.length];
    const L = [...c].filter((x) => ALPHA.includes(x)).length;
    if (L < 2 || L > 4 || used.has(c)) continue;
    used.add(c); return c;
  }
}
const out = Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith("test|")));
const report = [];
for (const c of units) {
  const course = c.course;
  const file = path.join(srcDir, `${course}.txt`);
  if (!fs.existsSync(file)) { report.push(`${course}: 원문 없음`); continue; }
  const calcSet = new Set(calc[course] || []);
  const text = fs.readFileSync(file, "utf8").replace(/\r/g, "");
  const blocks = text.split(/\n(?=\d+\. \((?:OX|선택|빈칸)\))/).slice(1);
  const seen = new Set();
  const byTopic = [];
  for (const b of blocks) {
    const m = b.match(/^(\d+)\. \((OX|선택|빈칸)\) \[(\d{4})년 (\d+)번\][^\n]*\n([\s\S]*?)\n정답:\s*([^\n]*)/);
    if (!m) { report.push(`!! 파싱 실패 ${course}: ${b.slice(0, 50)}`); continue; }
    const no = +m[1], type = m[2], year = +m[3], examNo = +m[4];
    const yi = year - 2013;
    if (!c.units[yi] || c.units[yi].title !== `${year}년`) { report.push(`!! 연도 단원 없음 ${course} ${no}: ${year}`); continue; }
    const isCalc = calcSet.has(no); seen.add(no);
    const ci = c.units[yi].children.findIndex((ch) => ch.title === (isCalc ? "계산 문제" : "비계산 문제"));
    if (ci < 0) { report.push(`!! 단원 없음 ${course} ${no}: ${year} ${isCalc ? "계산" : "비계산"}`); continue; }
    const key = `test|${course}|${yi}-${ci}`;
    const raw = m[5].trim();
    const sig = `${course}|${year}|${examNo}|${type}|${raw}`;
    const item = { code: makeCode(sig), no, type, body: `[${year}년 ${examNo}번] ${raw}`, answer: m[6].trim(), sig, year, examNo };
    (out[key] ||= []).push(item);
    const tp = topics[course];
    if (tp) {
      const ti = tp.map[String(no)];
      if (ti == null || !tp.topics[ti]) report.push(`!! 단원 분류 없음 ${course} ${no}`);
      else ((byTopic[ti] ||= [[], []])[isCalc ? 0 : 1]).push(item);
    }
  }
  // 단원별 트리 (연도별 트리와 같은 문제·코드). 계산 문제가 하나도 없는 과목은 단원 아래를 나누지 않는다
  const tp = topics[course];
  if (tp) {
    const split = calcSet.size > 0;
    const tUnits = [];
    tp.topics.forEach((title, ti) => {
      const [cq = [], nq = []] = byTopic[ti] || [];
      if (!cq.length && !nq.length) return;
      const idx = tUnits.length;
      if (!split) { tUnits.push({ title }); out[`test|${course}~topic|${idx}`] = nq; return; }
      const children = [];
      for (const [name, list] of [["계산 문제", cq], ["비계산 문제", nq]]) {
        if (!list.length) continue;
        out[`test|${course}~topic|${idx}-${children.length}`] = list;
        children.push({ title: name });
      }
      tUnits.push({ title, children });
    });
    c.label = "연도별";
    c.views = [{ id: "topic", label: "단원별", units: tUnits }];
  }
  for (const n of calcSet) if (!seen.has(n)) report.push(`!! 계산 목록 번호 없음 ${course} ${n}`);
  const per = {};
  for (const [k, list] of Object.entries(out)) if (k.startsWith(`test|${course}~topic|`)) list.sort((a, b) => a.year - b.year || a.examNo - b.examNo);
  for (const [k, list] of Object.entries(out)) if (k.startsWith(`test|${course}|`)) {
    list.sort((a, b) => a.examNo - b.examNo || a.no - b.no);
    const [y, t] = k.split("|")[2].split("-");
    const calcLeaf = c.units[+y].children[+t].title === "계산 문제";
    (per[2013 + +y] ||= [0, 0])[calcLeaf ? 0 : 1] += list.length;
  }
  report.push(`${course}: ${blocks.length}문제, 계산 ${calcSet.size} / 연도별(계산,비계산) ${JSON.stringify(per)}`);
}
fs.writeFileSync(outPath, JSON.stringify(out));
fs.writeFileSync(unitsPath, JSON.stringify(units, null, 2) + "\n");
console.log(report.join("\n")); console.log("codes", used.size);
