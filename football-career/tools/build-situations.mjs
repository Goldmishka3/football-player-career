// Сборка компактного справочника футбольных ситуаций для матчевого движка.
// Источник: загруженный txt «футбольные-ситуации-цепочки-2000-на-позицию.txt».
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = 'C:/Users/1/.local/share/gigatool/uploads/txt-EhyCwD/футбольные-ситуации-цепочки-2000-на-позицию.txt';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '..', 'match-situations-data.js');

const raw = fs.readFileSync(SRC, 'utf8').replace(/^\uFEFF/, '');
const lines = raw.split(/\r?\n/);
const headerRe = /^ПОЗИЦИЯ\s+(\d+)\s+ИЗ\s+12\.\s+(.+?)\s+\(([^)]+)\)/;
const recRe = /^\s*(\d+)\.\s+\[Выбор:\s*([^\]]+)\]\s+(.+?)\s+→\s+выбор игрока:\s+(.+?)\s+→\s+(.+?)\s+→\s+Итог:\s+(.+?)\.\s*$/;

const ROLE_KEY = {
  'ГК': 'GK', 'ЦЗ': 'CB', 'КЗ': 'FB', 'ОП': 'DM', 'ЦП': 'CM', 'ФП': 'WM',
  'АП': 'AM', 'ВН': 'W', 'ЦН': 'ST', 'ОФ': 'CF', 'ЛА': 'WB', 'УП': 'UM',
};
const CHOICE_KEY = {
  'дриблинг': 'dribble', 'пас': 'pass', 'удар': 'shot',
  'короткий пас': 'gk_pass', 'вынос': 'gk_clear', 'бросок рукой': 'gk_throw',
};
const ORDER = ['dribble', 'pass', 'shot', 'gk_pass', 'gk_clear', 'gk_throw'];
const POSITIVE = new Set(['гол', 'пас прошёл', 'дриблинг прошёл', 'вынос прошёл', 'бросок прошёл']);

const positions = [];
let pos = null;
let badLines = 0;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const hm = line.match(headerRe);
  if (hm) {
    const code = hm[3].trim();
    pos = { idx: +hm[1], title: hm[2].trim(), code, key: ROLE_KEY[code], records: [] };
    positions.push(pos);
    continue;
  }
  const rm = line.match(recRe);
  if (!rm) {
    if (/^\s*\d+\.\s+\[Выбор:/.test(line)) badLines++;
    continue;
  }
  if (!pos) continue;
  pos.records.push({
    choice: rm[2].trim(), situation: rm[3].trim(), action: rm[4].trim(),
    execution: rm[5].trim(), outcome: rm[6].trim(),
  });
}

if (positions.length !== 12) throw new Error('Ожидалось 12 позиций, найдено ' + positions.length);
if (badLines) throw new Error('Не разобрано строк: ' + badLines);

const actions = [], executions = [], outcomes = [];
const actionIdx = new Map(), execIdx = new Map(), outIdx = new Map();
function intern(arr, map, value) {
  if (!map.has(value)) { map.set(value, arr.length); arr.push(value); }
  return map.get(value);
}

const roles = {};
let totalRecords = 0, totalGroups = 0;
for (const p of positions) {
  if (!p.key) throw new Error('Неизвестная позиция: ' + p.code);
  if (p.records.length !== (p.code === 'ГК' ? 500 : 2000)) {
    throw new Error(`${p.code}: записей ${p.records.length}, ожидалось ${p.code === 'ГК' ? 500 : 2000}`);
  }
  const sits = [];
  const sitMap = new Map();
  for (const r of p.records) {
    if (!sitMap.has(r.situation)) {
      const entry = { s: r.situation, choices: new Map() };
      sitMap.set(r.situation, entry);
      sits.push(entry);
    }
    const sit = sitMap.get(r.situation);
    const key = CHOICE_KEY[r.choice];
    if (!key) throw new Error('Неизвестный тип выбора: ' + r.choice);
    if (!sit.choices.has(key)) sit.choices.set(key, { key, label: r.choice, records: [] });
    sit.choices.get(key).records.push([
      intern(actions, actionIdx, r.action),
      intern(executions, execIdx, r.execution),
      intern(outcomes, outIdx, r.outcome),
    ]);
    totalRecords++;
  }
  if (sits.length !== 12) throw new Error(`${p.code}: ситуаций ${sits.length}, ожидалось 12`);
  for (const sit of sits) {
    if (sit.choices.size !== 3) throw new Error(`${p.code} / «${sit.s}»: вариантов ${sit.choices.size}, ожидалось 3`);
    for (const ch of sit.choices.values()) {
      totalGroups++;
      let posCount = 0;
      for (const rec of ch.records) if (POSITIVE.has(outcomes[rec[2]])) posCount++;
      if (!ch.records.length) throw new Error('Пустая группа: ' + p.code + '/' + sit.s + '/' + ch.key);
      // В каждой группе должны быть и успешные, и неуспешные исходы, иначе нечего регулировать навыком.
      if (posCount === 0 || posCount === ch.records.length) {
        throw new Error(`Группа без баланса успех/неуспех: ${p.code} / «${sit.s}» / ${ch.key} (${posCount}/${ch.records.length})`);
      }
    }
  }
  roles[p.key] = {
    code: p.code, title: p.title,
    situations: sits.map((sit) => ({
      s: sit.s,
      choices: [...sit.choices.values()]
        .sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key))
        .map((ch) => ({ key: ch.key, label: ch.label, records: ch.records })),
    })),
  };
}

const data = { roles, actions, executions, outcomes };
const out = `// Автогенерация из файла футбольных ситуаций-цепочек (22500 записей, 12 позиций).\n` +
  `// Запись: [индекс действия, индекс исполнения, индекс исхода]; исходы и тексты — в actions/executions/outcomes.\n` +
  `const MATCH_SITUATIONS = ${JSON.stringify(data)};\n`;
fs.writeFileSync(OUT, out, 'utf8');
console.log('positions:', positions.length, 'roles:', Object.keys(roles).join(', '));
console.log('records:', totalRecords, 'groups:', totalGroups, 'unique actions:', actions.length, 'executions:', executions.length, 'outcomes:', outcomes.length);
console.log('out file:', OUT, 'bytes:', Buffer.byteLength(out, 'utf8'));
console.log('roles summary:', positions.map((p) => `${p.key}:${p.records.length}`).join(', '));
