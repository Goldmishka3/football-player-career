import fs from 'node:fs';

const SRC = 'C:/Users/1/.local/share/gigatool/uploads/txt-EhyCwD/футбольные-ситуации-цепочки-2000-на-позицию.txt';
const raw = fs.readFileSync(SRC, 'utf8').replace(/^\uFEFF/, '');
const lines = raw.split(/\r?\n/);
const headerRe = /^ПОЗИЦИЯ\s+(\d+)\s+ИЗ\s+12\.\s+(.+?)\s+\(([^)]+)\)/;
const recRe = /^\s*(\d+)\.\s+\[Выбор:\s*([^\]]+)\]\s+(.+?)\s+→\s+выбор игрока:\s+(.+?)\s+→\s+(.+?)\s+→\s+Итог:\s+(.+?)\.\s*$/;

let pos = null;
const positions = [];
let total = 0;
const allExec = new Set(), allActions = new Set(), allOutcomes = new Set(), allSit = new Set();

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const hm = line.match(headerRe);
  if (hm) { pos = { idx: +hm[1], title: hm[2], code: hm[3], records: [] }; positions.push(pos); continue; }
  const rm = line.match(recRe);
  if (!rm || !pos) continue;
  const rec = { choice: rm[2].trim(), situation: rm[3].trim(), action: rm[4].trim(), execution: rm[5].trim(), outcome: rm[6].trim() };
  pos.records.push(rec); total++;
  allExec.add(rec.execution); allActions.add(rec.action); allOutcomes.add(rec.outcome); allSit.add(rec.situation);
}

console.log('Total records:', total);
console.log('Global unique: situations', allSit.size, 'actions', allActions.size, 'executions', allExec.size, 'outcomes', allOutcomes.size);

for (const p of positions) {
  const uniqueChains = new Set(p.records.map(r => [r.situation, r.choice, r.action, r.execution, r.outcome].join('|')));
  console.log(`\n#${p.idx} ${p.code} ${p.title} records=${p.records.length} uniqueChains=${uniqueChains.size}`);
  const sitSet = [...new Set(p.records.map(r => r.situation))];
  let missing = 0;
  for (const sit of sitSet) {
    const choices = new Set(p.records.filter(r => r.situation === sit).map(r => r.choice));
    if (choices.size !== 3) { missing++; console.log('  sit', sit, 'choices', [...choices]); }
  }
  console.log('  situations', sitSet.length, 'sitWithout3choices', missing);
  const byChoice = {};
  for (const r of p.records) {
    (byChoice[r.choice] ||= {}); const o = byChoice[r.choice]; o[r.outcome] = (o[r.outcome] || 0) + 1;
  }
  for (const [choice, outs] of Object.entries(byChoice)) {
    const totalC = Object.values(outs).reduce((a, b) => a + b, 0);
    console.log(`  [${choice}] total=${totalC} :: ` + Object.entries(outs).sort((a,b)=>b[1]-a[1]).map(([k,v]) => `${k}:${(v/totalC*100).toFixed(0)}%`).join(' | '));
  }
}
