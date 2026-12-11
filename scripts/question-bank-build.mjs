import fs from "fs"; import path from "path"; import crypto from "crypto";
const [, , srcDir, repo] = process.argv;
const SUBJ = { "통합과학1": "science", "통합사회1": "social", "한국사1": "history" };
const norm = (s) => s.replace(/[^가-힣A-Za-z0-9]/g, "");
const outPath = path.join(repo, "src/lib/question-bank/questions.json");
const prev = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, "utf8")) : {};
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
// 이 스크립트가 만들지 않는 과목(테스트 등)은 그대로 둔다
const out = Object.fromEntries(Object.entries(prev).filter(([k]) => !Object.values(SUBJ).includes(k.split("|")[0]))); const report = [];
for (const f of fs.readdirSync(srcDir).filter((f) => /^(통합과학1|통합사회1|한국사1)_.*\.txt$/.test(f)).sort()) {
  const course = f.split("_")[0], unitName = f.slice(course.length + 1, -4);
  const subject = SUBJ[course];
  const units = JSON.parse(fs.readFileSync(path.join(repo, `src/lib/question-bank/units-${subject}.json`), "utf8")).find((c) => c.course === course).units;
  let key = null;
  const walk = (ns, pre) => ns.forEach((n, i) => { const k = pre ? `${pre}-${i}` : String(i); if (n.children?.length) walk(n.children, k); else if (norm(n.title.replace(/^\s*\d+\.\s*/, "")) === norm(unitName)) key = k; });
  walk(units, "");
  if (!key) { report.push(`!! 단원 못 찾음: ${f}`); continue; }
  const text = fs.readFileSync(path.join(srcDir, f), "utf8").replace(/\r/g, "");
  const blocks = text.split(/\n(?=\d+\. \((?:OX|선택|빈칸)\))/).slice(1);
  const qs = [];
  for (const b of blocks) {
    const m = b.match(/^(\d+)\. \((OX|선택|빈칸)\)[^\n]*\n([\s\S]*?)\n정답:\s*([^\n]*)/);
    if (!m) { report.push(`!! 파싱 실패 ${f}: ${b.slice(0, 40)}`); continue; }
    const body = m[3].trim(), ans = m[4].trim();
    const sig = `${course}|${unitName}|${m[2]}|${body}`;
    qs.push({ code: makeCode(sig), no: +m[1], type: m[2], body, answer: ans, sig });
  }
  out[`${subject}|${course}|${key}`] = qs;
  report.push(`${f} -> ${key} : ${qs.length}문제 (txt 번호 ${blocks.length})`);
}
fs.writeFileSync(outPath, JSON.stringify(out));
console.log(report.join("\n")); console.log("codes", used.size);
