import fs from 'node:fs';

const SRC = 'C:/Users/1/.local/share/gigatool/uploads/txt-EhyCwD/футбольные-ситуации-цепочки-2000-на-позицию.txt';
const raw = fs.readFileSync(SRC, 'utf8').replace(/^\uFEFF/, '');
const lines = raw.split(/\r?\n/);

let pos = null;
const positions = [];
const byKey = new Map();
const bad = [];
const headerRe = /^ПОЗИЦИЯ\s+(\d+)\s+ИЗ\s+12\.\s+(.+?)\s+\(([^)]+)\)/;
const recRe = /^\s*(\d+)\.\s+\[Выбор:\s*([^\]]+)\]\s+(.+?)\s+→\s+выбор игрока:\s+(.+?)\s+→\s+(.+?)\s+→\s+Итог:\s+(.+?)\.\s*$/;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const hm = line.match(headerRe);
  if (hm) {
    pos = { idx: +hm[1], title: hm[2], code: hm[3], startLine: i + 1, records: [] };
    positions.push(pos);
    continue;
  }
  const rm = line.match(recRe);
  if (!rm) {
    if (/^\s*\d+\.\s+\[Выбор:/.test(line)) bad.push({ line: i + 1, text: line.slice(0, 180) });
    continue;
  }
  if (!pos) continue;
  const rec = {
    n: +rm[1], choice: rm[2].trim(), situation: rm[3].trim(),
    action: rm[4].trim(), execution: rm[5].trim(), outcome: rm[6].trim(),
    line: i + 1,
  };
  pos.records.push(rec);
}

console.log('positions:', positions.length, 'bad lines:', bad.length);
console.log('bad samples:', bad.slice(0, 5));
for (const p of positions) {
  const s = new Set(p.records.map(r => r.situation));
  const c = new Set(p.records.map(r => r.choice));
  const o = new Set(p.records.map(r => r.outcome));
  const a = new Set(p.records.map(r => r.action));
  const e = new Set(p.records.map(r => r.execution));
  console.log(`\n#${p.idx} ${p.code} ${p.title}: records=${p.records.length} situations=${s.size} choices=${c.size} actions=${a.size} executions=${e.size} outcomes=${o.size}`);
  console.log('  choices:', [...c].join(' | '));
  console.log('  outcomes:', [...o].join(' | '));
  console.log('  situations sample:', [...s].slice(0, 6).join(' || '));
  for (const r of p.records.slice(0, 2)) console.log('  sample:', JSON.stringify(r));
}
const total = positions.reduce((n, p) => n + p.records.length, 0);
console.log('\nTOTAL parsed records:', total);
