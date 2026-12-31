'use strict';

/* =====================================================================
   ФУТБОЛЬНАЯ КАРЬЕРА — симулятор карьеры футболиста
   Часть 1: данные, утилиты, состояние, генерация сезона.
   ===================================================================== */

/* ---------- 1.1. Константы ---------- */

const SAVE_KEY = 'football-player-career-v1';
const START_AGE = 16;
const RETIRE_AGE = 38;
const NT_THRESHOLD = 72;   // рейтинг для вызова в сборную
const LEVEL_CAP = 50;      // максимальный уровень игрока

const LEGACY_TIER_NAMES = ['Городская лига', 'Первая лига', 'Высшая лига', 'Премьер-лига', 'Суперлига'];

const POSITIONS = {
  GK: {
    name: 'Вратарь', label: 'ВРТ', group: 'GK',
    desc: 'Ловит удары, руководит обороной и начинает атаки.',
    weights: { pace: 0.10, shooting: 0.05, passing: 0.15, dribbling: 0.10, defending: 0.35, physical: 0.25 },
    goalShare: 0.01, assistShare: 0.02,
  },
  CB: {
    name: 'Центральный защитник', label: 'ЦЗ', group: 'DEF',
    desc: 'Центр обороны: борьба, подстраховка и надёжность.',
    weights: { pace: 0.15, shooting: 0.02, passing: 0.13, dribbling: 0.08, defending: 0.38, physical: 0.24 },
    goalShare: 0.06, assistShare: 0.08,
  },
  FB: {
    name: 'Крайний защитник', label: 'КЗ', group: 'DEF',
    desc: 'Закрывает фланг обороны и подключается вперёд.',
    weights: { pace: 0.25, shooting: 0.05, passing: 0.18, dribbling: 0.16, defending: 0.24, physical: 0.12 },
    goalShare: 0.06, assistShare: 0.15,
  },
  DM: {
    name: 'Опорный полузащитник', label: 'ОП', group: 'MID',
    desc: 'Разрушает атаки соперника и страхует защиту.',
    weights: { pace: 0.10, shooting: 0.08, passing: 0.22, dribbling: 0.12, defending: 0.30, physical: 0.18 },
    goalShare: 0.10, assistShare: 0.18,
  },
  CM: {
    name: 'Центральный полузащитник', label: 'ЦП', group: 'MID',
    desc: 'Связывает игру в центре поля: пас, видение, работа с мячом.',
    weights: { pace: 0.10, shooting: 0.14, passing: 0.28, dribbling: 0.20, defending: 0.14, physical: 0.14 },
    goalShare: 0.18, assistShare: 0.28,
  },
  WM: {
    name: 'Фланговый полузащитник', label: 'ФП', group: 'MID',
    desc: 'Работает на бровке: подачи, прострелы и движение.',
    weights: { pace: 0.24, shooting: 0.14, passing: 0.24, dribbling: 0.22, defending: 0.06, physical: 0.10 },
    goalShare: 0.20, assistShare: 0.30,
  },
  AM: {
    name: 'Атакующий полузащитник', label: 'АП', group: 'MID',
    desc: 'Создаёт моменты между линиями и обостряет игру.',
    weights: { pace: 0.12, shooting: 0.22, passing: 0.28, dribbling: 0.28, defending: 0.03, physical: 0.07 },
    goalShare: 0.30, assistShare: 0.34,
  },
  UM: {
    name: 'Универсальный полузащитник', label: 'УП', group: 'MID',
    desc: 'Закрывает любую роль в центре поля.',
    weights: { pace: 0.12, shooting: 0.12, passing: 0.24, dribbling: 0.18, defending: 0.18, physical: 0.16 },
    goalShare: 0.18, assistShare: 0.24,
  },
  W: {
    name: 'Вингер', label: 'ВН', group: 'FWD',
    desc: 'Скорость и обыгрыш на фланге, острые передачи и удары.',
    weights: { pace: 0.28, shooting: 0.20, passing: 0.16, dribbling: 0.28, defending: 0.02, physical: 0.06 },
    goalShare: 0.30, assistShare: 0.34,
  },
  ST: {
    name: 'Центральный нападающий', label: 'ЦН', group: 'FWD',
    desc: 'Замыкает атаки в штрафной и забивает больше всех.',
    weights: { pace: 0.20, shooting: 0.36, passing: 0.10, dribbling: 0.18, defending: 0.02, physical: 0.14 },
    goalShare: 0.45, assistShare: 0.12,
  },
  CF: {
    name: 'Оттянутый нападающий', label: 'ОФ', group: 'FWD',
    desc: 'Играет между линиями, помогает партнёрам и завершает атаки.',
    weights: { pace: 0.16, shooting: 0.30, passing: 0.18, dribbling: 0.22, defending: 0.03, physical: 0.11 },
    goalShare: 0.37, assistShare: 0.23,
  },
  WB: {
    name: 'Латераль', label: 'ЛА', group: 'DEF',
    desc: 'Закрывает всю бровку — от своей штрафной до чужой.',
    weights: { pace: 0.28, shooting: 0.06, passing: 0.20, dribbling: 0.18, defending: 0.18, physical: 0.10 },
    goalShare: 0.07, assistShare: 0.19,
  },
};

// Совместимость со старыми сохранениями (раньше было 4 обобщённые позиции).
const POSITION_ALIASES = { FWD: 'ST', MID: 'CM', DEF: 'CB', GK: 'GK' };
function roleKeyFor(pos) {
  return POSITIONS[pos] ? pos : (POSITION_ALIASES[pos] || 'CM');
}

// Стили игры привязаны к позиции: ниже — по три варианта на каждую позицию.
// Старые ключи sniper/creator/engine поддерживаются через resolveStyleForPos().

const ATTR_KEYS = ['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical'];
const ATTR_LABEL = {
  pace: 'Скорость',
  shooting: 'Удар',
  passing: 'Пас',
  dribbling: 'Дриблинг',
  defending: 'Защита',
  physical: 'Физика',
};
const ATTR_DESC = {
  pace: 'Рывок и дистанционная скорость',
  shooting: 'Завершение атак и сила удара',
  passing: 'Точность передач и видение поля',
  dribbling: 'Контроль мяча, обыгрыш и ловкость',
  defending: 'Отбор, перехваты и игра в обороне',
  physical: 'Сила, выносливость и борьба',
};

const STYLE_BONUS_LABEL = {
  shot: 'Удар',
  pass: 'Пас',
  dribble: 'Дриблинг',
  gk_pass: 'Короткий пас',
  gk_clear: 'Вынос',
  gk_throw: 'Бросок рукой',
};

function styleGrowth(pos, boosts) {
  const base = (POSITIONS[pos] || POSITIONS.CM).weights;
  const weights = {};
  let total = 0;
  for (const k of ATTR_KEYS) {
    weights[k] = Math.max(0.01, (base[k] || 0) * 0.75 + (boosts[k] || 0));
    total += weights[k];
  }
  for (const k of ATTR_KEYS) weights[k] = Math.round((weights[k] / total) * 100) / 100;
  return weights;
}

function mkStyle(pos, key, name, desc, goalK, assistK, bonus, bonusValue, boosts) {
  return { id: `${pos}_${key}`, pos, name, desc, goalK, assistK, bonus, bonusValue, growth: styleGrowth(pos, boosts) };
}

const POSITION_STYLES = {
  GK: [
    mkStyle('GK', 'wall', 'Страж ворот', 'Надёжно ловит удары и командует обороной', 0.85, 0.85, 'gk_clear', 3, { defending: 0.30, physical: 0.20, pace: 0.05 }),
    mkStyle('GK', 'libero', 'Вратарь-либеро', 'Страхует защиту и начинает атаки коротким пасом', 0.95, 1.20, 'gk_pass', 3, { passing: 0.28, dribbling: 0.18, defending: 0.15, pace: 0.08 }),
    mkStyle('GK', 'launch', 'Дальний ввод', 'Быстро переводит мяч в атаку дальним броском', 1.05, 1.45, 'gk_throw', 2, { passing: 0.25, physical: 0.20, dribbling: 0.12, pace: 0.05 }),
  ],
  CB: [
    mkStyle('CB', 'wall', 'Крепость обороны', 'Выигрывает борьбу и надёжно разрушает атаки', 0.80, 0.85, 'dribble', 2, { defending: 0.32, physical: 0.22, pace: 0.05 }),
    mkStyle('CB', 'play', 'Защитник-плеймейкер', 'Начинает атаки точным пасом из глубины', 0.80, 1.15, 'pass', 3, { passing: 0.28, dribbling: 0.16, defending: 0.18, pace: 0.06 }),
    mkStyle('CB', 'air', 'Воздушный монстр', 'Доминирует в воздухе и опасен на стандартах', 1.25, 0.80, 'shot', 3, { shooting: 0.20, physical: 0.25, defending: 0.22, pace: 0.04 }),
  ],
  FB: [
    mkStyle('FB', 'speed', 'Скоростной край', 'Убегает по бровке и обостряет дриблингом', 0.95, 1.15, 'dribble', 3, { pace: 0.30, dribbling: 0.24, physical: 0.08 }),
    mkStyle('FB', 'pass', 'Фланговый подающий', 'Отдаёт точные передачи и прострелы с края', 0.85, 1.35, 'pass', 3, { passing: 0.30, dribbling: 0.20, pace: 0.16 }),
    mkStyle('FB', 'dog', 'Цепной пёс', 'Душит соперника на фланге и играет жёстко', 0.80, 0.90, 'dribble', 2, { defending: 0.28, pace: 0.18, physical: 0.16 }),
  ],
  DM: [
    mkStyle('DM', 'destroy', 'Разрушитель', 'Перехватывает, ломает атаки и страхует центр', 0.80, 0.90, 'dribble', 2, { defending: 0.34, physical: 0.22, pace: 0.05 }),
    mkStyle('DM', 'regista', 'Глубинный плеймейкер', 'Начинает атаки длинным пасом из опорной зоны', 0.85, 1.35, 'pass', 3, { passing: 0.32, dribbling: 0.18, defending: 0.14 }),
    mkStyle('DM', 'engine', 'Мотор центра', 'Работает на всех участках и подключается к атакам', 1.10, 1.05, 'shot', 2, { physical: 0.24, passing: 0.18, defending: 0.18, shooting: 0.12, pace: 0.06 }),
  ],
  CM: [
    mkStyle('CM', 'creator', 'Дирижёр', 'Ведёт игру и раздаёт обостряющие передачи', 0.85, 1.35, 'pass', 3, { passing: 0.32, dribbling: 0.22, shooting: 0.12, pace: 0.05 }),
    mkStyle('CM', 'engine', 'Мотор команды', 'Универсальный полузащитник с сильной физикой', 1.00, 1.05, 'dribble', 2, { physical: 0.26, pace: 0.14, defending: 0.14, passing: 0.10 }),
    mkStyle('CM', 'attack', 'Центральный бомбардир', 'Подключается к штрафной и завершает атаки ударом', 1.25, 1.05, 'shot', 3, { shooting: 0.28, passing: 0.16, dribbling: 0.16, pace: 0.08 }),
  ],
  WM: [
    mkStyle('WM', 'runner', 'Бегунок фланга', 'Обводит защитников за счёт скорости и дриблинга', 0.95, 1.25, 'dribble', 3, { pace: 0.30, dribbling: 0.26, physical: 0.06 }),
    mkStyle('WM', 'wing', 'Фланговый подающий', 'Навешивает и отрезает передачи с бровки', 0.85, 1.35, 'pass', 3, { passing: 0.30, dribbling: 0.18, pace: 0.16 }),
    mkStyle('WM', 'worker', 'Рабочий фланга', 'Много двигается, помогает обороне и бьёт из-за штрафной', 1.10, 1.00, 'shot', 2, { physical: 0.22, pace: 0.18, defending: 0.14, shooting: 0.10 }),
  ],
  AM: [
    mkStyle('AM', 'play', 'Плеймейкер', 'Создаёт моменты и отдаёт голевые передачи', 0.90, 1.40, 'pass', 3, { passing: 0.32, dribbling: 0.22, shooting: 0.14 }),
    mkStyle('AM', 'shadow', 'Тень форварда', 'Врывается в штрафную и завершает моменты', 1.25, 1.00, 'shot', 3, { shooting: 0.28, pace: 0.16, dribbling: 0.18 }),
    mkStyle('AM', 'artist', 'Свободный художник', 'Обыгрывает один в один и импровизирует', 1.05, 1.20, 'dribble', 3, { dribbling: 0.30, passing: 0.18, pace: 0.14, shooting: 0.12 }),
  ],
  UM: [
    mkStyle('UM', 'soldier', 'Универсальный солдат', 'Надёжно закрывает любую роль в полузащите', 1.00, 1.05, 'dribble', 2, { physical: 0.22, passing: 0.16, defending: 0.16, pace: 0.08 }),
    mkStyle('UM', 'pass', 'Универсал-диспетчер', 'Связывает линии и точным пасом ускоряет игру', 0.90, 1.25, 'pass', 3, { passing: 0.28, dribbling: 0.18, defending: 0.12 }),
    mkStyle('UM', 'score', 'Полузащитник-бомбардир', 'Чувствует момент для удара и часто забивает', 1.20, 1.00, 'shot', 3, { shooting: 0.28, passing: 0.16, pace: 0.14, physical: 0.08 }),
  ],
  W: [
    mkStyle('W', 'speed', 'Скоростной вингер', 'Обыгрывает на скорости и обостряет с фланга', 1.05, 1.20, 'dribble', 3, { pace: 0.32, dribbling: 0.26, shooting: 0.10 }),
    mkStyle('W', 'assist', 'Ассистент фланга', 'Отдаёт результативные передачи и подаёт в штрафную', 0.85, 1.40, 'pass', 3, { passing: 0.30, dribbling: 0.22, pace: 0.14 }),
    mkStyle('W', 'inside', 'Инвертированный вингер', 'Смещается в центр и завершает атаки ударом', 1.25, 1.10, 'shot', 3, { shooting: 0.28, dribbling: 0.20, pace: 0.18 }),
  ],
  ST: [
    mkStyle('ST', 'poacher', 'Хищник штрафной', 'Забивает больше всех и живёт у чужих ворот', 1.25, 0.78, 'shot', 3, { shooting: 0.34, pace: 0.12, dribbling: 0.08, physical: 0.08 }),
    mkStyle('ST', 'target', 'Таран штрафной', 'Борется за мяч, сбрасывает партнёрам и продавливает оборону', 1.15, 1.10, 'pass', 2, { physical: 0.28, shooting: 0.18, passing: 0.16, pace: 0.04 }),
    mkStyle('ST', 'runner', 'Скоростной форвард', 'Убегает в отрыв и обыгрывает защитников один в один', 1.05, 1.00, 'dribble', 3, { pace: 0.28, dribbling: 0.24, shooting: 0.18 }),
  ],
  CF: [
    mkStyle('CF', 'finish', 'Форвард-завершитель', 'Завершает комбинации точным ударом', 1.25, 0.85, 'shot', 3, { shooting: 0.30, pace: 0.16, dribbling: 0.14 }),
    mkStyle('CF', 'false', 'Ложная девятка', 'Опускается в центр, раздаёт пас и раскрывает партнёров', 1.00, 1.35, 'pass', 3, { passing: 0.30, dribbling: 0.22, shooting: 0.14 }),
    mkStyle('CF', 'dribble', 'Дриблинг-форвард', 'Смещается между линиями и обыгрывает защиту', 1.15, 1.15, 'dribble', 3, { dribbling: 0.30, pace: 0.18, shooting: 0.16, passing: 0.12 }),
  ],
  WB: [
    mkStyle('WB', 'run', 'Беговой латераль', 'Закрывает всю бровку и подключается к атакам', 0.95, 1.25, 'dribble', 3, { pace: 0.30, dribbling: 0.22, physical: 0.14, passing: 0.16, defending: 0.12 }),
    mkStyle('WB', 'cross', 'Латераль-подающий', 'Отдаёт точные передачи и прострелы с края', 0.85, 1.35, 'pass', 3, { passing: 0.30, dribbling: 0.20, pace: 0.18, defending: 0.10 }),
    mkStyle('WB', 'def', 'Оборонительный латераль', 'Играет строго сзади и подстраховывает центр', 0.80, 1.00, 'dribble', 2, { defending: 0.26, physical: 0.18, pace: 0.16 }),
  ],
};

const STYLES = {};
for (const list of Object.values(POSITION_STYLES)) {
  for (const style of list) STYLES[style.id] = style;
}

function stylesForPos(pos) {
  return POSITION_STYLES[roleKeyFor(pos)] || POSITION_STYLES.CM;
}

function defaultStyleForPos(pos) {
  return stylesForPos(pos)[0].id;
}

function resolveStyleForPos(pos, style) {
  const list = stylesForPos(pos);
  if (list.some((s) => s.id === style)) return style;
  const legacy = { sniper: 0, creator: 1, engine: 2 }[style];
  return list[legacy == null ? 0 : legacy].id;
}

function ensureSelectedStyle() {
  const list = stylesForPos(SELECTED_POS);
  if (!list.some((s) => s.id === SELECTED_STYLE)) SELECTED_STYLE = list[0].id;
  return list;
}

// Шесть глобальных уровней сложности: задают силу соперников, риски и награды.
const DIFFICULTIES = [
  { id: 'novice', name: 'Новичок', desc: 'Соперники слабее, ошибки прощаются', ratingDelta: -8, decisionBonus: 6, xp: 1.15, growth: 1.25, salary: 0.90, injury: 0.55, training: 1.15 },
  { id: 'easy', name: 'Лёгкий', desc: 'Слабее противники, чуть больше опыта', ratingDelta: -5, decisionBonus: 3.5, xp: 1.08, growth: 1.12, salary: 0.95, injury: 0.75, training: 1.08 },
  { id: 'normal', name: 'Средний', desc: 'Баланс вызовов и наград', ratingDelta: 0, decisionBonus: 0, xp: 1.00, growth: 1.00, salary: 1.00, injury: 1.00, training: 1.00 },
  { id: 'hard', name: 'Сложный', desc: 'Сильнее соперники, выше опыт и зарплата', ratingDelta: 5, decisionBonus: -3, xp: 1.08, growth: 0.92, salary: 1.12, injury: 1.25, training: 1.05 },
  { id: 'extreme', name: 'Экстремальный', desc: 'Высокие требования и заметно больше награды', ratingDelta: 8, decisionBonus: -4.5, xp: 1.15, growth: 0.85, salary: 1.22, injury: 1.40, training: 1.10 },
  { id: 'legend', name: 'Легенда', desc: 'Максимум давления, риска и награды', ratingDelta: 12, decisionBonus: -6, xp: 1.25, growth: 0.78, salary: 1.35, injury: 1.65, training: 1.18 },
];

function difficultyOf(id) {
  return DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES.find((d) => d.id === 'normal');
}

function effectiveOpponentRating(id) {
  return clamp(round1(clubRating(id) + difficultyMod().ratingDelta), 30, 99);
}

function matchClubRating(id) {
  if (!id) return 76;
  return id === myClubId() ? clubRating(id) : effectiveOpponentRating(id);
}

const LEGACY_CLUBS = [
  // —— Городская лига (уровень 0)
  { id: 'smena', name: 'Смена', city: 'Ижевск', tier: 0, rating: 51, c1: '#9a3412', c2: '#fdba74' },
  { id: 'artel', name: 'Артель', city: 'Пермь', tier: 0, rating: 52, c1: '#334155', c2: '#cbd5e1' },
  { id: 'zarya', name: 'Заря', city: 'Курск', tier: 0, rating: 53, c1: '#a16207', c2: '#fde047' },
  { id: 'burevestnik', name: 'Буревестник', city: 'Воронеж', tier: 0, rating: 55, c1: '#0f766e', c2: '#5eead4' },
  { id: 'kuznya', name: 'Кузня', city: 'Челябинск', tier: 0, rating: 56, c1: '#475569', c2: '#94a3b8' },
  { id: 'volga', name: 'Волга-Берег', city: 'Тверь', tier: 0, rating: 58, c1: '#0369a1', c2: '#7dd3fc' },
  { id: 'vektor', name: 'Вектор', city: 'Новосибирск', tier: 0, rating: 60, c1: '#7c3aed', c2: '#c4b5fd' },
  { id: 'vympel', name: 'Вымпел', city: 'Тула', tier: 0, rating: 62, c1: '#b91c1c', c2: '#fca5a5' },
  // —— Первая лига (уровень 1)
  { id: 'brigantina', name: 'Бригантина', city: 'Калининград', tier: 1, rating: 63, c1: '#0e7490', c2: '#67e8f9' },
  { id: 'puls', name: 'Пульс', city: 'Омск', tier: 1, rating: 64, c1: '#be123c', c2: '#fda4af' },
  { id: 'strela', name: 'Стрела', city: 'Хабаровск', tier: 1, rating: 65, c1: '#4d7c0f', c2: '#bef264' },
  { id: 'olimp', name: 'Олимп', city: 'Ростов-на-Дону', tier: 1, rating: 66, c1: '#1d4ed8', c2: '#93c5fd' },
  { id: 'kedr', name: 'Кедр', city: 'Красноярск', tier: 1, rating: 67, c1: '#166534', c2: '#86efac' },
  { id: 'almaz', name: 'Алмаз', city: 'Якутск', tier: 1, rating: 68, c1: '#0891b2', c2: '#a5f3fc' },
  { id: 'rubezh', name: 'Рубеж', city: 'Самара', tier: 1, rating: 69, c1: '#7f1d1d', c2: '#fca5a5' },
  { id: 'metallurg', name: 'Металлург', city: 'Магнитогорск', tier: 1, rating: 70, c1: '#374151', c2: '#d1d5db' },
  // —— Высшая лига (уровень 2)
  { id: 'fakel', name: 'Факел', city: 'Воронеж', tier: 2, rating: 71, c1: '#c2410c', c2: '#fdba74' },
  { id: 'fortuna', name: 'Фортуна', city: 'Нижний Новгород', tier: 2, rating: 72, c1: '#6d28d9', c2: '#c4b5fd' },
  { id: 'legion', name: 'Легион', city: 'Краснодар', tier: 2, rating: 73, c1: '#991b1b', c2: '#fbbf24' },
  { id: 'atlant', name: 'Атлант', city: 'Казань', tier: 2, rating: 74, c1: '#0e7490', c2: '#2dd4bf' },
  { id: 'kometa', name: 'Комета', city: 'Уфа', tier: 2, rating: 75, c1: '#1e3a8a', c2: '#f0abfc' },
  { id: 'groza', name: 'Гроза', city: 'Самара', tier: 2, rating: 76, c1: '#5b21b6', c2: '#c4b5fd' },
  { id: 'tornado', name: 'Торнадо', city: 'Ростов-на-Дону', tier: 2, rating: 77, c1: '#c2410c', c2: '#fed7aa' },
  { id: 'sapfir', name: 'Сапфир', city: 'Санкт-Петербург', tier: 2, rating: 78, c1: '#1e40af', c2: '#93c5fd' },
  // —— Премьер-лига (уровень 3)
  { id: 'vostok', name: 'Восток', city: 'Владивосток', tier: 3, rating: 79, c1: '#0f766e', c2: '#5eead4' },
  { id: 'dinamo-yug', name: 'Динамо-Юг', city: 'Сочи', tier: 3, rating: 80, c1: '#1d4ed8', c2: '#bfdbfe' },
  { id: 'avangard', name: 'Авангард', city: 'Саратов', tier: 3, rating: 80, c1: '#9f1239', c2: '#fecdd3' },
  { id: 'iskra', name: 'Искра', city: 'Тольятти', tier: 3, rating: 81, c1: '#b91c1c', c2: '#e5e7eb' },
  { id: 'sever', name: 'Север', city: 'Оренбург', tier: 3, rating: 81, c1: '#334155', c2: '#cbd5e1' },
  { id: 'volna', name: 'Волна', city: 'Нижний Новгород', tier: 3, rating: 82, c1: '#0369a1', c2: '#7dd3fc' },
  { id: 'sokol', name: 'Сокол', city: 'Екатеринбург', tier: 3, rating: 83, c1: '#ca8a04', c2: '#111827' },
  { id: 'titan', name: 'Титан', city: 'Санкт-Петербург', tier: 3, rating: 84, c1: '#b91c1c', c2: '#f59e0b' },
  // —— Суперлига (уровень 4)
  { id: 'everest', name: 'Эверест', city: 'Сочи', tier: 4, rating: 84, c1: '#065f46', c2: '#a7f3d0' },
  { id: 'gelios', name: 'Гелиос', city: 'Ростов-на-Дону', tier: 4, rating: 85, c1: '#b45309', c2: '#fde68a' },
  { id: 'alfa', name: 'Альфа', city: 'Москва', tier: 4, rating: 86, c1: '#1e293b', c2: '#94a3b8' },
  { id: 'fenix', name: 'Феникс', city: 'Казань', tier: 4, rating: 86, c1: '#15803d', c2: '#fde047' },
  { id: 'orion', name: 'Орион', city: 'Краснодар', tier: 4, rating: 87, c1: '#4338ca', c2: '#a5b4fc' },
  { id: 'grand', name: 'Гранд', city: 'Москва', tier: 4, rating: 87, c1: '#7c2d12', c2: '#fdba74' },
  { id: 'imperiya', name: 'Империя', city: 'Санкт-Петербург', tier: 4, rating: 88, c1: '#1e3a8a', c2: '#fbbf24' },
  { id: 'meteor', name: 'Метеор', city: 'Москва', tier: 4, rating: 90, c1: '#1d4ed8', c2: '#60a5fa' },
];

const LEGACY_COUNTRIES = ['Казахстан', 'Беларусь', 'Армения', 'Сербия', 'Турция', 'Польша', 'Хорватия', 'Швейцария', 'Норвегия', 'Австрия', 'Венгрия', 'Чехия'];

const FIRST_NAMES = [
  'Александр', 'Алексей', 'Андрей', 'Антон', 'Артём', 'Богдан', 'Вадим', 'Валерий', 'Василий', 'Виктор',
  'Владимир', 'Владислав', 'Глеб', 'Григорий', 'Даниил', 'Денис', 'Дмитрий', 'Егор', 'Иван', 'Илья',
  'Кирилл', 'Константин', 'Лев', 'Леонид', 'Максим', 'Марк', 'Матвей', 'Михаил', 'Никита', 'Николай',
  'Олег', 'Павел', 'Пётр', 'Роман', 'Руслан', 'Сергей', 'Станислав', 'Тимофей', 'Фёдор', 'Юрий',
  'Ярослав', 'Тимур', 'Марат', 'Рустам', 'Дамир', 'Диего', 'Лукас', 'Марко', 'Матео', 'Андре',
  'Бруно', 'Лео', 'Карлос', 'Хуан', 'Мигель', 'Пабло', 'Данило', 'Эрик', 'Йонас', 'Милан',
];

const SURNAMES = [
  'Абрамов', 'Аверин', 'Алексеев', 'Андреев', 'Антонов', 'Архипов', 'Баранов', 'Белов', 'Березин', 'Бирюков',
  'Блинов', 'Бобров', 'Богданов', 'Борисов', 'Быков', 'Васильев', 'Виноградов', 'Власов', 'Волков', 'Воробьёв',
  'Гаврилов', 'Галкин', 'Герасимов', 'Голубев', 'Гончаров', 'Горбунов', 'Гордеев', 'Григорьев', 'Громов', 'Гусев',
  'Данилов', 'Дёмин', 'Денисов', 'Дмитриев', 'Дорофеев', 'Егоров', 'Ермаков', 'Ефимов', 'Жуков', 'Зайцев',
  'Захаров', 'Зимин', 'Зубарев', 'Иванов', 'Игнатов', 'Ильин', 'Исаев', 'Казаков', 'Калинин', 'Карпов',
  'Киселёв', 'Ковалёв', 'Козлов', 'Колесников', 'Комаров', 'Кондратьев', 'Королёв', 'Котов', 'Крылов', 'Кудрявцев',
  'Кузнецов', 'Кузьмин', 'Кулагин', 'Лавров', 'Лебедев', 'Леонов', 'Литвинов', 'Лобанов', 'Лукин', 'Макаров',
  'Максимов', 'Марков', 'Мартынов', 'Маслов', 'Медведев', 'Мельников', 'Миронов', 'Михайлов', 'Михеев', 'Молчанов',
  'Морозов', 'Мухин', 'Назаров', 'Наумов', 'Нестеров', 'Никитин', 'Николаев', 'Новиков', 'Овчинников', 'Орехов',
  'Осипов', 'Павлов', 'Панов', 'Петров', 'Петухов', 'Пономарёв', 'Попов', 'Потапов', 'Прохоров', 'Романов',
  'Румянцев', 'Рябов', 'Савельев', 'Самойлов', 'Сафонов', 'Семёнов', 'Сергеев', 'Сидоров', 'Ситников', 'Смирнов',
  'Соболев', 'Соколов', 'Соловьёв', 'Сорокин', 'Степанов', 'Тарасов', 'Терехов', 'Титов', 'Тихонов', 'Токарев',
  'Трофимов', 'Уваров', 'Фёдоров', 'Филатов', 'Филиппов', 'Фомин', 'Фролов', 'Харитонов', 'Цветков', 'Чернов',
  'Шаров', 'Шестаков', 'Шилов', 'Ширяев', 'Щербаков', 'Яковлев', 'Якушев', 'Андерсен', 'Гарсия', 'Диас',
  'Кампос', 'Лопес', 'Мартинес', 'Моралес', 'Наварро', 'Перес', 'Рамирес', 'Родригес', 'Ромеро', 'Сантос',
  'Сильва', 'Торрес', 'Фернандес', 'Флорес', 'Карвальо', 'Коста', 'Мораис', 'Оливейра', 'Пинто', 'Соуза',
  'Шмидт', 'Мюллер', 'Вебер', 'Келлер', 'Хофман', 'Ковач', 'Надь', 'Хорват', 'Попович', 'Йованович',
  'Петрович', 'Маркович', 'Алич', 'Хаджич', 'Бегович',
];

/* ---------- 1.1a. Реальный мир: 81 страна, 352 лиги, 3068 клубов ---------- */

const WORLD_COUNTRIES = (typeof WORLD_DATA !== 'undefined' ? WORLD_DATA.countries : []).map(([id, name], idx) => ({ id, name, idx }));
const CLUBS = (typeof WORLD_DATA !== 'undefined' ? WORLD_DATA.clubs : []).map((a, idx) => ({
  id: 'c' + idx, name: a[0], city: a[1], rating: a[2], c1: a[3], c2: a[4],
  countryIdx: -1, leagueIdx: null, tier: 0,
}));
const CLUB_BY_ID = new Map(CLUBS.map((c) => [c.id, c]));
const WORLD_LEAGUES = (typeof WORLD_DATA !== 'undefined' ? WORLD_DATA.leagues : []).map(([countryIdx, tier, name, ratingBase, ids], idx) => ({
  id: 'l' + idx, countryIdx, tier, name, ratingBase, clubIds: ids.map((n) => 'c' + n),
}));
const WORLD_LEAGUES_BY_COUNTRY = WORLD_COUNTRIES.map(() => []);
for (const lg of WORLD_LEAGUES) {
  if (!WORLD_LEAGUES_BY_COUNTRY[lg.countryIdx]) continue;
  WORLD_LEAGUES_BY_COUNTRY[lg.countryIdx].push(lg);
  for (const cid of lg.clubIds) {
    const c = CLUB_BY_ID.get(cid);
    if (c) { c.countryIdx = lg.countryIdx; c.leagueIdx = lg.id; c.tier = lg.tier; }
  }
}
for (const list of WORLD_LEAGUES_BY_COUNTRY) list.sort((a, b) => a.tier - b.tier);
const COUNTRIES = WORLD_COUNTRIES.map((c) => c.name);
const WORLD_LEAGUE_BY_ID = new Map(WORLD_LEAGUES.map((lg) => [lg.id, lg]));
const COUNTRY_LEAGUE_IDS_LOW_TO_HIGH = WORLD_COUNTRIES.map((c, idx) => (WORLD_LEAGUES_BY_COUNTRY[idx] || []).slice().sort((a, b) => b.tier - a.tier).map((lg) => lg.id));
const WORLD_COUNTRY_IDX = new Map(WORLD_COUNTRIES.map((c) => [c.id, c.idx]));
const DEFAULT_NATION_IDX = Math.max(0, WORLD_COUNTRIES.findIndex((c) => c.id === 'russia'));

/** Пирамида страны в игровом порядке: индекс 0 — низший дивизион, последний — высший. */
const COUNTRY_STATE_CACHE = new Map();
function countryStateFor(countryIdx) {
  if (COUNTRY_STATE_CACHE.has(countryIdx)) return COUNTRY_STATE_CACHE.get(countryIdx);
  const country = WORLD_COUNTRIES[countryIdx] || { id: '', name: '', idx: 0 };
  const ordered = (WORLD_LEAGUES_BY_COUNTRY[countryIdx] || []).slice().sort((a, b) => b.tier - a.tier);
  const leagues = ordered.map((lg) => lg.clubIds.slice());
  const leagueNames = ordered.map((lg) => lg.name);
  const clubRatings = {};
  for (const ids of leagues) for (const id of ids) {
    const c = CLUB_BY_ID.get(id);
    if (c) clubRatings[id] = c.rating;
  }
  const state = { countryIdx, countryId: country.id, countryName: country.name, leagues, leagueNames, clubRatings };
  COUNTRY_STATE_CACHE.set(countryIdx, state);
  return state;
}

/* ---------- 1.2. Утилиты ---------- */

const rnd = (a, b) => a + Math.random() * (b - a);
const rndInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round1 = (v) => Math.round(v * 10) / 10;
const fmt1 = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',');

function fmtM(v) {
  const n = Math.round(v * 100) / 100;
  if (Math.abs(n) >= 100 || Number.isInteger(n)) return Math.round(n) + ' млн';
  if (Math.abs(n) < 1) {
    return n.toFixed(2).replace(/0$/, '').replace('.', ',') + ' млн';
  }
  return n.toFixed(1).replace('.', ',') + ' млн';
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function poisson(lambda) {
  const l = clamp(lambda, 0.05, 6);
  const L = Math.exp(-l);
  let k = 0;
  let p = 1;
  do { k++; p *= Math.random(); } while (p > L && k < 30);
  return Math.min(k - 1, 7);
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function randomName(used) {
  for (let t = 0; t < 80; t++) {
    const name = pick(FIRST_NAMES) + ' ' + pick(SURNAMES);
    if (!used || !used.has(name)) {
      if (used) used.add(name);
      return name;
    }
  }
  return pick(FIRST_NAMES) + ' ' + pick(SURNAMES);
}

function clubInfo(id) { return CLUB_BY_ID.get(id) || null; }
function posInfo(pos) { return POSITIONS[roleKeyFor(pos)] || POSITIONS.CM; }
function styleInfo(style) {
  if (STYLES[style]) return STYLES[style];
  const pos = (S && S.player && S.player.pos) || SELECTED_POS || 'CM';
  return STYLES[resolveStyleForPos(pos, style)] || POSITION_STYLES.CM[0];
}

function crestHtml(club, size) {
  if (!club) return '';
  const s = size || 36;
  const initials = club.name.slice(0, 2).toUpperCase();
  return `<svg class="crest" width="${s}" height="${Math.round(s * 1.12)}" viewBox="0 0 64 72" aria-hidden="true">` +
    `<path d="M32 2 60 12v24c0 18-13 27-28 31C17 63 4 54 4 36V12Z" fill="${club.c1}"/>` +
    `<path d="M32 2 60 12v24c0 18-13 27-28 31Z" fill="${club.c2}" opacity=".34"/>` +
    `<path d="M32 2 60 12v24c0 18-13 27-28 31C17 63 4 54 4 36V12Z" fill="none" stroke="rgba(255,255,255,.38)" stroke-width="2.4"/>` +
    `<text x="32" y="42" text-anchor="middle" font-size="24" font-weight="800" fill="#fff" style="font-family:inherit;paint-order:stroke" stroke="rgba(0,0,0,.45)" stroke-width="3">${esc(initials)}</text>` +
    `</svg>`;
}

function nationBadge(name, size) {
  const s = size || 40;
  const initials = String(name).slice(0, 2).toUpperCase();
  return `<span class="player-avatar small" style="width:${s}px;height:${s}px;font-size:${Math.round(s * 0.34)}px" aria-hidden="true">${esc(initials)}</span>`;
}

const BALL_LOGO = '<svg class="ball" width="32" height="32" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#34d399"/><path d="M50 24l22 16-8 27H36l-8-27z" fill="#071218"/><path d="M50 24V8M72 40l17-6M64 67l11 16M36 67 25 83M28 40 11 34" stroke="#071218" stroke-width="6" fill="none" stroke-linecap="round"/></svg>';

const ICONS = {
  home: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/></svg>',
  player: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6"/></svg>',
  growth: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5M4 19h16M7 15l4-4 3 3 5-6"/><path d="M15 8h4v4"/></svg>',
  table: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16M8 4v16M16 4v16"/></svg>',
  calendar: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  career: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 20V10M12 20V4M19 20v-7"/></svg>',
  trophy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 3M16 6h3a3 3 0 0 1-3 3M12 13v4M8 20h8"/></svg>',
  match: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8l4 3-1.6 5h-4.8L8 11z"/></svg>',
  back: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
  soundOn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  soundOff: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
  boot: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17h13c2 0 3-1 3-3v-2l-3-3-4 1-5-4v4H4z"/><path d="M4 17v2h13v-2"/></svg>',
};

/* ---------- 1.3. Состояние ---------- */

let S = null;        // сохранённое состояние карьеры
let MV = null;       // живой матч (не сохраняется)
let VIEW = 'home';
let SOUND_ON = true;
let NEGOTIATION = null;
let WORLD_VIEW_COUNTRY = null;
let WORLD_VIEW_LEAGUE = null;

const appEl = () => document.getElementById('app');
const myClubId = () => (S ? S.player.clubId : null);

function save() {
  if (!S) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* хранилище недоступно — играем без сохранения */ }
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !s.player || !s.season || !Array.isArray(s.leagues)) return null;
    if (!s.country || !Array.isArray(s.leagueNames) || s.leagues.length !== s.leagueNames.length) return null;
    return s;
  } catch (e) { return null; }
}

function wipeSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
}

/* ---------- 1.4. Клубы, лиги, рейтинги ---------- */

function clubRating(id) {
  if (S && S.clubRatings && typeof S.clubRatings[id] === 'number') return S.clubRatings[id];
  const c = clubInfo(id);
  return c ? c.rating : 60;
}

function clubTier(id) {
  if (!S || !S.leagues) return 0;
  for (let t = 0; t < S.leagues.length; t++) {
    if (S.leagues[t].includes(id)) return t;
  }
  return 0;
}

function leagueNameByTier(t) {
  if (S && Array.isArray(S.leagueNames) && S.leagueNames[t]) return S.leagueNames[t];
  if (S && S.country) return countryStateFor(S.country.idx).leagueNames[t] || 'Дивизион';
  return 'Дивизион';
}
function myTier() { return clubTier(myClubId()); }
function myLeagueName() { return leagueNameByTier(myTier()); }
function myClub() { return clubInfo(myClubId()); }

/* ---------- 1.5. Футболист ---------- */

function computeOvr(attrs, pos) {
  const w = posInfo(pos).weights;
  let v = 0;
  for (const k of ATTR_KEYS) v += (attrs[k] || 50) * (w[k] || 0);
  return Math.round(clamp(v, 40, 99));
}

function refreshOvr() {
  S.player.ovr = Math.min(computeOvr(S.player.attrs, S.player.pos), S.player.pot || 99);
}

/** Уровень игрока в матче с учётом формы и готовности. */
function playerLevel() {
  const p = S.player;
  const formK = 0.88 + 0.12 * (p.form / 100);
  const fitK = p.fitness >= 60 ? 1 : 0.82 + 0.18 * (p.fitness / 60);
  return p.ovr * formK * fitK;
}

function salaryFor(ovr, tier) {
  const t = clamp(tier || 0, 0, 5);
  const base = (ovr - 45) * 0.16 * (1 + t * 0.55) + 0.4;
  return round1(Math.max(0.5, base * difficultyMod().salary));
}

function seasonAvg(p) {
  const st = S ? S.player.seasonStats : null;
  if (!st || !st.ratingCount) return 0;
  return round1(st.ratingSum / st.ratingCount);
}

function careerAvg() {
  const c = S.player.career;
  return c.ratingCount ? round1(c.ratingSum / c.ratingCount) : 0;
}

/* ---------- 1.6. Календарь, таблица, кубок ---------- */

function buildSchedule(clubIds) {
  const ids = [...clubIds];
  const BYE = null;
  if (ids.length % 2 === 1) ids.push(BYE);
  const n = ids.length;
  if (n < 2) return [];
  const first = ids[0];
  const rest = ids.slice(1);
  const firstHalf = [];
  for (let r = 0; r < n - 1; r++) {
    const current = [first, ...rest];
    const pairs = [];
    for (let i = 0; i < n / 2; i++) {
      const a = current[i], b = current[n - 1 - i];
      if (a === BYE || b === BYE) continue;
      pairs.push((r + i) % 2 === 0 ? [a, b] : [b, a]);
    }
    firstHalf.push(pairs);
    rest.unshift(rest.pop());
  }
  const secondHalf = firstHalf.map((pairs) => pairs.map(([h, a]) => [a, h]));
  return [...firstHalf, ...secondHalf];
}

function buildLeagueTable(ids) {
  return ids.map((id) => {
    const d = clubInfo(id);
    return {
      id, name: d.name, city: d.city, c1: d.c1, c2: d.c2, rating: clubRating(id),
      played: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [],
    };
  });
}

function buildCup(ids) {
  const my = myClubId();
  const others = shuffle(ids.filter((id) => id !== my));
  const teams = [...(my && ids.includes(my) ? [my] : []), ...others].slice(0, Math.min(8, ids.length));
  const pair = (h, a) => ({ home: h, away: a, hs: null, as: null, pensH: null, pensA: null, winner: null, played: false });
  const quarters = [];
  for (let i = 0; i + 1 < teams.length; i += 2) quarters.push(pair(teams[i], teams[i + 1]));
  return {
    teams,
    rounds: [
      { name: '1/4 финала', pairs: quarters, done: false },
      { name: 'Полуфинал', pairs: [], done: false },
      { name: 'Финал', pairs: [], done: false },
    ],
    champion: null,
  };
}

function buildEvents(ntCalled, totalLeagueRounds) {
  const total = Math.max(2, totalLeagueRounds);
  const cupPositions = [Math.max(1, Math.round(total * 0.18)), Math.round(total * 0.45), Math.round(total * 0.72)];
  const ntPositions = ntCalled ? [Math.round(total * 0.3), Math.round(total * 0.72)] : [];
  const ev = [];
  let cupIdx = 0, ntIdx = 0;
  for (let r = 0; r < total; r++) {
    while (cupIdx < cupPositions.length && r === cupPositions[cupIdx]) {
      ev.push({ type: 'cup', round: cupIdx });
      cupIdx++;
    }
    ev.push({ type: 'league', round: r });
    if (ntIdx < ntPositions.length && r === ntPositions[ntIdx]) {
      ev.push({ type: 'nt', idx: ntIdx });
      ntIdx++;
    }
  }
  while (cupIdx < 3) { ev.push({ type: 'cup', round: cupIdx }); cupIdx++; }
  return ev;
}

/** Собирает объект сезона для клуба игрока (таблица, календарь, кубок, события). */
function buildSeason() {
  const p = S.player;
  const tier = clubTier(p.clubId);
  const ids = S.leagues[tier] || [];
  const season = {
    leagueIdx: tier,
    leagueName: leagueNameByTier(tier),
    clubs: buildLeagueTable(ids),
    schedule: buildSchedule(ids),
    cup: buildCup(ids),
    events: [],
    eventIndex: 0,
    ntOpponents: [],
    teammates: [],
  };
  const ntCalled = p.ovr >= NT_THRESHOLD;
  if (ntCalled) {
    const pool = shuffle(WORLD_COUNTRIES.filter((c) => c.idx !== playerNationIdx()));
    season.ntOpponents = [pool[0].name, pool[1].name];
    season.ntOpponentIdxs = [pool[0].idx, pool[1].idx];
  }
  season.events = buildEvents(ntCalled, season.schedule.length);
  const used = new Set([p.name]);
  season.teammates = [randomName(used), randomName(used), randomName(used), randomName(used), randomName(used), randomName(used)];
  return season;
}

function sortedTable() {
  return [...S.season.clubs].sort((a, b) =>
    (b.pts - a.pts) ||
    ((b.gf - b.ga) - (a.gf - a.ga)) ||
    (b.gf - a.gf) ||
    a.name.localeCompare(b.name, 'ru'));
}

function myPlace() {
  return sortedTable().findIndex((c) => c.id === myClubId()) + 1;
}

function leagueRow(id) {
  return S.season.clubs.find((c) => c.id === id) || null;
}

function applyLeagueResult(homeId, awayId, hs, as) {
  const h = leagueRow(homeId);
  const a = leagueRow(awayId);
  if (!h || !a) return;
  h.played++; a.played++;
  h.gf += hs; h.ga += as;
  a.gf += as; a.ga += hs;
  if (hs > as) { h.w++; h.pts += 3; a.l++; h.form.push('В'); a.form.push('П'); }
  else if (hs < as) { a.w++; a.pts += 3; h.l++; h.form.push('П'); a.form.push('В'); }
  else { h.d++; a.d++; h.pts++; a.pts++; h.form.push('Н'); a.form.push('Н'); }
  if (h.form.length > 5) h.form = h.form.slice(-5);
  if (a.form.length > 5) a.form = a.form.slice(-5);
}

function getMyCupPair(round) {
  const rd = S.season.cup.rounds[round];
  if (!rd) return null;
  return rd.pairs.find((p) => !p.played && (p.home === myClubId() || p.away === myClubId())) || null;
}

/* ---------- 1.7. События сезона: что дальше ---------- */

function curEvent() {
  return S && S.season.events[S.season.eventIndex] ? S.season.events[S.season.eventIndex] : null;
}

/** Ближайшее событие, в котором участвует игрок (пропуская кубок без его клуба). */
function peekNextEvent() {
  const myId = myClubId();
  for (let i = S.season.eventIndex; i < S.season.events.length; i++) {
    const ev = S.season.events[i];
    if (ev.type === 'league') {
      const round = S.season.schedule[ev.round] || [];
      if (round.some((f) => f[0] === myId || f[1] === myId)) return { index: i, ev };
      continue;
    }
    if (ev.type === 'nt') return { index: i, ev };
    if (ev.type === 'cup') {
      const pair = getMyCupPair(ev.round);
      if (pair) return { index: i, ev, pair };
    }
  }
  return null;
}

/* ---------- 1.8. Симуляция матчей без участия игрока ---------- */

function clubPowerFor(id, excludePlayer) {
  const base = matchClubRating(id);
  if (!excludePlayer && id === myClubId()) {
    const lvl = playerLevel();
    return base + (lvl - base) * 0.35;
  }
  return base;
}

function simSimpleMatch(homeId, awayId, excludePlayer) {
  const hp = clubPowerFor(homeId, excludePlayer) + rnd(-2.5, 2.5);
  const ap = clubPowerFor(awayId, excludePlayer) + rnd(-2.5, 2.5);
  const lh = clamp(1.30 * (hp / ap) * 1.12, 0.25, 3.6);
  const la = clamp(1.30 * (ap / hp) * 0.95, 0.25, 3.6);
  return { hs: poisson(lh), as: poisson(la) };
}

function applySimLeagueMatch(homeId, awayId) {
  const r = simSimpleMatch(homeId, awayId);
  applyLeagueResult(homeId, awayId, r.hs, r.as);
  return r;
}

function simulateCupRoundRemaining(round, skipMine) {
  const rd = S.season.cup.rounds[round];
  if (!rd) return;
  for (const pair of rd.pairs) {
    if (pair.played) continue;
    if (!skipMine && (pair.home === myClubId() || pair.away === myClubId())) continue;
    const r = simSimpleMatch(pair.home, pair.away);
    pair.hs = r.hs; pair.as = r.as;
    if (r.hs === r.as) {
      const pen = penaltyShootout(pair.home, pair.away);
      pair.pensH = pen.pensH; pair.pensA = pen.pensA; pair.winner = pen.winner;
    } else {
      pair.winner = r.hs > r.as ? pair.home : pair.away;
    }
    pair.played = true;
  }
  if (rd.pairs.length && rd.pairs.every((p) => p.played)) finishCupRound(round);
}

function penaltyShootout(homeId, awayId) {
  const hr = matchClubRating(homeId) + rnd(-2, 2);
  const ar = matchClubRating(awayId) + rnd(-2, 2);
  const pH = 0.5 + clamp((hr - ar) * 0.012, -0.2, 0.2);
  const winner = Math.random() < pH ? homeId : awayId;
  let hp = 0, ap = 0;
  for (let i = 0; i < 5; i++) {
    if (Math.random() < 0.76) hp++;
    if (Math.random() < 0.74) ap++;
  }
  if (winner === homeId && hp <= ap) hp = ap + 1;
  if (winner === awayId && ap <= hp) ap = hp + 1;
  return { winner, pensH: hp, pensA: ap };
}

function finishCupRound(round) {
  const rd = S.season.cup.rounds[round];
  if (!rd || rd.done) return;
  rd.done = true;
  const winners = rd.pairs.map((p) => p.winner);
  const next = S.season.cup.rounds[round + 1];
  if (next) {
    const pairs = [];
    for (let i = 0; i + 1 < winners.length; i += 2) {
      pairs.push({ home: winners[i], away: winners[i + 1], hs: null, as: null, pensH: null, pensA: null, winner: null, played: false });
    }
    next.pairs = pairs;
  } else if (winners.length) {
    S.season.cup.champion = winners[0];
    addNews(`Кубок страны выигрывает «${clubInfo(winners[0]).name}».`, winners[0] === myClubId() ? 'trophy' : 'cup');
  }
}

/* ---------- 1.9. Мировая симуляция: другие лиги, страны и Кубки ---------- */

const WORLD_SCHEDULE_CACHE = new Map();

function worldTotalRounds(ids) {
  const n = ids.length % 2 === 0 ? ids.length : ids.length + 1;
  return Math.max(2, (n - 1) * 2);
}

/** Статический id дивизиона, в котором сейчас играет клуб игрока. */
function playerWorldLeagueId() {
  if (!S || !S.country || !S.season) return null;
  const ids = COUNTRY_LEAGUE_IDS_LOW_TO_HIGH[S.country.idx] || [];
  return ids[S.season.leagueIdx] || null;
}

/** Создаёт таблицы и состояние матчей всех лиг мира, кроме активной лиги игрока. */
function initWorldState(preserveMembers) {
  const prev = preserveMembers && S.world && S.world.leagues ? S.world.leagues : null;
  const nextMembers = preserveMembers && S.world && S.world.nextMembers ? S.world.nextMembers : null;
  const playerLeague = playerWorldLeagueId();
  const playerCountry = S.country.idx;
  const leagues = {};
  for (const lg of WORLD_LEAGUES) {
    if (lg.id === playerLeague) continue;
    let ids;
    if (lg.countryIdx === playerCountry) {
      const order = COUNTRY_LEAGUE_IDS_LOW_TO_HIGH[playerCountry] || [];
      const ti = order.indexOf(lg.id);
      ids = (ti >= 0 && S.leagues[ti]) ? S.leagues[ti].slice() : lg.clubIds.slice();
    } else if (nextMembers && Array.isArray(nextMembers[lg.id])) {
      ids = nextMembers[lg.id].slice();
    } else if (prev && prev[lg.id] && Array.isArray(prev[lg.id].ids)) {
      ids = prev[lg.id].ids.slice();
    } else {
      ids = lg.clubIds.slice();
    }
    const rows = {};
    for (const id of ids) rows[id] = [0, 0, 0, 0, 0];
    leagues[lg.id] = {
      id: lg.id, c: lg.countryIdx, tier: lg.tier, name: lg.name,
      ids, rows, round: 0, total: worldTotalRounds(ids), cupWinner: null,
    };
  }
  S.world = { season: S.seasonNumber, leagues };
  if (!S.clubRatings) S.clubRatings = {};
  for (const c of CLUBS) {
    if (typeof S.clubRatings[c.id] !== 'number') S.clubRatings[c.id] = c.rating;
  }
  initInternationalCompetitions();
  initNationalSeason();
}

/** Проверяет наличие мирового состояния; старые сохранения получают его при загрузке. */
function ensureWorldState() {
  if (!S || !S.player) return;
  const playerLeague = playerWorldLeagueId();
  let ok = !!(S.world && S.world.leagues && S.world.season === S.seasonNumber);
  if (ok) {
    for (const lg of WORLD_LEAGUES) {
      if (lg.id === playerLeague) continue;
      const wl = S.world.leagues[lg.id];
      if (!wl || !Array.isArray(wl.ids) || !wl.rows || typeof wl.total !== 'number') { ok = false; break; }
    }
  }
  if (!ok) initWorldState(true);
  if (!S.clubRatings) S.clubRatings = {};
  for (const c of CLUBS) {
    if (typeof S.clubRatings[c.id] !== 'number') S.clubRatings[c.id] = c.rating;
  }
  if (!S.world.intl) initInternationalCompetitions();
  if (!S.world.nationals || S.world.nationals.season !== S.seasonNumber) initNationalSeason();
}

function resetWorldSeason() {
  initWorldState(true);
  if (S.world) delete S.world.nextMembers;
  WORLD_SCHEDULE_CACHE.clear();
}

function worldLeagueSchedule(leagueId, wl) {
  const key = `${S.world.season}:${leagueId}:${wl.ids.join(',')}`;
  let sched = WORLD_SCHEDULE_CACHE.get(key);
  if (!sched) {
    sched = buildSchedule(wl.ids);
    WORLD_SCHEDULE_CACHE.set(key, sched);
  }
  return sched;
}

/** Матч двух клубов мира без участия игрока. */
function simWorldMatch(homeId, awayId) {
  const hp = clubRating(homeId) + rnd(-2.5, 2.5);
  const ap = clubRating(awayId) + rnd(-2.5, 2.5);
  const lh = clamp(1.30 * (hp / Math.max(1, ap)) * 1.12, 0.25, 3.6);
  const la = clamp(1.30 * (ap / Math.max(1, hp)) * 0.95, 0.25, 3.6);
  return { hs: poisson(lh), as: poisson(la) };
}

function worldPenaltyShootout(homeId, awayId) {
  const hr = clubRating(homeId) + rnd(-2, 2);
  const ar = clubRating(awayId) + rnd(-2, 2);
  const pH = 0.5 + clamp((hr - ar) * 0.012, -0.2, 0.2);
  const winner = Math.random() < pH ? homeId : awayId;
  let hp = 0, ap = 0;
  for (let i = 0; i < 5; i++) {
    if (Math.random() < 0.76) hp++;
    if (Math.random() < 0.74) ap++;
  }
  if (winner === homeId && hp <= ap) hp = ap + 1;
  if (winner === awayId && ap <= hp) ap = hp + 1;
  return { winner, pensH: hp, pensA: ap };
}

/** rows: [w, d, l, gf, ga], объект по clubId. */
function worldApplyResult(wl, homeId, awayId, hs, as) {
  const h = wl.rows[homeId];
  const a = wl.rows[awayId];
  if (!h || !a) return;
  h[3] += hs; h[4] += as;
  a[3] += as; a[4] += hs;
  if (hs > as) { h[0]++; a[2]++; }
  else if (hs < as) { a[0]++; h[2]++; }
  else { h[1]++; a[1]++; }
}

/** Кубок дивизиона в фоновой лиге: 8 сильнейших клубов, три раунда на вылет. */
function simulateWorldLeagueCup(wl) {
  const pool = wl.ids.slice().sort((a, b) => clubRating(b) - clubRating(a)).slice(0, Math.min(8, wl.ids.length));
  let cur = shuffle(pool);
  while (cur.length > 1) {
    const next = [];
    for (let i = 0; i < cur.length; i += 2) {
      if (i + 1 >= cur.length) { next.push(cur[i]); continue; }
      const h = cur[i], a = cur[i + 1];
      const r = simWorldMatch(h, a);
      const winner = r.hs > r.as ? h : r.as > r.hs ? a : worldPenaltyShootout(h, a).winner;
      next.push(winner);
    }
    cur = next;
  }
  return cur[0] || null;
}

function simulateWorldLeagueRound(leagueId, wl) {
  const sched = worldLeagueSchedule(leagueId, wl);
  const pairs = sched[wl.round] || [];
  for (const [h, a] of pairs) {
    const r = simWorldMatch(h, a);
    worldApplyResult(wl, h, a, r.hs, r.as);
  }
  wl.round++;
  if (wl.round >= wl.total && !wl.cupWinner) wl.cupWinner = simulateWorldLeagueCup(wl);
}

function simulateWorldLeagueToRound(leagueId, wl, target) {
  const limit = Math.min(wl.total, target);
  let guard = 0;
  while (wl.round < limit && guard++ < 100) simulateWorldLeagueRound(leagueId, wl);
}

function playerLeagueProgress() {
  const total = Math.max(1, S.season.schedule ? S.season.schedule.length : 1);
  let played = 0;
  for (const ev of S.season.events || []) {
    if (ev.type === 'league' && ev.played) played++;
  }
  return { played, total };
}

/** Синхронизирует все фоновые лиги с количеством сыгранных туров игрока. */
function syncWorldProgression(forceComplete) {
  if (!S || !S.world || !S.world.leagues || !S.season) return;
  const { played, total } = playerLeagueProgress();
  const ratio = forceComplete ? 1 : Math.min(1, played / total);
  for (const [leagueId, wl] of Object.entries(S.world.leagues)) {
    const target = forceComplete ? wl.total : Math.min(wl.total, Math.floor(ratio * wl.total + 1e-9));
    if (wl.round < target) simulateWorldLeagueToRound(leagueId, wl, target);
  }
  if (!S.world.intl) initInternationalCompetitions();
  syncInternationalCompetitions(ratio, forceComplete);
}

function sortedWorldTable(leagueId) {
  const wl = S && S.world && S.world.leagues ? S.world.leagues[leagueId] : null;
  if (!wl) return [];
  const rows = wl.ids.map((id) => {
    const raw = wl.rows[id] || [0, 0, 0, 0, 0];
    const w = raw[0], d = raw[1], l = raw[2], gf = raw[3], ga = raw[4];
    const info = clubInfo(id) || { name: id };
    return { id, name: info.name, played: w + d + l, w, d, l, gf, ga, gd: gf - ga, pts: w * 3 + d };
  });
  rows.sort((a, b) => (b.pts - a.pts) || (b.gd - a.gd) || (b.gf - a.gf) || a.name.localeCompare(b.name, 'ru'));
  return rows;
}

/** Повышения и понижения во всех странах, кроме страны игрока (там уже работает S.leagues). */
function applyWorldPromotions() {
  if (!S || !S.world) return;
  const next = {};
  for (const [id, wl] of Object.entries(S.world.leagues)) next[id] = wl.ids.slice();
  for (let c = 0; c < WORLD_COUNTRIES.length; c++) {
    if (c === S.country.idx) continue;
    const order = COUNTRY_LEAGUE_IDS_LOW_TO_HIGH[c] || [];
    if (order.length < 2) continue;
    const before = order.map((id) => sortedWorldTable(id));
    for (let t = 0; t + 1 < order.length; t++) {
      const low = next[order[t]];
      const high = next[order[t + 1]];
      if (!low || !high) continue;
      const lowSorted = before[t], highSorted = before[t + 1];
      if (!lowSorted.length || !highSorted.length) continue;
      const champ = lowSorted[0].id;
      const loser = highSorted[highSorted.length - 1].id;
      const iLow = low.indexOf(champ);
      const iHigh = high.indexOf(loser);
      if (iLow >= 0 && iHigh >= 0 && champ !== loser) {
        low[iLow] = loser;
        high[iHigh] = champ;
      }
    }
  }
  // Составы применяются при старте нового сезона; таблицы межсезонья остаются финальными.
  S.world.nextMembers = next;
}

function worldLeaguesForCountry(countryIdx) {
  if (!S || !S.world || !S.world.leagues) return [];
  const order = COUNTRY_LEAGUE_IDS_LOW_TO_HIGH[countryIdx] || [];
  return order.map((id) => S.world.leagues[id]).filter(Boolean);
}

/* ---------- 1.10. Международные клубные турниры и сборные ---------- */

const UEFA_COUNTRY_IDS = [
  'england', 'spain', 'germany', 'italy', 'france', 'portugal', 'netherlands', 'belgium', 'turkey',
  'austria', 'switzerland', 'croatia', 'denmark', 'scotland', 'ukraine', 'czech-republic', 'greece',
  'poland', 'serbia', 'norway', 'sweden', 'romania', 'hungary', 'israel', 'slovakia', 'finland',
  'ireland', 'slovenia', 'bosnia-n-herzegovina', 'bulgaria', 'iceland', 'northern-ireland', 'belarus',
  'wales', 'azerbaijan', 'cyprus', 'kazakhstan', 'albania', 'armenia', 'macedonia', 'montenegro',
  'kosovo', 'moldova', 'estonia', 'latvija', 'lithuania', 'luxembourg', 'faroe-islands', 'malta',
  'gibraltar', 'andorra', 'san-marino', 'russia', 'georgia',
];
const CONMEBOL_COUNTRY_IDS = ['brazil', 'argentina', 'colombia', 'uruguay', 'chile', 'ecuador', 'paraguay', 'peru', 'bolivia', 'venezuela'];
const UEFA_IDX_SET = new Set(UEFA_COUNTRY_IDS.map((id) => WORLD_COUNTRY_IDX.get(id)).filter((v) => v != null));
const CONMEBOL_IDX_SET = new Set(CONMEBOL_COUNTRY_IDS.map((id) => WORLD_COUNTRY_IDX.get(id)).filter((v) => v != null));

function knockoutStageName(teamCount) {
  const names = { 64: '1/32 финала', 32: '1/16 финала', 16: '1/8 финала', 8: '1/4 финала', 4: '1/2 финала', 2: 'Финал' };
  return names[teamCount] || 'Раунд';
}

/** Клубы для еврокубков: по 2 сильнейших клуба из высшего дивизиона каждой страны. */
function intlLeagueTeamOrder(leagueId) {
  const lg = WORLD_LEAGUE_BY_ID.get(leagueId);
  if (!lg) return [];
  const wl = S && S.world && S.world.leagues ? S.world.leagues[leagueId] : null;
  if (wl && wl.round > 0) return sortedWorldTable(leagueId).map((r) => r.id);
  if (leagueId === playerWorldLeagueId() && S && S.season) {
    const table = sortedTable();
    if (table.some((c) => c.played > 0)) return table.map((c) => c.id);
  }
  return lg.clubIds.slice().sort((a, b) => clubRating(b) - clubRating(a) || a.localeCompare(b));
}

function buildIntlClubPool(countryIdxs) {
  const pool = [];
  const myId = myClubId();
  for (const cidx of countryIdxs) {
    const order = COUNTRY_LEAGUE_IDS_LOW_TO_HIGH[cidx] || [];
    const topId = order[order.length - 1];
    if (!topId) continue;
    intlLeagueTeamOrder(topId).filter((id) => id !== myId).slice(0, 2).forEach((id, i) => {
      pool.push({ id, score: clubRating(id) + (i === 0 ? 2 : 0) });
    });
  }
  pool.sort((a, b) => b.score - a.score || clubRating(b.id) - clubRating(a.id) || a.id.localeCompare(b.id));
  const out = [];
  for (const entry of pool) if (!out.includes(entry.id)) out.push(entry.id);
  return out;
}

function createIntlClubTournament(id, name, region, teamIds) {
  const seeded = teamIds.slice().sort((a, b) => clubRating(b) - clubRating(a) || a.localeCompare(b));
  const pairs = [];
  for (let i = 0; i < Math.floor(seeded.length / 2); i++) {
    pairs.push({ home: seeded[i], away: seeded[seeded.length - 1 - i], hs: null, as: null, pensH: null, pensA: null, winner: null, played: false });
  }
  return {
    id, name, region, teams: seeded,
    rounds: [{ name: knockoutStageName(seeded.length), pairs, done: false }],
    roundsDone: 0, totalRounds: Math.max(1, Math.round(Math.log2(seeded.length))),
    winner: null, runnerUp: null,
  };
}

function initInternationalCompetitions() {
  if (!S || !S.world) return;
  const uefa = buildIntlClubPool(Array.from(UEFA_IDX_SET));
  const conmebol = buildIntlClubPool(Array.from(CONMEBOL_IDX_SET));
  const comps = {};
  if (uefa.length >= 16) {
    comps.ucl = createIntlClubTournament('ucl', 'Лига чемпионов', 'UEFA', uefa.slice(0, 16));
    if (uefa.length >= 48) {
      comps.uel = createIntlClubTournament('uel', 'Лига Европы', 'UEFA', uefa.slice(16, 32));
      comps.uecl = createIntlClubTournament('uecl', 'Лига конференций', 'UEFA', uefa.slice(32, 48));
    }
  }
  if (conmebol.length >= 16) comps.libertadores = createIntlClubTournament('libertadores', 'Копа Либертадорес', 'CONMEBOL', conmebol.slice(0, 16));
  S.world.intl = comps;
}

function simulateIntlRound(comp) {
  if (!comp || comp.winner) return;
  const rd = comp.rounds[comp.roundsDone];
  if (!rd) return;
  for (const pair of rd.pairs) {
    if (pair.played) continue;
    const r = simWorldMatch(pair.home, pair.away);
    pair.hs = r.hs; pair.as = r.as;
    if (r.hs === r.as) {
      const pen = worldPenaltyShootout(pair.home, pair.away);
      pair.pensH = pen.pensH; pair.pensA = pen.pensA; pair.winner = pen.winner;
    } else {
      pair.winner = r.hs > r.as ? pair.home : pair.away;
    }
    pair.played = true;
  }
  rd.done = true;
  comp.roundsDone++;
  const winners = rd.pairs.map((p) => p.winner);
  if (winners.length === 1) {
    comp.winner = winners[0];
    const fp = rd.pairs[0];
    comp.runnerUp = fp ? (fp.home === comp.winner ? fp.away : fp.home) : null;
    return;
  }
  const nextPairs = [];
  for (let i = 0; i < winners.length; i += 2) {
    nextPairs.push({ home: winners[i], away: winners[i + 1], hs: null, as: null, pensH: null, pensA: null, winner: null, played: false });
  }
  comp.rounds.push({ name: knockoutStageName(winners.length), pairs: nextPairs, done: false });
}

function syncInternationalCompetitions(ratio, forceComplete) {
  if (!S || !S.world) return;
  if (!S.world.intl) initInternationalCompetitions();
  const r = forceComplete ? 1 : Math.min(1, Math.max(0, ratio || 0));
  for (const comp of Object.values(S.world.intl || {})) {
    const target = forceComplete ? comp.totalRounds : Math.min(comp.totalRounds, Math.floor(r * comp.totalRounds + 1e-9));
    let guard = 0;
    while (comp.roundsDone < target && !comp.winner && guard++ < 12) simulateIntlRound(comp);
  }
}

/** Евро — в среднем раз в 2,5 года: интервалы 2 и 3 сезона чередуются (2028, 2030, 2033, 2035...). */
function isWorldCupYear(year) {
  return year >= 2026 && ((year - 2026) % 4 === 0);
}

function isEuroYear(year) {
  if (year < 2028) return false;
  const d = year - 2028;
  return (d % 5 === 0) || (d % 5 === 2);
}

function nationRating(countryIdx) {
  const state = countryStateFor(countryIdx);
  const topIds = (state.leagues[state.leagues.length - 1] || []);
  const ratings = topIds.map((id) => clubRating(id)).sort((a, b) => b - a).slice(0, 11);
  let base = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 50;
  if (S && S.player && playerNationIdx() === countryIdx) {
    const ovr = Number(S.player.ovr) || 55;
    base += Math.max(0, ovr - base) * 0.55;
  }
  return clamp(round1(base), 35, 95);
}

function simNationalMatch(homeIdx, awayIdx) {
  const hp = nationRating(homeIdx) + rnd(-2.5, 2.5);
  const ap = nationRating(awayIdx) + rnd(-2.5, 2.5);
  const lh = clamp(1.30 * (hp / Math.max(1, ap)) * 1.08, 0.25, 3.6);
  const la = clamp(1.30 * (ap / Math.max(1, hp)) * 0.95, 0.25, 3.6);
  return { hs: poisson(lh), as: poisson(la) };
}

function nationalPenaltyShootout(homeIdx, awayIdx) {
  const hr = nationRating(homeIdx) + rnd(-2, 2);
  const ar = nationRating(awayIdx) + rnd(-2, 2);
  const pH = 0.5 + clamp((hr - ar) * 0.012, -0.2, 0.2);
  const winner = Math.random() < pH ? homeIdx : awayIdx;
  let hp = 0, ap = 0;
  for (let i = 0; i < 5; i++) {
    if (Math.random() < 0.76) hp++;
    if (Math.random() < 0.74) ap++;
  }
  if (winner === homeIdx && hp <= ap) hp = ap + 1;
  if (winner === awayIdx && ap <= hp) ap = hp + 1;
  return { winner, pensH: hp, pensA: ap };
}

function newNationalPair(home, away) {
  return { home, away, hs: null, as: null, pensH: null, pensA: null, winner: null, played: false };
}

function createNationalTournament(id, name, teamIdxs) {
  const seeded = teamIdxs.slice().sort((a, b) => nationRating(b) - nationRating(a) || a - b);
  const pairs = [];
  for (let i = 0; i < Math.floor(seeded.length / 2); i++) pairs.push(newNationalPair(seeded[i], seeded[seeded.length - 1 - i]));
  return {
    id, name, teams: seeded, rounds: [{ name: knockoutStageName(seeded.length), pairs, done: false }],
    roundsDone: 0, totalRounds: Math.max(1, Math.round(Math.log2(seeded.length))),
    winner: null, runnerUp: null, playerIn: false,
  };
}

function simulateNationalPair(pair) {
  if (!pair || pair.played) return;
  const r = simNationalMatch(pair.home, pair.away);
  pair.hs = r.hs; pair.as = r.as;
  if (r.hs === r.as) {
    const pen = nationalPenaltyShootout(pair.home, pair.away);
    pair.pensH = pen.pensH; pair.pensA = pen.pensA; pair.winner = pen.winner;
  } else {
    pair.winner = r.hs > r.as ? pair.home : pair.away;
  }
  pair.played = true;
}

function completeNationalRound(tour, roundIdx) {
  const rd = tour.rounds[roundIdx];
  if (!rd) return;
  for (const pair of rd.pairs) if (!pair.played) simulateNationalPair(pair);
  rd.done = true;
  tour.roundsDone = Math.max(tour.roundsDone, roundIdx + 1);
  const winners = rd.pairs.map((p) => p.winner);
  if (winners.length === 1) {
    tour.winner = winners[0];
    const fp = rd.pairs[0];
    tour.runnerUp = fp ? (fp.home === tour.winner ? fp.away : fp.home) : null;
    return;
  }
  if (tour.rounds.length <= roundIdx + 1) {
    const pairs = [];
    for (let i = 0; i < winners.length; i += 2) pairs.push(newNationalPair(winners[i], winners[i + 1]));
    tour.rounds.push({ name: knockoutStageName(winners.length), pairs, done: false });
  }
}

function simulateNationalTournamentToEnd(tour) {
  let guard = 0;
  while (tour && !tour.winner && guard++ < 10) {
    const idx = tour.rounds.findIndex((rd) => !rd.done);
    if (idx < 0) break;
    completeNationalRound(tour, idx);
  }
}

function pickNationalParticipants(compId) {
  const pool = compId === 'euro' ? Array.from(UEFA_IDX_SET) : WORLD_COUNTRIES.map((c) => c.idx);
  const size = compId === 'euro' ? 16 : 32;
  const sorted = pool.slice().sort((a, b) => nationRating(b) - nationRating(a) || a - b);
  const selected = sorted.slice(0, size);
  if (S && S.player && S.player.ovr >= NT_THRESHOLD) {
    const nat = playerNationIdx();
    const allowed = compId !== 'euro' || UEFA_IDX_SET.has(nat);
    if (allowed && !selected.includes(nat)) {
      if (selected.length >= size) selected[selected.length - 1] = nat;
      else selected.push(nat);
    }
  }
  return selected;
}

function appendNationalPlayerEvent(tour, roundIdx) {
  if (!S || !S.season || !tour) return;
  const rd = tour.rounds[roundIdx];
  if (!rd) return;
  const nat = playerNationIdx();
  const pairIdx = rd.pairs.findIndex((p) => !p.played && (p.home === nat || p.away === nat));
  if (pairIdx < 0) return;
  const pair = rd.pairs[pairIdx];
  const oppIdx = pair.home === nat ? pair.away : pair.home;
  const exists = S.season.events.some((e) => e.type === 'nt' && e.tournament === tour.id && e.round === roundIdx && e.pairIdx === pairIdx);
  if (exists) return;
  S.season.events.push({
    type: 'nt', tournament: tour.id, tournamentName: tour.name, round: roundIdx, pairIdx,
    stageName: rd.name, oppIdx, oppName: nationName(oppIdx), label: `${tour.name} · ${rd.name}`,
  });
}

function initNationalSeason() {
  if (!S || !S.world) return;
  const year = S.year;
  const active = [];
  if (isWorldCupYear(year)) active.push('worldcup');
  if (isEuroYear(year)) active.push('euro');
  const comps = {};
  const nat = playerNationIdx();
  for (const id of active) {
    const name = id === 'worldcup' ? 'Чемпионат мира' : 'Чемпионат Европы';
    const teams = pickNationalParticipants(id);
    const tour = createNationalTournament(id, name, teams);
    tour.year = year;
    tour.playerIn = S.phase === 'season' && S.player.ovr >= NT_THRESHOLD && teams.includes(nat);
    comps[id] = tour;
    if (!tour.playerIn) simulateNationalTournamentToEnd(tour);
  }
  S.world.nationals = { season: S.seasonNumber, year, comps };
  for (const id of active) {
    if (comps[id] && comps[id].playerIn) appendNationalPlayerEvent(comps[id], 0);
  }
}

function nationalEventInfo(ev) {
  const myNat = playerNationIdx();
  if (ev && ev.oppIdx != null) {
    return {
      name: ev.oppName || nationName(ev.oppIdx), rating: nationRating(ev.oppIdx),
      label: ev.label || `${ev.tournamentName || 'Сборная'}${ev.stageName ? ' · ' + ev.stageName : ''}`,
    };
  }
  const name = (S && S.season && S.season.ntOpponents && S.season.ntOpponents[ev.idx]) || 'соперник';
  const idx = S && S.season && S.season.ntOpponentIdxs ? S.season.ntOpponentIdxs[ev.idx] : null;
  return { name, rating: idx != null ? nationRating(idx) : 76, label: `Сборная ${nationName(myNat)} · товарищеский матч` };
}

function resolveNationalPlayerMatch(ev, m) {
  if (!ev || !ev.tournament || !S.world || !S.world.nationals) return;
  const tour = S.world.nationals.comps && S.world.nationals.comps[ev.tournament];
  if (!tour) return;
  const rd = tour.rounds[ev.round];
  if (!rd) return;
  const pair = rd.pairs[ev.pairIdx];
  if (!pair) return;
  const nat = playerNationIdx();
  const playerHome = pair.home === nat;
  const myG = m.homeScore, oppG = m.awayScore;
  pair.hs = playerHome ? myG : oppG;
  pair.as = playerHome ? oppG : myG;
  if (pair.hs === pair.as) {
    const pen = nationalPenaltyShootout(pair.home, pair.away);
    pair.pensH = pen.pensH; pair.pensA = pen.pensA; pair.winner = pen.winner;
    m.pens = { pensH: playerHome ? pen.pensH : pen.pensA, pensA: playerHome ? pen.pensA : pen.pensH };
  } else {
    pair.winner = pair.hs > pair.as ? pair.home : pair.away;
    m.pens = null;
  }
  pair.played = true;
  const advanced = pair.winner === nat;
  completeNationalRound(tour, ev.round);
  m.won = advanced;
  m.drew = false;
  if (advanced && !tour.winner) appendNationalPlayerEvent(tour, ev.round + 1);
  else if (!advanced) simulateNationalTournamentToEnd(tour);
}

/** Пропуск матча сборной (травма): результат матча определяет симуляция турнира. */
function skipNationalTournamentEvent(ev) {
  if (!ev || !ev.tournament || !S.world || !S.world.nationals) return;
  const tour = S.world.nationals.comps && S.world.nationals.comps[ev.tournament];
  if (!tour) return;
  const rd = tour.rounds[ev.round];
  if (!rd) return;
  const pair = rd.pairs[ev.pairIdx];
  if (!pair) {
    completeNationalRound(tour, ev.round);
    simulateNationalTournamentToEnd(tour);
    return;
  }
  const nat = playerNationIdx();
  if (!pair.played) simulateNationalPair(pair);
  const playerHome = pair.home === nat;
  const myG = playerHome ? pair.hs : pair.as;
  const oppG = playerHome ? pair.as : pair.hs;
  const advanced = pair.winner === nat;
  const drawn = pair.hs === pair.as;
  ev.result = {
    skipped: true, nt: true, hs: myG, as: oppG, win: advanced, draw: false,
    oppName: ev.oppName || nationName(ev.oppIdx), isHome: playerHome,
    pensH: drawn ? (playerHome ? pair.pensH : pair.pensA) : null,
    pensA: drawn ? (playerHome ? pair.pensA : pair.pensH) : null,
  };
  completeNationalRound(tour, ev.round);
  if (advanced && !tour.winner) appendNationalPlayerEvent(tour, ev.round + 1);
  else if (!advanced) simulateNationalTournamentToEnd(tour);
}

function ensureNationalTournamentsComplete() {
  if (!S || !S.world || !S.world.nationals) return;
  for (const tour of Object.values(S.world.nationals.comps || {})) {
    if (!tour.winner) simulateNationalTournamentToEnd(tour);
  }
}

function collectSeasonWinners(table) {
  const winners = [];
  const t = table || sortedTable();
  if (t[0]) winners.push({ group: 'Ваш клуб и лига', comp: 'Чемпионат', title: S.season.leagueName, winner: t[0].name, detail: `${t[0].pts} очк.` });
  if (S.season.cup && S.season.cup.champion) {
    const c = clubInfo(S.season.cup.champion);
    winners.push({ group: 'Ваш клуб и лига', comp: 'Кубок страны', title: 'Кубок страны', winner: c ? c.name : '—', detail: '' });
  }
  const intl = S.world && S.world.intl ? S.world.intl : {};
  for (const id of ['ucl', 'uel', 'uecl', 'libertadores']) {
    const comp = intl[id];
    if (!comp || !comp.winner) continue;
    const w = clubInfo(comp.winner);
    const r = comp.runnerUp != null ? clubInfo(comp.runnerUp) : null;
    winners.push({ group: 'Международные клубные турниры', comp: comp.name, title: comp.name, winner: w ? w.name : '—', detail: r ? `финалист: ${r.name}` : '' });
  }
  const nat = S.world && S.world.nationals && S.world.nationals.comps ? S.world.nationals.comps : {};
  for (const id of ['worldcup', 'euro']) {
    const tour = nat[id];
    if (!tour || tour.winner == null) continue;
    winners.push({
      group: 'Турниры сборных', comp: tour.name, title: `${tour.name} ${tour.year || ''}`.trim(),
      winner: nationName(tour.winner), detail: tour.runnerUp != null ? `финалист: ${nationName(tour.runnerUp)}` : '',
    });
  }
  return winners;
}

/* =====================================================================
   Часть 2: игровые системы — старт карьеры, развитие, сезоны, трансферы.
   ===================================================================== */

let ENTERED = false;
let NAME_INPUT = 'Алексей Смирнов';
let SELECTED_POS = 'ST';
let SELECTED_STYLE = 'ST_poacher';
let SELECTED_DIFFICULTY = 'normal';
let SELECTED_COUNTRY = 0;
let SELECTED_NATION = null;
let SELECTED_LEAGUE = 0;
let SELECTED_CLUB = null;

function playerNationIdx() {
  if (S && S.player && typeof S.player.nationIdx === 'number' && WORLD_COUNTRIES[S.player.nationIdx]) return S.player.nationIdx;
  return DEFAULT_NATION_IDX;
}

function nationName(idx) {
  const c = WORLD_COUNTRIES[idx];
  return c ? c.name : 'Россия';
}

function selectedNationIdx() {
  const fallback = clamp(Number(SELECTED_COUNTRY) || 0, 0, Math.max(0, WORLD_COUNTRIES.length - 1));
  return SELECTED_NATION == null ? fallback : clamp(Number(SELECTED_NATION) || 0, 0, Math.max(0, WORLD_COUNTRIES.length - 1));
}

function difficultyMod() {
  return difficultyOf((S && S.difficulty) || SELECTED_DIFFICULTY || 'normal');
}

function starterClubs(ids) {
  return ids.map((id) => clubInfo(id)).filter(Boolean)
    .sort((a, b) => a.rating - b.rating || a.city.localeCompare(b.city, 'ru') || a.name.localeCompare(b.name, 'ru'))
    .slice(0, 3);
}

function ensureStartSelection() {
  if (!WORLD_COUNTRIES.length) return { cs: null, ids: [], starterClubs: [], club: null };
  SELECTED_COUNTRY = clamp(SELECTED_COUNTRY, 0, WORLD_COUNTRIES.length - 1);
  const cs = countryStateFor(SELECTED_COUNTRY);
  SELECTED_LEAGUE = clamp(SELECTED_LEAGUE, 0, Math.max(0, cs.leagues.length - 1));
  const ids = cs.leagues[SELECTED_LEAGUE] || [];
  const starter = starterClubs(ids);
  if (!SELECTED_CLUB || !starter.some((c) => c.id === SELECTED_CLUB)) {
    SELECTED_CLUB = starter.length ? starter[0].id : null;
  }
  return { cs, ids, starterClubs: starter, club: clubInfo(SELECTED_CLUB) };
}

/* ---------- 2.1. Новости ---------- */

function addNews(text, type) {
  if (!S) return;
  S.news.unshift({ text: String(text), type: type || 'info', season: S.seasonNumber });
  if (S.news.length > 40) S.news.length = 40;
}

/* ---------- 2.2. Старт карьеры ---------- */

function startCareer(clubId, name, pos, style) {
  const c = clubInfo(clubId);
  if (!c) return;
  const nm = String(name || '').trim() || 'Алексей Смирнов';
  const p0 = POSITIONS[pos] ? pos : (POSITION_ALIASES[pos] || 'ST');
  const st0 = resolveStyleForPos(p0, style);
  const diff0 = difficultyOf(SELECTED_DIFFICULTY);
  const baseAttrs = { pace: 57, shooting: 55, passing: 55, dribbling: 56, defending: 54, physical: 55 };
  const attrs = {};
  for (const k of ATTR_KEYS) attrs[k] = clamp(Math.round(baseAttrs[k] + rnd(-3, 3)), 42, 68);
  const group0 = posInfo(p0).group;
  if (group0 === 'GK') { attrs.defending += 8; attrs.physical += 4; attrs.passing += 1; attrs.shooting -= 8; attrs.dribbling -= 3; attrs.pace -= 2; }
  else if (group0 === 'DEF') { attrs.defending += 5; attrs.physical += 3; attrs.shooting -= 4; attrs.dribbling -= 2; }
  else if (group0 === 'MID') { attrs.passing += 3; attrs.dribbling += 2; attrs.defending += 1; }
  else if (group0 === 'FWD') { attrs.shooting += 5; attrs.dribbling += 2; attrs.pace += 2; attrs.defending -= 5; }
  for (const k of ATTR_KEYS) attrs[k] = clamp(attrs[k], 30, 80);
  const ovr = computeOvr(attrs, p0);
  const pot = clamp(rndInt(76, 93), ovr + 10, 97);
  const ci = c.countryIdx;
  const nationIdx = selectedNationIdx();
  const nation = WORLD_COUNTRIES[nationIdx] || WORLD_COUNTRIES[DEFAULT_NATION_IDX] || { name: 'Россия' };
  const cs = countryStateFor(ci);
  const leagues = cs.leagues.map((a) => a.slice());
  const leagueNames = cs.leagueNames.slice();
  const clubRatings = { ...cs.clubRatings };
  const gameTier = Math.max(0, leagues.findIndex((ids) => ids.includes(clubId)));
  const salary0 = salaryFor(ovr, gameTier);

  S = {
    v: 2,
    difficulty: diff0.id,
    country: { id: cs.countryId, name: cs.countryName, idx: ci },
    player: {
      name: nm, pos: p0, style: st0, age: START_AGE, ovr, pot, attrs,
      nationIdx, nationName: nation.name,
      form: 82, fitness: 100, injury: 0,
      clubId, salary: salary0,
      contract: {
        clubId, startSeason: 1, length: 2, endSeason: 2, salary: salary0, bonus: 0,
        goalBonus: Math.round(Math.max(0.02, salary0 * 0.02) * 100) / 100,
        releaseClause: round1(Math.max(1, salary0 * 3)), signedSeason: 1,
      },
      level: 1, xp: 0, sp: 0, xpTotal: 0, trainingWeek: null, lastTraining: null,
      seasonStats: { apps: 0, goals: 0, assists: 0, motm: 0, ratingSum: 0, ratingCount: 0 },
      career: { apps: 0, goals: 0, assists: 0, motm: 0, ratingSum: 0, ratingCount: 0, seasons: 0, earnings: 0 },
      nt: { caps: 0, goals: 0 },
      trophies: { league: 0, cup: 0, boot: 0, mvp: 0 },
    },
    seasonNumber: 1,
    year: 2026,
    leagues, leagueNames, clubRatings,
    season: null,
    news: [], offers: [], lastSummary: null, freeAgent: false, transferRequested: false,
    history: [], honours: [],
    phase: 'season',
  };
  S.season = buildSeason();
  initWorldState(false);
  addNews(`Вы начинаете карьеру в «${c.name}» (${cs.leagueNames[gameTier]}, ${cs.countryName}). Возраст — ${START_AGE} лет, потенциал — ${pot}. Гражданство — ${nation.name}. Сложность — «${diff0.name}».`, 'season');
  addNews(`Впереди ${S.season.schedule.length} туров чемпионата и Кубок страны. Удачи!`, 'club');
  ENTERED = true;
  VIEW = 'home';
  save();
  soundWhistle();
  render();
}

/* ---------- 2.3. Развитие в духе FIFA 23 ---------- */

function xpNeedForLevel(level) {
  return 120 + (clamp(Math.round(level) || 1, 1, LEVEL_CAP) - 1) * 45;
}

function growthWeightedAttr() {
  const p = S.player;
  const pw = posInfo(p.pos).weights;
  const sw = styleInfo(p.style).growth || {};
  const weights = {};
  let total = 0;
  for (const k of ATTR_KEYS) {
    weights[k] = (pw[k] || 0) * 0.5 + (sw[k] || 0) * 0.5;
    total += weights[k];
  }
  let r = Math.random() * total;
  for (const k of ATTR_KEYS) {
    r -= weights[k];
    if (r < 0) return k;
  }
  return 'physical';
}

/** Начисляет XP; каждый уровень даёт 1 очко навыков. */
function grantXp(amount) {
  const p = S.player;
  const raw = Math.max(0, Math.round(Number(amount) || 0));
  const gained = Math.round(raw * difficultyMod().xp);
  if (!gained) return { amount: 0, levels: 0, level: p.level || 1, xp: p.xp || 0 };
  p.xpTotal = (p.xpTotal || 0) + gained;
  if ((p.level || 1) >= LEVEL_CAP) {
    p.xp = 0;
    return { amount: gained, levels: 0, level: p.level, xp: 0 };
  }
  p.xp = (p.xp || 0) + gained;
  let levels = 0;
  while (p.level < LEVEL_CAP) {
    const need = xpNeedForLevel(p.level);
    if (p.xp < need) break;
    p.xp -= need;
    p.level++;
    p.sp = (p.sp || 0) + 1;
    levels++;
  }
  if (p.level >= LEVEL_CAP) p.xp = 0;
  if (levels > 0) addNews(`Новый уровень — ${p.level}! Получено очков навыков: ${levels}.`, 'dev');
  return { amount: gained, levels, level: p.level, xp: p.xp };
}

/** Тратит очко навыков на +1 к выбранному атрибуту. */
function upgradeAttribute(key) {
  const p = S.player;
  if (!ATTR_LABEL[key]) return { ok: false, reason: 'Неизвестный атрибут' };
  if ((p.sp || 0) < 1) return { ok: false, reason: 'Нет очков навыков' };
  if ((p.attrs[key] || 0) >= 99) return { ok: false, reason: 'Атрибут уже максимальный' };
  if (p.ovr >= p.pot) return { ok: false, reason: 'Достигнут потенциал' };
  const before = p.ovr;
  p.sp -= 1;
  p.attrs[key] = Math.min(99, (p.attrs[key] || 0) + 1);
  refreshOvr();
  if (before < NT_THRESHOLD && p.ovr >= NT_THRESHOLD) addNews(`Вызов в сборную! ${p.name} может сыграть за ${nationName(playerNationIdx())} в этом сезоне.`, 'trophy');
  return { ok: true, key, value: p.attrs[key], ovrBefore: before, ovrAfter: p.ovr };
}

/** XP за матч: участие, результат, голы/пасы, оценка, решения и сила соперника. */
function matchXpFor(m) {
  let xp = 22;
  if (m.won) xp += 16; else if (m.drew) xp += 8;
  xp += (m.myGoals || 0) * 20 + (m.myAssists || 0) * 14;
  if (m.rating >= 7) xp += 12;
  if (m.rating >= 8) xp += 16;
  if (m.motm) xp += 18;
  xp += (m.decisionCount || 0) * 5;
  if (m.type === 'cup') xp += 5;
  if (m.type === 'nt') xp += 10;
  const myId = myClubId();
  if (m.type !== 'nt' && myId && m.oppRating) {
    const diff = Math.max(0, (m.oppRating || 70) - clubRating(myId));
    xp += Math.min(18, Math.round(diff * 0.35));
  }
  return clamp(Math.round(xp), 15, 190);
}

const TRAINING_DRILLS = [
  { id: 'attack', name: 'Удары и завершение', hint: 'Удар • Дриблинг', attrs: ['shooting', 'dribbling'], xp: 24, form: 4 },
  { id: 'passing', name: 'Пас и контроль', hint: 'Пас • Дриблинг', attrs: ['passing', 'dribbling'], xp: 22, form: 3 },
  { id: 'defending', name: 'Оборона и физика', hint: 'Защита • Физика', attrs: ['defending', 'physical'], xp: 22, form: 3 },
];

/** Одна тренировка в неделю: даёт XP и немного формы. */
function doTraining(drillId) {
  const drill = TRAINING_DRILLS.find((d) => d.id === drillId);
  if (!drill) return { ok: false };
  const p = S.player;
  const weekKey = `${S.seasonNumber}:${S.season.eventIndex}`;
  if (p.trainingWeek === weekKey) {
    toast('Тренировка на этой неделе уже выполнена', 'err');
    return { ok: false };
  }
  const avg = drill.attrs.reduce((sum, k) => sum + (p.attrs[k] || 50), 0) / drill.attrs.length;
  const quality = clamp((avg - 45) / 50, 0, 1);
  const xp = Math.round(drill.xp * (0.85 + quality * 0.35) * difficultyMod().training);
  const info = grantXp(xp);
  p.trainingWeek = weekKey;
  p.lastTraining = { drill: drill.name, xp: info.amount, week: weekKey, levels: info.levels };
  p.form = clamp(p.form + drill.form, 50, 100);
  addNews(`Тренировка «${drill.name}»: +${info.amount} XP${info.levels ? ', новый уровень!' : ''}.`, 'dev');
  save();
  return { ok: true, xp: info.amount, levels: info.levels };
}

/* ---------- 2.4. Контракты и трансферы в духе FC 24 ---------- */

function playerMarketValue() {
  const p = S.player;
  const ageK = p.age <= 23 ? 1.25 : p.age <= 28 ? 1.1 : p.age <= 32 ? 0.8 : 0.45;
  const potK = 1 + Math.max(0, (p.pot - p.ovr)) * 0.012;
  const base = Math.pow(Math.max(10, p.ovr - 40), 1.6) * 0.11;
  const difficultyK = difficultyMod().salary;
  let contractK = 0.25;
  if (p.contract) {
    const yearsLeft = Math.max(1, p.contract.endSeason - S.seasonNumber + 1);
    contractK = clamp(0.45 + yearsLeft * 0.2, 0.45, 1.2);
  }
  const clubK = clamp((clubRating(p.clubId) || 70) / 80, 0.45, 1.25);
  return round1(clamp(base * difficultyK * ageK * potK * contractK * clubK, 0.4, 250));
}

function contractYearsLeft() {
  const c = S.player && S.player.contract;
  if (!c) return 0;
  return Math.max(0, c.endSeason - S.seasonNumber + 1);
}

/** Пределы клуба по контракту и стартовое предложение. */
function contractLimitsFor(clubId, tier, kind) {
  const p = S.player;
  const rating = clubRating(clubId);
  let baseSalary = salaryFor(p.ovr, tier);
  if (kind === 'renew' && p.salary) baseSalary = Math.max(baseSalary, p.salary);
  const strengthK = clamp(0.9 + (rating - p.ovr) * 0.006, 0.85, 1.15);
  const maxSalary = round1(Math.max(0.5, baseSalary * strengthK * (kind === 'free' ? 1.15 : 1.0) * rnd(1.12, 1.28)));
  const salary = round1(maxSalary * (kind === 'renew' ? rnd(0.86, 0.95) : rnd(0.82, 0.93)));
  const maxLength = clamp(2 + Math.floor(clamp(p.ovr - 55, 0, 30) / 12) + (kind === 'renew' ? 0 : rndInt(0, 1)), 2, 5);
  const length = clamp(kind === 'renew' ? Math.max(1, maxLength - rndInt(0, 1)) : rndInt(2, maxLength), 1, maxLength);
  const maxBonus = round1(Math.max(0.1, salary * (kind === 'free' ? 0.35 : 0.22)));
  const bonus = round1(maxBonus * rnd(0.45, 0.7));
  const goalBonus = Math.round(Math.max(0.02, salary * rnd(0.015, 0.03)) * 100) / 100;
  const market = playerMarketValue();
  const minClause = round1(Math.max(market * 1.5, salary * 2.5));
  const maxClause = round1(Math.max(minClause * 1.8, market * 2.8));
  const releaseClause = round1(clamp(kind === 'renew' ? Math.max(market * 1.8, minClause) : maxClause * rnd(0.85, 1.0), minClause, maxClause));
  return { salary, maxSalary, length, maxLength, bonus, maxBonus, goalBonus, releaseClause, minClause, maxClause };
}

function findOffer(id) {
  if (!S || !Array.isArray(S.offers)) return null;
  return S.offers.find((o) => o.id === id || o.clubId === id) || null;
}

function generateOffers() {
  if (!S || !S.player) return [];
  const p = S.player;
  const freeAgent = !!S.freeAgent || !p.contract;
  const myCurrentId = p.clubId;
  const myTierNow = clubTier(myCurrentId);
  const offers = [];
  let seq = 0;
  const addOffer = (clubId, tier, kind, fee, isRelease) => {
    const lim = contractLimitsFor(clubId, tier, kind);
    offers.push({
      id: `o${S.seasonNumber}-${++seq}`, kind, clubId, tier, rating: clubRating(clubId),
      fee: fee || 0, isRelease: !!isRelease, ...lim, roundsLeft: 3, status: 'open',
    });
  };
  if (myCurrentId && clubInfo(myCurrentId) && (freeAgent || !S.transferRequested)) {
    addOffer(myCurrentId, myTierNow, 'renew', 0, false);
  }
  const baseCount = p.ovr >= 80 ? 4 : p.ovr >= 72 ? 3 : p.ovr >= 64 ? 2 : 1;
  const count = baseCount + (S.transferRequested ? 1 : 0) + (freeAgent ? 1 : 0);
  const minR = p.ovr - (freeAgent ? 10 : S.transferRequested ? 9 : 7);
  const maxR = p.ovr + (freeAgent ? 10 : S.transferRequested ? 14 : 12);
  const cands = [];
  for (let t = 0; t < S.leagues.length; t++) {
    for (const id of S.leagues[t]) {
      if (id === myCurrentId) continue;
      const r = clubRating(id);
      if (r < minR || r > maxR) continue;
      cands.push({ clubId: id, tier: t, rating: r, dist: Math.abs(t - myTierNow) });
    }
  }
  cands.sort((a, b) => a.dist - b.dist || b.rating - a.rating);
  const pool = shuffle(cands.slice(0, Math.min(cands.length, Math.max(count * 2, 6)))).slice(0, count);
  for (const c of pool) {
    let fee = 0, isRelease = false;
    if (!freeAgent) {
      const value = playerMarketValue();
      const clause = p.contract && p.contract.releaseClause > 0 ? p.contract.releaseClause : 0;
      const rawFee = round1(value * rnd(0.85, 1.25));
      if (clause > 0 && (rawFee >= clause || Math.random() < 0.35)) { fee = clause; isRelease = true; }
      else fee = rawFee;
    }
    addOffer(c.clubId, c.tier, freeAgent ? 'free' : 'transfer', fee, isRelease);
  }
  return offers;
}

function signContract(offer) {
  const p = S.player;
  const startSeason = S.seasonNumber + 1;
  p.clubId = offer.clubId;
  p.salary = offer.salary;
  p.contract = {
    clubId: offer.clubId, startSeason, length: offer.length, endSeason: startSeason + offer.length - 1,
    salary: offer.salary, bonus: offer.bonus, goalBonus: offer.goalBonus,
    releaseClause: offer.releaseClause, signedSeason: startSeason,
  };
  p.career.earnings = round1((p.career.earnings || 0) + (offer.bonus || 0));
  S.freeAgent = false;
  S.transferRequested = false;
}

function creditGoalBonus() {
  const p = S.player;
  if (p.contract && p.contract.goalBonus > 0) {
    p.career.earnings = Math.round(((p.career.earnings || 0) + p.contract.goalBonus) * 100) / 100;
  }
}

function acceptOffer(offerId) {
  const offer = findOffer(offerId);
  if (!offer) return;
  const c = clubInfo(offer.clubId);
  if (!c) return;
  const old = myClub();
  const oldName = old ? old.name : 'Свободный агент';
  const wasFree = !!S.freeAgent || offer.kind === 'free';
  signContract(offer);
  let msg;
  if (offer.kind === 'renew') {
    msg = `Новый контракт с «${c.name}»: ${offer.length} сез., ${fmtM(offer.salary)}/сезон, подъёмные ${fmtM(offer.bonus)}.`;
  } else if (wasFree) {
    msg = `Свободный агент подписал контракт с «${c.name}»: ${offer.length} сез., ${fmtM(offer.salary)}/сезон.`;
  } else {
    msg = `Трансфер! Вы переходите из «${oldName}» в «${c.name}» за ${fmtM(offer.fee)}. Контракт: ${offer.length} сез., ${fmtM(offer.salary)}/сезон.`;
  }
  addNews(msg, 'transfer');
  if (S.lastSummary) {
    S.lastSummary.transferTo = c.name;
    S.lastSummary.transferKind = offer.kind;
    S.lastSummary.transferFee = offer.fee;
    S.lastSummary.contractLength = offer.length;
    S.lastSummary.contractSalary = offer.salary;
  }
  S.offers = [];
  NEGOTIATION = null;
  closeModal();
  toast(offer.kind === 'renew' ? 'Контракт продлён!' : `Вы — игрок «${c.name}»!`, 'ok');
  save();
  render();
}

/* ---------- 2.5. Завершение сезона ---------- */

function determineCupResult() {
  const cup = S.season.cup;
  if (cup.champion === myClubId()) return 'winner';
  const inRound = (r) => cup.rounds[r] && cup.rounds[r].pairs.some((p) => p.home === myClubId() || p.away === myClubId());
  if (inRound(2)) return 'final';
  if (inRound(1)) return 'semi';
  return 'quarter';
}

function endSeason() {
  const p = S.player;
  const club = myClub();
  const season = S.season;
  const table = sortedTable();
  ensureWorldState();
  syncWorldProgression(true);
  ensureNationalTournamentsComplete();
  const seasonWinners = collectSeasonWinners(table);
  if (!Array.isArray(S.tournamentHistory)) S.tournamentHistory = [];
  if (!S.tournamentHistory.some((entry) => entry.season === S.seasonNumber)) {
    S.tournamentHistory.unshift({ season: S.seasonNumber, year: S.year, winners: seasonWinners.map((w) => ({ ...w })) });
    S.tournamentHistory = S.tournamentHistory.slice(0, 20);
  }
  const place = table.findIndex((c) => c.id === p.clubId) + 1;
  const cupResult = determineCupResult();
  const sStats = p.seasonStats;
  const avg = sStats.ratingCount ? sStats.ratingSum / sStats.ratingCount : 0;

  // --- награды
  const freshHonours = [];
  if (place === 1) {
    p.trophies.league++;
    freshHonours.push({ title: `Чемпион ${season.leagueName}`, kind: 'trophy' });
  }
  if (cupResult === 'winner') {
    p.trophies.cup++;
    freshHonours.push({ title: 'Обладатель Кубка страны', kind: 'trophy' });
  }
  if (sStats.goals >= 12) {
    p.trophies.boot++;
    freshHonours.push({ title: `Лучший бомбардир ${season.leagueName} (${sStats.goals} голов)`, kind: 'award' });
  }
  if (avg >= 7.6 && sStats.apps >= 10) {
    p.trophies.mvp++;
    freshHonours.push({ title: `Лучший игрок сезона ${season.leagueName}`, kind: 'award' });
  }
  freshHonours.forEach((h) => S.honours.push({ season: S.seasonNumber, title: h.title, kind: h.kind }));

  // --- история и карьерные суммы
  S.history.push({
    season: S.seasonNumber, year: S.year, clubId: club.id, clubName: club.name,
    tier: season.leagueIdx, leagueName: season.leagueName, place,
    apps: sStats.apps, goals: sStats.goals, assists: sStats.assists, avg: round1(avg),
    cupResult, honours: freshHonours.map((h) => h.title),
  });
  p.career.apps += sStats.apps;
  p.career.goals += sStats.goals;
  p.career.assists += sStats.assists;
  p.career.motm += sStats.motm;
  p.career.ratingSum += sStats.ratingSum;
  p.career.ratingCount += sStats.ratingCount;
  p.career.seasons++;

  // --- повышения и понижения между уровнями
  const tierOrder = [];
  for (let t = 0; t < S.leagues.length; t++) {
    if (t === season.leagueIdx) {
      tierOrder.push(table.map((c) => c.id));
    } else {
      const leagueId = (COUNTRY_LEAGUE_IDS_LOW_TO_HIGH[S.country.idx] || [])[t];
      const wtable = leagueId && S.world && S.world.leagues[leagueId] ? sortedWorldTable(leagueId) : [];
      tierOrder.push(wtable.length ? wtable.map((r) => r.id) : [...S.leagues[t]].sort((a, b) => clubRating(b) - clubRating(a)));
    }
  }
  const promoted = [];
  const relegated = [];
  for (let t = 0; t < S.leagues.length - 1; t++) {
    const champ = tierOrder[t][0];
    const loser = tierOrder[t + 1][tierOrder[t + 1].length - 1];
    const arrLow = S.leagues[t];
    const arrHigh = S.leagues[t + 1];
    const iChamp = arrLow.indexOf(champ);
    const iLoser = arrHigh.indexOf(loser);
    if (iChamp >= 0 && iLoser >= 0 && champ !== loser) {
      arrLow[iChamp] = loser;
      arrHigh[iLoser] = champ;
      promoted.push(champ);
      relegated.push(loser);
    }
  }
  const myPromoted = promoted.includes(p.clubId);
  const myRelegated = relegated.includes(p.clubId);
  applyWorldPromotions();

  // --- рейтинги клубов слегка меняются
  for (const id of Object.keys(S.clubRatings)) {
    S.clubRatings[id] = round1(clamp(S.clubRatings[id] + rnd(-1.0, 1.3), 46, 94));
  }

  // --- возраст и прогресс
  p.age++;
  if (p.age <= 23) {
    const grow = clamp(Math.round(rndInt(1, 2) * difficultyMod().growth), 1, 3);
    for (let i = 0; i < grow; i++) {
      const a = growthWeightedAttr();
      p.attrs[a] = Math.min(99, p.attrs[a] + 1);
    }
    refreshOvr();
  } else if (p.age >= 31) {
    const dec = p.age >= 35 ? 2 : 1;
    for (let i = 0; i < dec; i++) {
      const a = pick(p.age >= 33 ? ['pace', 'physical', 'pace'] : ['pace', 'physical']);
      p.attrs[a] = Math.max(30, p.attrs[a] - 1);
    }
    refreshOvr();
  }

  // --- к новому сезону
  p.form = rndInt(72, 92);
  p.fitness = rndInt(88, 100);
  p.injury = 0;

  // --- сводка
  S.lastSummary = {
    season: S.seasonNumber, year: S.year, place, leagueName: season.leagueName, cupResult,
    goals: sStats.goals, assists: sStats.assists, apps: sStats.apps, avg: round1(avg),
    honours: freshHonours.map((h) => h.title), promoted: myPromoted, relegated: myRelegated,
    clubName: club.name || clubInfo(p.clubId).name, tableTop: table.slice(0, 3).map((c) => ({ name: c.name, pts: c.pts })),
    winners: seasonWinners,
  };

  // --- новости
  if (place === 1) addNews(`«${clubInfo(p.clubId).name}» — чемпион ${season.leagueName}! Вы — часть команды-победителя.`, 'trophy');
  else addNews(`Сезон ${S.seasonNumber} завершён: «${clubInfo(p.clubId).name}» — ${place}-е место в ${season.leagueName}.`, 'season');
  if (cupResult === 'winner') addNews('Кубок страны — ваш! Команда выиграла турнир.', 'trophy');
  if (myPromoted) addNews(`«${clubInfo(p.clubId).name}» повысился в классе — в следующем сезоне клуб сыграет в ${leagueNameByTier(clubTier(p.clubId))}.`, 'trophy');
  if (myRelegated) addNews(`«${clubInfo(p.clubId).name}» понизился в классе — в следующем сезоне клуб сыграет в ${leagueNameByTier(clubTier(p.clubId))}.`, 'warn');

  // --- завершение карьеры по возрасту
  if (p.age >= RETIRE_AGE) {
    S.lastSummary.retired = true;
    S.offers = [];
    S.phase = 'retired';
    save();
    render();
    openSeasonWinnersModal();
    return;
  }

  // --- контракт: истечение или продолжение
  const contractExpired = !p.contract || p.contract.endSeason <= S.seasonNumber;
  if (contractExpired) {
    p.contract = null;
    S.freeAgent = true;
    S.transferRequested = false;
    addNews('Срок вашего контракта истёк — вы стали свободным агентом.', 'transfer');
  } else {
    S.freeAgent = false;
  }
  S.lastSummary.contractExpired = contractExpired;
  if (p.career && typeof p.career.earnings !== 'number') p.career.earnings = 0;

  // --- предложения: продление, трансфер или свободное агентство
  S.offers = generateOffers();

  S.phase = 'offseason';
  save();
  VIEW = 'home';
  render();
  openSeasonWinnersModal();
}

/* ---------- 2.6. Новый сезон ---------- */

function startNewSeason() {
  if (!S || S.phase !== 'offseason') return;
  const p = S.player;
  if (S.freeAgent && !S.offers.length) {
    S.offers = generateOffers();
    save();
    toast('Появились новые предложения — выберите клуб', 'ok');
    render();
    return;
  }
  if (S.freeAgent || !p.contract || p.contract.endSeason < S.seasonNumber + 1) {
    toast('Сначала подпишите контракт с клубом', 'err');
    return;
  }
  p.seasonStats = { apps: 0, goals: 0, assists: 0, motm: 0, ratingSum: 0, ratingCount: 0 };
  p.injury = 0;
  S.offers = [];
  S.transferRequested = false;
  closeModal();
  S.seasonNumber++;
  S.year++;
  S.season = buildSeason();
  S.phase = 'season';
  resetWorldSeason();
  S.lastSummary = null;
  const c = myClub();
  addNews(`Сезон ${S.seasonNumber} (${S.year}) стартует: «${c.name}» выступает в ${myLeagueName()}.`, 'season');
  save();
  VIEW = 'home';
  soundWhistle();
  render();
}

/* ---------- 2.7. Добровольное завершение карьеры ---------- */

function retireCareer() {
  if (!S || S.phase !== 'offseason') return;
  S.phase = 'retired';
  S.offers = [];
  addNews('Вы объявили о завершении игровой карьеры.', 'season');
  save();
  render();
}

/* ---------- 2.8. Пропуск событий (травма, кубок без клуба) ---------- */

/** Симулирует событие без участия игрока (травма). */
function skipEvent(ev) {
  const p = S.player;
  if (ev.type === 'league') {
    const round = S.season.schedule[ev.round] || [];
    const fixture = round.find((f) => f[0] === myClubId() || f[1] === myClubId());
    if (fixture) {
      const r = simSimpleMatch(fixture[0], fixture[1], true);
      applyLeagueResult(fixture[0], fixture[1], r.hs, r.as);
      const isHome = fixture[0] === myClubId();
      const oppId = isHome ? fixture[1] : fixture[0];
      const myG = isHome ? r.hs : r.as;
      const oppG = isHome ? r.as : r.hs;
      ev.result = {
        hs: r.hs, as: r.as, myGoals: 0, myAssists: 0, rating: null, skipped: true,
        win: myG > oppG, draw: myG === oppG, oppName: clubInfo(oppId).name, isHome,
      };
      for (const [h, a] of round) {
        if (h === fixture[0] && a === fixture[1]) continue;
        applySimLeagueMatch(h, a);
      }
    } else {
      for (const [h, a] of round) applySimLeagueMatch(h, a);
      ev.result = { bye: true };
    }
    ev.played = true;
    S.season.eventIndex++;
    p.injury = Math.max(0, p.injury - 1);
    p.fitness = clamp(p.fitness + 16, 0, 100);
    syncWorldProgression();
    save();
    return;
  }
  if (ev.type === 'cup') {
    const rd = S.season.cup.rounds[ev.round];
    const myPair = rd.pairs.find((x) => (x.home === myClubId() || x.away === myClubId()) && !x.played);
    if (myPair) {
      const r = simSimpleMatch(myPair.home, myPair.away, true);
      myPair.hs = r.hs; myPair.as = r.as;
      if (r.hs === r.as) {
        const pen = penaltyShootout(myPair.home, myPair.away);
        myPair.pensH = pen.pensH; myPair.pensA = pen.pensA; myPair.winner = pen.winner;
      } else {
        myPair.winner = r.hs > r.as ? myPair.home : myPair.away;
      }
      myPair.played = true;
      const isHome = myPair.home === myClubId();
      ev.result = { hs: r.hs, as: r.as, skipped: true, oppName: clubInfo(isHome ? myPair.away : myPair.home).name, isHome };
    }
    simulateCupRoundRemaining(ev.round, false);
    ev.played = true;
    S.season.eventIndex++;
    p.injury = Math.max(0, p.injury - 1);
    p.fitness = clamp(p.fitness + 16, 0, 100);
    save();
    return;
  }
  if (ev.type === 'nt') {
    if (ev.tournament) {
      skipNationalTournamentEvent(ev);
    } else {
      const info = nationalEventInfo(ev);
      ev.result = { skipped: true, nt: true, oppName: info.name };
    }
    ev.played = true;
    S.season.eventIndex++;
    p.injury = Math.max(0, p.injury - 1);
    p.fitness = clamp(p.fitness + 16, 0, 100);
    save();
  }
}

/* ---------- 2.9. Нормализация загруженного состояния ---------- */

function migratePlayerProgression(p) {
  if (!p) return;
  const oldAttrs = p.attrs || {};
  const hasNew = ATTR_KEYS.every((k) => typeof oldAttrs[k] === 'number');
  if (!hasNew) {
    const tech = Number(oldAttrs.tech) || 55;
    const speed = Number(oldAttrs.speed) || 55;
    const phys = Number(oldAttrs.phys) || 55;
    const iq = Number(oldAttrs.iq) || 55;
    p.attrs = {
      pace: clamp(Math.round(speed * 0.80 + tech * 0.20), 30, 99),
      shooting: clamp(Math.round(tech * 0.55 + iq * 0.25 + phys * 0.20), 30, 99),
      passing: clamp(Math.round(tech * 0.50 + iq * 0.50), 30, 99),
      dribbling: clamp(Math.round(tech * 0.55 + speed * 0.30 + iq * 0.15), 30, 99),
      defending: clamp(Math.round(phys * 0.50 + iq * 0.50), 30, 99),
      physical: clamp(Math.round(phys * 0.75 + speed * 0.25), 30, 99),
    };
  }
  p.level = clamp(Math.round(Number(p.level) || 1), 1, LEVEL_CAP);
  p.xp = Math.max(0, Math.round(Number(p.xp) || 0));
  p.sp = Math.max(0, Math.round(Number(p.sp) || 0));
  p.xpTotal = Math.max(p.xp, Math.round(Number(p.xpTotal) || p.xp));
  if (!('trainingWeek' in p)) p.trainingWeek = null;
  if (!('lastTraining' in p)) p.lastTraining = null;
  if ('dev' in p) delete p.dev;
  refreshOvr();
}

function normalizeLoadedState() {
  if (!S) return;
  if (!Array.isArray(S.news)) S.news = [];
  if (!Array.isArray(S.history)) S.history = [];
  if (!Array.isArray(S.honours)) S.honours = [];
  if (!Array.isArray(S.offers)) S.offers = [];
  if (!Array.isArray(S.tournamentHistory)) S.tournamentHistory = [];
  if (!S.clubRatings) {
    S.clubRatings = {};
    for (const ids of S.leagues) for (const id of ids) {
      const c = clubInfo(id);
      if (c) S.clubRatings[id] = c.rating;
    }
  }
  if (typeof S.seasonNumber !== 'number') S.seasonNumber = 1;
  if (typeof S.year !== 'number') S.year = 2026;
  if (!DIFFICULTIES.some((d) => d.id === S.difficulty)) S.difficulty = 'normal';
  S.phase = S.phase || 'season';
  if (S.player) {
    migratePlayerProgression(S.player);
    const pl = S.player;
    pl.style = resolveStyleForPos(pl.pos, pl.style);
    if (typeof pl.nationIdx !== 'number' || !WORLD_COUNTRIES[pl.nationIdx]) {
      pl.nationIdx = DEFAULT_NATION_IDX;
      pl.nationName = nationName(pl.nationIdx);
    }
    if (pl.career && typeof pl.career.earnings !== 'number') pl.career.earnings = 0;
    if (typeof S.freeAgent !== 'boolean') S.freeAgent = false;
    if (typeof S.transferRequested !== 'boolean') S.transferRequested = false;
    if (!pl.contract && pl.clubId && !S.freeAgent) {
      const sal = Number(pl.salary) || 1;
      const start = S.seasonNumber || 1;
      pl.contract = {
        clubId: pl.clubId, startSeason: start, length: 2, endSeason: start + 1,
        salary: sal, bonus: 0, goalBonus: Math.round(Math.max(0.02, sal * 0.02) * 100) / 100,
        releaseClause: round1(Math.max(1, sal * 3)), signedSeason: start,
      };
    }
    if (Array.isArray(S.offers) && S.offers.some((o) => !o.id || !o.kind || !o.length || !o.maxSalary)) {
      S.offers = [];
    }
    if (S.phase === 'offseason' && !S.offers.length && !(S.lastSummary && S.lastSummary.transferTo)) {
      S.offers = generateOffers();
    }
  }
  if (!S.season) S.season = buildSeason();
  if (S.player && S.season) {
    ensureWorldState();
    syncWorldProgression();
  }
}

/* =====================================================================
   Часть 3: звук, тосты, модалки, стартовый экран, каркас приложения.
   ===================================================================== */

/* ---------- 3.1. Звук, тосты, модалки ---------- */

let audioCtx = null;

function beep(freq, dur, type, gain, delay) {
  if (!SOUND_ON) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t0 = audioCtx.currentTime + (delay || 0);
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.05, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  } catch (e) { /* звук не критичен */ }
}
function soundGoal() { beep(523, 0.16, 'triangle', 0.06, 0); beep(659, 0.2, 'triangle', 0.06, 0.13); beep(784, 0.28, 'triangle', 0.06, 0.26); }
function soundWhistle() { beep(2100, 0.12, 'sine', 0.025, 0); beep(2300, 0.15, 'sine', 0.025, 0.16); }
function soundClick() { beep(660, 0.05, 'sine', 0.02, 0); }

function toast(text, type) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'err' ? ' err' : type === 'ok' ? ' ok' : '');
  el.textContent = text;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 320);
  }, 3000);
}

function openModal(html) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `<div class="modal-backdrop" data-backdrop="1"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
}
function closeModal() {
  NEGOTIATION = null;
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

/* ---------- 3.2. Стартовый экран ---------- */

function posCardHtml(pos) {
  const d = POSITIONS[pos];
  const sel = SELECTED_POS === pos;
  return `<button type="button" class="pos-card ${sel ? 'selected' : ''}" data-action="pick-pos" data-pos="${pos}" aria-pressed="${sel}">
    <b><span class="pos-badge pos-${d.group}">${d.label}</span> ${d.name}</b>
    <small>${d.desc}</small>
  </button>`;
}

function styleCardHtml(key) {
  const d = STYLES[key];
  if (!d) return '';
  const sel = SELECTED_STYLE === key;
  return `<button type="button" class="style-card ${sel ? 'selected' : ''}" data-action="pick-style" data-style="${key}" aria-pressed="${sel}">
    <b>${esc(d.name)}</b><small>${esc(d.desc)}</small>
    <span class="style-focus">Акцент: ${esc(STYLE_BONUS_LABEL[d.bonus] || d.bonus)} +${d.bonusValue}</span>
  </button>`;
}

function ratingDeltaText(n) {
  return n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0';
}

function difficultyCardHtml(d) {
  const sel = SELECTED_DIFFICULTY === d.id;
  return `<button type="button" class="difficulty-card ${sel ? 'selected' : ''}" data-action="pick-difficulty" data-difficulty="${d.id}" aria-pressed="${sel}">
    <b>${esc(d.name)}</b>
    <small>${esc(d.desc)}</small>
    <span class="difficulty-meta">
      <span>Соперники ${ratingDeltaText(d.ratingDelta)}</span>
      <span>Опыт ×${d.xp.toFixed(2)}</span>
    </span>
  </button>`;
}

function clubCardHtml(c) {
  const sel = SELECTED_CLUB === c.id;
  const diff = c.rating <= 60 ? 'Очень легко' : c.rating <= 68 ? 'Легко' : c.rating <= 77 ? 'Средне' : c.rating <= 85 ? 'Сложно' : 'Очень сложно';
  const diffCls = diff === 'Очень легко' || diff === 'Легко' ? 'green' : diff === 'Средне' ? 'gold' : 'purple';
  return `<button type="button" class="club-card ${sel ? 'selected' : ''}" data-action="pick-club" data-club="${c.id}" aria-pressed="${sel}">
    <span class="head">${crestHtml(c, 42)}<span><b class="name">${esc(c.name)}</b><small class="city">${esc(c.city)}</small></span></span>
    <span class="meta">
      <span class="badge blue">Рейтинг ${c.rating}</span>
      <span class="badge ${diffCls}">${diff}</span>
    </span>
    <span class="rating-bar"><i style="width:${c.rating}%"></i></span>
  </button>`;
}

function renderStartScreen() {
  const el = appEl();
  if (!el) return;

  if (S) {
    const p = S.player;
    const club = clubInfo(p.clubId);
    const isRet = S.phase === 'retired';
    const where = S.phase === 'offseason' ? `Сезон ${S.seasonNumber} завершён · межсезонье` : `Сезон ${S.seasonNumber} · ${S.year}`;
    el.innerHTML = `<div class="start-wrap">
      <div class="start-hero">
        <span class="kicker">${BALL_LOGO} Карьера футболиста</span>
        <h1>${isRet ? 'Карьера <em>завершена</em>' : 'С возвращением, <em>' + esc(p.name.split(' ')[0]) + '</em>'}</h1>
        <p>${isRet ? 'Вы повесили бутсы на гвоздь. Итоги карьеры можно посмотреть, но продолжить сезон уже нельзя.' : 'Ваша карьера сохранена. Продолжите путь к вершине или начните новую историю с 16 лет.'}</p>
      </div>
      <div class="start-panel">
        <div class="card" style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
          ${crestHtml(club, 54)}
          <div style="flex:1;min-width:200px">
            <b style="font-size:21px">${esc(p.name)}</b>
            <div class="muted small" style="margin-top:3px">${posInfo(p.pos).name} · ${p.age} лет · рейтинг <b class="gold">${p.ovr}</b> · «${esc(club.name)}» · сборная ${esc(nationName(p.nationIdx))} · ${esc(difficultyMod().name)}</div>
            <div class="small" style="margin-top:5px">${esc(where)} · голы <b class="strong">${p.career.goals}</b> · матчи <b class="strong">${p.career.apps}</b></div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            ${isRet ? '<button class="btn btn-primary" data-action="view-retired">Посмотреть итоги карьеры</button>' : '<button class="btn btn-primary" data-action="continue-career">Продолжить карьеру</button>'}
            <button class="btn btn-ghost" data-action="ask-new-career">Начать заново</button>
          </div>
        </div>
        <div class="small muted" style="margin-top:14px;line-height:1.55">«Начать заново» удалит сохранение и вернёт к созданию футболиста.</div>
      </div>
    </div>`;
    return;
  }

  const { cs, starterClubs: clubs, club: sel } = ensureStartSelection();
  if (!cs) {
    el.innerHTML = '<div class="start-wrap"><div class="card">Не удалось загрузить данные мира.</div></div>';
    return;
  }
  const countryOpts = WORLD_COUNTRIES.map((c) => `<option value="${c.idx}" ${c.idx === SELECTED_COUNTRY ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const nationIdx = selectedNationIdx();
  const nationOpts = WORLD_COUNTRIES.map((c) => `<option value="${c.idx}" ${c.idx === nationIdx ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const leagueOpts = cs.leagues.map((arr, li) => {
    const mark = li === 0 ? ' · низший' : li === cs.leagues.length - 1 ? ' · высший' : '';
    return `<option value="${li}" ${li === SELECTED_LEAGUE ? 'selected' : ''}>${esc(cs.leagueNames[li])} · ${arr.length} кл.${mark}</option>`;
  }).join('');
  const selName = sel ? sel.name : 'клуб';
  const diff = difficultyOf(SELECTED_DIFFICULTY);
  const posStyles = ensureSelectedStyle();
  el.innerHTML = `<div class="start-wrap">
    <div class="start-hero">
      <span class="kicker">${BALL_LOGO} Карьера футболиста</span>
      <h1>Начни с низов. <em>Дойди до топ-клуба.</em></h1>
      <p>Тебе 16 лет. Выбери сложность, позицию, стиль, страну, дивизион и один из трёх стартовых клубов. В мире — десятки стран, сотни лиг и тысячи клубов: от низших дивизионов до «Реала» и «Ливерпуля».</p>
    </div>
    <div class="start-panel">
      <div class="step-title"><span class="n">1</span> Имя футболиста</div>
      <div class="coach-input-wrap">
        <label for="player-name">Настоящее имя и фамилия</label>
        <input id="player-name" type="text" maxlength="32" value="${esc(NAME_INPUT)}" placeholder="Как вас зовут?" autocomplete="off">
      </div>

      <div class="step-title"><span class="n">2</span> Сложность карьеры — <span class="muted" style="font-size:13px;font-weight:600">${esc(diff.name)} · соперники ${ratingDeltaText(diff.ratingDelta)} · опыт ×${diff.xp.toFixed(2)}</span></div>
      <div class="difficulty-grid">${DIFFICULTIES.map(difficultyCardHtml).join('')}</div>

      <div class="step-title"><span class="n">3</span> Позиция</div>
      <div class="pos-grid">${Object.keys(POSITIONS).map(posCardHtml).join('')}</div>

      <div class="step-title"><span class="n">4</span> Стиль игры — <span class="muted" style="font-size:13px;font-weight:600">${esc(posInfo(SELECTED_POS).name)} · 3 стиля</span></div>
      <div class="style-grid">${posStyles.map((s) => styleCardHtml(s.id)).join('')}</div>

      <div class="step-title"><span class="n">5</span> Страна, гражданство и дивизион</div>
      <div class="start-select-row three">
        <div class="coach-input-wrap">
          <label for="country-select">Страна чемпионата</label>
          <select id="country-select" class="start-select">${countryOpts}</select>
        </div>
        <div class="coach-input-wrap">
          <label for="nation-select">Гражданство (сборная)</label>
          <select id="nation-select" class="start-select">${nationOpts}</select>
        </div>
        <div class="coach-input-wrap">
          <label for="league-select">Дивизион</label>
          <select id="league-select" class="start-select">${leagueOpts}</select>
        </div>
      </div>

      <div class="step-title"><span class="n">6</span> Первый клуб — <span class="muted" style="font-size:13px;font-weight:600">3 стартовых клуба · ${esc(cs.leagueNames[SELECTED_LEAGUE])} · ${esc(cs.countryName)} · от 16 лет</span></div>
      <div class="club-grid starter-clubs">${clubs.map(clubCardHtml).join('')}</div>

      <div class="start-controls">
        <div class="grow"></div>
        <button class="btn btn-primary" data-action="start-career" ${sel ? '' : 'disabled'}>Начать карьеру в «${esc(selName)}»</button>
      </div>
      <div class="tiny start-note">В каждом дивизионе — свой чемпионат, Кубок и повышения/понижения. В стартовых клубах — три слабейших клуба выбранного дивизиона; сложность меняет силу соперников, риск травм, зарплаты и опыт. Для каждой позиции — по три стиля игры.</div>
    </div>
  </div>`;
}

/* ---------- 3.3. Каркас приложения ---------- */

function navItems() {
  const items = [
    ['home', 'Обзор', ICONS.home],
    ['player', 'Игрок', ICONS.player],
    ['growth', 'Прокачка', ICONS.growth],
    ['table', 'Таблица', ICONS.table],
    ['tournaments', 'Турниры', ICONS.trophy],
    ['calendar', 'Календарь', ICONS.calendar],
    ['career', 'Карьера', ICONS.career],
  ];
  if (MV && !MV.finished) items.push(['match', 'Матч', ICONS.match]);
  return items;
}

function seasonStatusText() {
  if (!S) return '';
  if (S.phase === 'offseason') return 'межсезонье';
  if (S.phase === 'retired') return 'карьера завершена';
  const total = S.season.schedule ? S.season.schedule.length : 14;
  const played = S.season.events.filter((e) => e.type === 'league' && e.played).length;
  if (S.season.eventIndex >= S.season.events.length) return 'сезон завершён';
  if (played >= total) return 'матчи сборной';
  return `Тур ${played + 1} из ${total}`;
}

function renderShell() {
  const el = appEl();
  if (!el) return;
  if (MV && !MV.finished) VIEW = 'match';
  if (VIEW === 'match' && !MV) VIEW = 'home';
  if (VIEW === 'retired') VIEW = 'home';

  const p = S.player;
  const club = myClub();
  const items = navItems();
  const navHtml = items.map(([id, label, icon]) =>
    `<button class="nav-btn ${VIEW === id ? 'active' : ''} ${id === 'match' ? 'nav-match' : ''}" data-action="switch-view" data-view="${id}">${icon}<span>${label}</span></button>`
  ).join('');

  let viewHtml = '';
  switch (VIEW) {
    case 'home': viewHtml = buildHomeView(); break;
    case 'player': viewHtml = buildPlayerView(); break;
    case 'growth': viewHtml = buildGrowthView(); break;
    case 'table': viewHtml = buildTableView(); break;
    case 'tournaments': viewHtml = buildTournamentsView(); break;
    case 'calendar': viewHtml = buildCalendarView(); break;
    case 'career': viewHtml = buildCareerView(); break;
    case 'match': viewHtml = buildMatchView(); break;
    default: viewHtml = buildHomeView();
  }

  el.innerHTML = `<div class="app-shell">
    <aside class="sidebar" aria-label="Навигация">
      <div class="sidebar-logo">${BALL_LOGO}<div><b>ФУТБОЛЬНАЯ</b><span>КАРЬЕРА</span></div></div>
      ${navHtml}
      <div class="sidebar-foot"><small>${esc(p.name)} · ${p.age} лет · ${esc(difficultyMod().name)}<br>сезон ${S.seasonNumber} (${S.year})</small></div>
    </aside>
    <div style="min-width:0;display:flex;flex-direction:column">
      <header class="topbar">
        <div class="topbar-club">${crestHtml(club, 30)}<div><b>${esc(club.name)}</b><small>${esc(myLeagueName())} · сезон ${S.seasonNumber} · ${seasonStatusText()}</small></div></div>
        <div class="topbar-right">
          <div class="money-pill difficulty-pill" title="Сложность карьеры"><span class="dot"></span><span class="num">${esc(difficultyMod().name)}</span></div>
          <div class="money-pill" title="Зарплата за сезон"><span class="dot"></span><span class="num">${fmtM(p.salary)}</span></div>
          <div class="ovr-pill" title="Рейтинг футболиста"><small>Рейтинг</small><b class="num">${p.ovr}</b></div>
          <button class="icon-btn ${SOUND_ON ? '' : 'off'}" data-action="toggle-sound" aria-label="${SOUND_ON ? 'Выключить звук' : 'Включить звук'}" title="Звук">${SOUND_ON ? ICONS.soundOn : ICONS.soundOff}</button>
          <button class="icon-btn" data-action="to-menu" aria-label="В меню" title="В меню">${ICONS.back}</button>
        </div>
      </header>
      <main class="main" id="main-view">${viewHtml}</main>
    </div>
  </div>`;
  document.body.classList.toggle('match-active', !!(MV && !MV.finished));
}

function render() {
  if (!S || !ENTERED) { renderStartScreen(); return; }
  if (S.phase === 'retired') { renderRetired(); return; }
  renderShell();
  if (VIEW === 'match') {
    const lg = document.getElementById('match-log');
    if (lg) lg.scrollTop = lg.scrollHeight;
  }
}

/* =====================================================================
   Часть 4: экраны — обзор, игрок, таблица, календарь, карьера, финал.
   ===================================================================== */

/* ---------- 4.1. Общие элементы ---------- */

function greetingWord() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'Доброе утро';
  if (h >= 12 && h < 18) return 'Добрый день';
  if (h >= 18 && h < 23) return 'Добрый вечер';
  return 'Доброй ночи';
}

function avgOf(st) {
  return st && st.ratingCount ? round1(st.ratingSum / st.ratingCount) : 0;
}

function formDots(form) {
  if (!form || !form.length) return '<span class="tiny">нет матчей</span>';
  return form.map((r) => {
    const cls = r === 'В' ? 'green' : r === 'П' ? 'red' : 'gold';
    return `<span class="badge ${cls}" style="min-width:22px;justify-content:center;padding:2px 5px">${r}</span>`;
  }).join(' ');
}

function newsHtml(limit) {
  const items = S.news.slice(0, limit || 8);
  if (!items.length) return '<p class="muted small">Новостей пока нет.</p>';
  return `<div class="news-list">${items.map((n) =>
    `<div class="news-item"><span class="ntime">Сезон ${n.season}</span><p>${esc(n.text)}</p></div>`).join('')}</div>`;
}

function playerAvatar(cls) {
  const p = S.player;
  const initials = p.name.split(' ').map((s) => s.slice(0, 1).toUpperCase()).slice(0, 2).join('');
  return `<div class="player-avatar ${cls || ''}">${esc(initials)}</div>`;
}

function attrRowsHtml() {
  const p = S.player;
  const w = posInfo(p.pos).weights;
  return Object.keys(ATTR_LABEL).map((key) => {
    const strong = w[key] >= 0.3;
    return `<div class="attr-row ${strong ? 'strong-attr' : ''}">
      <span>${ATTR_LABEL[key]}${strong ? ' <span class="tiny">(ключевой)</span>' : ''}</span>
      <div class="track"><i style="width:${clamp(p.attrs[key], 0, 100)}%"></i></div>
      <span class="val">${p.attrs[key]}</span>
    </div>`;
  }).join('');
}

/** Ближайший матч игрока (чемпионат, Кубок или сборная). */
function currentFixturePeek() {
  if (!S || S.phase !== 'season') return null;
  const next = peekNextEvent();
  if (!next) return null;
  const ev = next.ev;
  if (ev.type === 'league') {
    const f = S.season.schedule[ev.round].find((x) => x[0] === myClubId() || x[1] === myClubId());
    if (!f) return null;
    const isHome = f[0] === myClubId();
    const oppId = isHome ? f[1] : f[0];
    return { type: 'league', label: `Тур ${ev.round + 1}`, round: ev.round, isHome, oppId, oppName: clubInfo(oppId).name, oppRating: effectiveOpponentRating(oppId) };
  }
  if (ev.type === 'cup') {
    const pair = getMyCupPair(ev.round);
    if (!pair) return null;
    const isHome = pair.home === myClubId();
    const oppId = isHome ? pair.away : pair.home;
    return { type: 'cup', label: `Кубок · ${S.season.cup.rounds[ev.round].name}`, round: ev.round, isHome, oppId, oppName: clubInfo(oppId).name, oppRating: effectiveOpponentRating(oppId) };
  }
  if (ev.type === 'nt') {
    const info = nationalEventInfo(ev);
    let isHome = true;
    if (ev.tournament && S.world && S.world.nationals) {
      const tour = S.world.nationals.comps && S.world.nationals.comps[ev.tournament];
      const pair = tour && tour.rounds[ev.round] && tour.rounds[ev.round].pairs[ev.pairIdx];
      if (pair) isHome = pair.home === playerNationIdx();
    }
    return { type: 'nt', label: info.label, round: ev.round != null ? ev.round : ev.idx, isHome, oppId: null, oppName: info.name, oppRating: clamp(round1(info.rating + difficultyMod().ratingDelta), 30, 99) };
  }
  return null;
}

function fixtureTeamsHtml(fx) {
  const my = myClub();
  const myNation = nationName(playerNationIdx());
  const myName = fx.type === 'nt' ? myNation : my.name;
  const myBadge = fx.type === 'nt' ? nationBadge(myNation, 44) : crestHtml(my, 44);
  const oppBadge = fx.type === 'nt' ? nationBadge(fx.oppName, 44) : crestHtml(clubInfo(fx.oppId), 44);
  const me = { badge: myBadge, name: myName, sub: fx.isHome ? 'вы · хозяева' : 'вы · гости' };
  const opp = { badge: oppBadge, name: fx.oppName, sub: fx.isHome ? 'гости' : 'хозяева' };
  const left = fx.isHome ? me : opp;
  const right = fx.isHome ? opp : me;
  return `<div class="fixture-teams">
    <div class="team-side">${left.badge}<div><b>${esc(left.name)}</b><small>${left.sub}</small></div></div>
    <div class="score-box"><div class="score" style="font-size:20px;letter-spacing:.08em">VS</div></div>
    <div class="team-side away">${right.badge}<div><b>${esc(right.name)}</b><small>${right.sub}</small></div></div>
  </div>`;
}

function seasonSummaryHtml() {
  let s = S.lastSummary;
  if (!s) {
    if (S.phase !== 'offseason') return '';
    s = {
      season: S.seasonNumber, year: S.year, place: null, leagueName: S.season ? S.season.leagueName : '',
      cupResult: '', goals: 0, assists: 0, apps: 0, avg: 0, honours: [], promoted: false, relegated: false,
      clubName: myClub() ? myClub().name : 'Клуб', tableTop: [],
    };
  }
  const honours = s.honours.length
    ? s.honours.map((t) => `<span class="award-chip trophy">${esc(t)}</span>`).join('')
    : '<span class="tiny">В этом сезоне наград нет — всё ещё впереди.</span>';

  const p = S.player;
  const contract = p.contract;
  let contractNote = '';
  if (S.freeAgent) {
    contractNote = '<div class="small" style="margin-bottom:10px"><span class="badge red">Свободный агент</span> Контракт истёк — подпишите новый клуб, чтобы начать следующий сезон.</div>';
  } else if (contract) {
    contractNote = `<div class="small muted" style="margin-bottom:10px">Контракт с «${esc(myClub().name)}»: ${fmtM(contract.salary)}/сезон, до конца сезона ${contract.endSeason}. ${S.transferRequested ? '<span class="badge gold">Трансфер запрошен</span>' : ''}</div>`;
  }
  let transferBlock;
  if (s.transferTo) {
    const renewed = s.transferKind === 'renew';
    transferBlock = `<div class="offer-card"><div class="who"><b>${renewed ? 'Контракт продлён' : 'Трансфер оформлен'}</b><small>${renewed ? `Вы остались в «${esc(s.transferTo)}».` : `Вы перешли в «${esc(s.transferTo)}»${s.transferFee ? ' за ' + fmtM(s.transferFee) : ''}.`}${s.contractLength ? ` Контракт: ${s.contractLength} сез., ${fmtM(s.contractSalary || 0)}/сезон.` : ''} Новый сезон начнётся в новом клубе.</small></div></div>`;
  } else if (S.offers.length) {
    transferBlock = S.offers.map((o) => {
      const c = clubInfo(o.clubId);
      const kind = o.kind === 'renew' ? 'Продление' : o.kind === 'free' ? 'Свободный агент' : 'Трансфер';
      const badges = `${o.isRelease ? '<span class="badge gold">Отступные активированы</span>' : ''}${o.status === 'agreed' ? '<span class="badge green">Условия согласованы</span>' : ''}${o.status === 'counter' ? '<span class="badge blue">Встречные условия</span>' : ''}`;
      return `<div class="offer-card" style="margin-bottom:10px;align-items:flex-start">
        ${crestHtml(c, 40)}
        <div class="who" style="flex:1;min-width:210px">
          <b>${esc(c.name)}</b>
          <small>${esc(leagueNameByTier(o.tier))} · рейтинг клуба ${o.rating} · ${kind}${o.fee > 0 ? ' · трансфер ' + fmtM(o.fee) : ''}</small>
          <small>${o.length} сез. · ${fmtM(o.salary)}/сезон · подъёмные ${fmtM(o.bonus)} · бонус за гол ${fmtM(o.goalBonus)} · отступные ${o.releaseClause > 0 ? fmtM(o.releaseClause) : 'нет'}</small>
          <div style="margin-top:5px;display:flex;gap:5px;flex-wrap:wrap">${badges}</div>
        </div>
        <div class="offer-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="accept-offer" data-offer="${o.id}">Подписать</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="open-negotiation" data-offer="${o.id}">Переговоры</button>
        </div>
      </div>`;
    }).join('') + (S.freeAgent ? '<div class="tiny" style="margin-top:8px">Без контракта новый сезон не начнётся — выберите предложение.</div>' : '');
  } else {
    transferBlock = S.freeAgent
      ? '<p class="muted small">Вы свободный агент, но предложений пока нет. Нажмите «Начать сезон» — система подберёт варианты, или начните карьеру заново.</p>'
      : '<p class="muted small">Предложений от других клубов нет — остаётесь в своём клубе.</p>';
  }

  const moveBadge = s.promoted
    ? '<span class="badge green">Повышение в классе</span>'
    : s.relegated ? '<span class="badge red">Понижение в классе</span>' : '';

  return `<div class="card match-card" style="grid-column:1/-1"><div class="inner">
    <div class="fixture-head"><span class="tag">Сезон ${s.season} (${s.year}) завершён</span>${moveBadge}</div>
    <h2 style="margin:4px 0 2px;font-size:24px">${s.place === 1 ? 'Чемпионство!' : s.place != null ? s.place + '-е место' : 'Межсезонье'} — ${esc(s.leagueName)}</h2>
    <p class="muted small" style="margin:4px 0 0">«${esc(s.clubName)}» · ваш сезон: ${s.apps} матчей, ${s.goals} голов, ${s.assists} пасов, средняя оценка ${s.avg || '—'}</p>
    <div class="season-result">
      <div class="cell"><b>${s.place != null ? s.place : '—'}</b><span>место клуба</span></div>
      <div class="cell"><b>${s.goals}</b><span>голов</span></div>
      <div class="cell"><b>${s.assists}</b><span>пасов</span></div>
      <div class="cell"><b>${s.avg || '—'}</b><span>ср. оценка</span></div>
    </div>
    <div style="margin-bottom:12px">${honours}</div>
    <div style="border-top:1px dashed var(--line);padding-top:12px">
      <div class="small muted" style="margin-bottom:8px;font-weight:700;letter-spacing:.06em;text-transform:uppercase">Трансферное окно</div>
      ${contractNote}
      ${transferBlock}
    </div>
    <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <button type="button" class="btn btn-primary" data-action="start-new-season">Начать сезон ${S.seasonNumber + 1}</button>
      ${Array.isArray(s.winners) && s.winners.length ? '<button type="button" class="btn btn-ghost" data-action="show-season-winners">Кто что выиграл</button>' : ''}
      <span class="tiny">Завершить карьеру можно на вкладке «Карьера»</span>
    </div>
  </div></div>`;
}

/* ---------- 4.2. Обзор ---------- */

function buildHomeView() {
  const p = S.player;
  const club = myClub();
  const head = `<div class="view-head"><h1>Обзор</h1><span class="sub">${greetingWord()}, ${esc(p.name.split(' ')[0])}</span></div>`;

  if (S.phase === 'offseason') {
    return `${head}
      <div class="grid cols-2">
        ${seasonSummaryHtml()}
        <div class="card"><h3>Новости</h3>${newsHtml(8)}</div>
      </div>`;
  }

  const fx = currentFixturePeek();
  let hero;
  if (fx) {
    const injured = p.injury > 0;
    hero = `<div class="card match-card"><div class="inner">
      <div class="fixture-head">
        <span class="tag">${esc(fx.label)} · ${fx.isHome ? 'дома' : 'в гостях'}</span>
        <span class="badge ${fx.type === 'cup' ? 'gold' : fx.type === 'nt' ? 'purple' : 'blue'}">${fx.type === 'cup' ? 'Кубок' : fx.type === 'nt' ? 'Сборная' : 'Чемпионат'}</span>
      </div>
      ${fixtureTeamsHtml(fx)}
      <div class="small muted" style="text-align:center;margin:4px 0 12px">${fx.oppId ? 'Сила соперника: ' + fx.oppRating : 'Соперник: сборная ' + esc(fx.oppName)}${injured ? ' · <span class="red">травма, пропустите ещё ' + p.injury + ' матч.</span>' : ''}</div>
      <div style="text-align:center">
        <button type="button" class="btn ${injured ? 'btn-ghost' : 'btn-primary'}" data-action="play-match">${injured ? 'Пропустить матч (лечение)' : 'Играть матч'}</button>
      </div>
    </div></div>`;
  } else {
    hero = `<div class="card match-card"><div class="inner">
      <div class="fixture-head"><span class="tag">Сезон ${S.seasonNumber}</span></div>
      <h2 style="margin:4px 0 6px;font-size:22px">Все матчи позади</h2>
      <p class="muted small">Осталось подвести итоги сезона и получить предложения клубов.</p>
      <button type="button" class="btn btn-primary" data-action="play-match">Подвести итоги</button>
    </div></div>`;
  }

  const st = p.seasonStats;
  const myRow = leagueRow(p.clubId);
  const place = myPlace();
  const statusCard = `<div class="card">
    <h3>Ваш статус</h3>
    <div class="player-hero" style="gap:14px">
      ${playerAvatar()}
      <div class="who"><b>${esc(p.name)}</b><small><span class="pos-badge pos-${posInfo(p.pos).group}">${posInfo(p.pos).label}</span> ${p.age} лет · ${esc(styleInfo(p.style).name)}</small></div>
      <div class="ovr-big"><b class="num">${p.ovr}</b><span>рейтинг</span></div>
    </div>
    <div class="small muted" style="margin-top:12px;line-height:1.8">
      <div style="display:flex;justify-content:space-between"><span>«${esc(club.name)}» · ${esc(myLeagueName())}</span><span class="strong">${myRow.played === 0 ? 'старт сезона' : place + '-е место'}</span></div>
      <div style="display:flex;justify-content:space-between"><span>Форма</span><span class="num">${Math.round(p.form)}%</span></div>
      <div style="display:flex;justify-content:space-between"><span>Готовность</span><span class="num">${Math.round(p.fitness)}%</span></div>
      <div style="display:flex;justify-content:space-between"><span>Потенциал</span><span class="num">${p.pot}</span></div>
    </div>
  </div>`;

  const tiles = `<div class="tile-grid">
    <div class="tile"><b>${st.apps}</b><span>матчей</span></div>
    <div class="tile"><b>${st.goals}</b><span>голов</span></div>
    <div class="tile"><b>${st.assists}</b><span>пасов</span></div>
    <div class="tile"><b>${avgOf(st) || '—'}</b><span>ср. оценка</span></div>
  </div>`;

  return `${head}
    <div class="grid cols-2">${hero}${statusCard}</div>
    <div class="grid cols-2" style="margin-top:16px">
      <div class="card"><h3>Статистика сезона</h3>${tiles}
        <div class="tiny" style="margin-top:10px">«${esc(club.name)}»: ${myRow.pts} очк. · ${myRow.w}В ${myRow.d}Н ${myRow.l}П · форма: ${formDots(myRow.form)}</div>
      </div>
      <div class="card"><h3>Новости</h3>${newsHtml(6)}</div>
    </div>`;
}

/* ---------- 4.3. Игрок ---------- */

function awardsHtml() {
  const tr = S.player.trophies;
  const items = [
    ['Чемпионства', tr.league], ['Кубки', tr.cup], ['Бомбардирские титулы', tr.boot], ['Лучший игрок', tr.mvp],
  ];
  return items.map(([name, n]) =>
    `<span class="award-chip ${n ? 'trophy' : 'zero'}">${n ? '★' : '☆'} ${name}: ${n}</span>`
  ).join('');
}

function buildPlayerView() {
  const p = S.player;
  const s = S.player.seasonStats;
  const xpNeed = xpNeedForLevel(p.level || 1);
  const xpPct = (p.level || 1) >= LEVEL_CAP ? 100 : Math.min(100, Math.round(((p.xp || 0) / xpNeed) * 100));
  const ratingLevel = p.ovr >= 80 ? 'high' : p.ovr >= 65 ? 'mid' : 'low';
  return `<div class="view-head"><h1>Игрок</h1><span class="sub">Профиль, атрибуты и развитие</span></div>
    <div class="grid cols-2">
      <div class="card">
        <div class="player-hero">
          ${playerAvatar()}
          <div class="who">
            <b>${esc(p.name)}</b>
            <small><span class="pos-badge pos-${posInfo(p.pos).group}">${posInfo(p.pos).label}</span> ${posInfo(p.pos).name} · ${p.age} лет · ${esc(styleInfo(p.style).name)}</small>
            <small style="margin-top:6px">«${esc(myClub().name)}» · ${esc(myLeagueName())} · ${p.injury > 0 ? '<span class="red">травма: ещё ' + p.injury + ' матч.</span>' : 'здоров'}</small>
          </div>
          <div class="ovr-big"><b class="num">${p.ovr}</b><span>рейтинг</span></div>
        </div>
        <div style="margin-top:14px;display:flex;flex-direction:column;gap:8px">
          <div class="small muted">Рейтинг <b class="strong num">${p.ovr}</b> из потенциала <b class="strong num">${p.pot}</b></div>
          <div class="perf-track"><i class="${ratingLevel}" style="width:${Math.round((p.ovr / p.pot) * 100)}%"></i></div>
          <div class="small muted">Уровень <b class="strong num">${p.level || 1}</b> · опыт <b class="strong num">${p.xp || 0}/${xpNeed}</b> · очки навыков <b class="strong num">${p.sp || 0}</b></div>
          <div class="perf-track"><i style="width:${xpPct}%"></i></div>
          <div class="tiny">${(p.level || 1) >= LEVEL_CAP ? 'Максимальный уровень' : 'До следующего уровня: ' + (xpNeed - (p.xp || 0)) + ' XP'}${p.ovr >= p.pot ? ' · потенциал достигнут' : ''}</div>
        </div>
      </div>
      <div class="card">
        <h3>Атрибуты</h3>
        ${attrRowsHtml()}
        <div class="tiny" style="margin-top:8px">Ключевые атрибуты позиции влияют на рейтинг сильнее. Опыт растёт от матчей, голов и тренировок; очки навыков тратьте на вкладке «Прокачка».</div>
      </div>
    </div>
    <div class="grid cols-2" style="margin-top:16px">
      <div class="card">
        <h3>Состояние</h3>
        <div class="small" style="line-height:1.9">
          <div style="display:flex;justify-content:space-between"><span class="muted">Форма</span><span class="num strong">${Math.round(p.form)}%</span></div>
          <div class="perf-track" style="margin-bottom:8px"><i class="${p.form >= 85 ? '' : p.form >= 70 ? 'mid' : 'low'}" style="width:${Math.round(p.form)}%"></i></div>
          <div style="display:flex;justify-content:space-between"><span class="muted">Готовность</span><span class="num strong">${Math.round(p.fitness)}%</span></div>
          <div class="perf-track"><i class="${p.fitness >= 80 ? '' : p.fitness >= 55 ? 'mid' : 'low'}" style="width:${Math.round(p.fitness)}%"></i></div>
        </div>
        <div class="tiny" style="margin-top:8px">Низкая готовность и форма снижают оценки в матче.</div>
      </div>
      <div class="card">
        <h3>Сезон ${S.seasonNumber} · ${S.year}</h3>
        <div class="tile-grid">
          <div class="tile"><b>${s.apps}</b><span>матчей</span></div>
          <div class="tile"><b>${s.goals}</b><span>голов</span></div>
          <div class="tile"><b>${s.assists}</b><span>пасов</span></div>
          <div class="tile"><b>${avgOf(s) || '—'}</b><span>ср. оценка</span></div>
        </div>
        <div class="tiny" style="margin-top:10px">Лучший игрок матча (×${s.motm}) · Сборная: ${p.nt.caps} матчей, ${p.nt.goals} голов</div>
      </div>
    </div>`;
}

/* ---------- 4.3a. Прокачка игрока ---------- */

function buildGrowthView() {
  const p = S.player;
  const need = xpNeedForLevel(p.level || 1);
  const pct = (p.level || 1) >= LEVEL_CAP ? 100 : clamp(Math.round(((p.xp || 0) / need) * 100), 0, 100);
  const ratingLevel = p.ovr >= 80 ? 'high' : p.ovr >= 65 ? 'mid' : 'low';
  const weights = posInfo(p.pos).weights;
  const attrCards = ATTR_KEYS.map((key) => {
    const val = p.attrs[key] || 0;
    const strong = (weights[key] || 0) >= 0.3;
    const blockedPot = p.ovr >= p.pot;
    const disabled = (p.sp || 0) < 1 || val >= 99 || blockedPot;
    const btnText = val >= 99 ? 'Максимум' : blockedPot ? 'Потенциал достигнут' : '+1 за 1 ОН';
    return `<div class="growth-attr ${strong ? 'strong' : ''}">
      <div class="ga-head"><span class="ga-label">${ATTR_LABEL[key]}${strong ? ' <span class="tiny">(ключевой)</span>' : ''}</span><span class="ga-val">${val}</span></div>
      <div class="rating-bar"><i style="width:${clamp(val, 0, 100)}%"></i></div>
      <div class="tiny ga-desc">${ATTR_DESC[key]}</div>
      <button type="button" class="btn btn-primary btn-sm ga-btn" data-action="upgrade-attr" data-attr="${key}" ${disabled ? 'disabled' : ''}>${btnText}</button>
    </div>`;
  }).join('');
  const weekKey = `${S.seasonNumber}:${S.season.eventIndex}`;
  const trainingDone = p.trainingWeek === weekKey;
  const drills = TRAINING_DRILLS.map((d) => `<button type="button" class="growth-drill" data-action="train" data-drill="${d.id}" ${trainingDone ? 'disabled' : ''}>
    <b>${d.name}</b><small>${d.hint} · +${d.xp} XP</small>
  </button>`).join('');
  const lastTraining = p.lastTraining
    ? `<div class="tiny" style="margin-top:10px">Последняя тренировка: <b>${esc(p.lastTraining.drill)}</b> · +${p.lastTraining.xp} XP${p.lastTraining.levels ? ' · новый уровень!' : ''}</div>`
    : '';
  return `<div class="view-head"><h1>Прокачка</h1><span class="sub">Уровень, очки навыков и развитие атрибутов</span></div>
    <div class="grid cols-2">
      <div class="card">
        <h3>Уровень и опыт</h3>
        <div class="growth-top">
          <div class="growth-level"><b>${p.level || 1}</b><span>уровень</span></div>
          <div style="flex:1;min-width:180px">
            <div class="small muted" style="display:flex;justify-content:space-between;gap:10px"><span>Опыт: <b class="strong num">${p.xp || 0} / ${need} XP</b></span><span>Всего: ${p.xpTotal || 0} XP</span></div>
            <div class="perf-track"><i style="width:${pct}%"></i></div>
            <div class="tiny" style="margin-top:6px">${(p.level || 1) >= LEVEL_CAP ? 'Максимальный уровень' : 'До следующего уровня — ' + (need - (p.xp || 0)) + ' XP'}</div>
          </div>
          <div class="growth-sp"><b>${p.sp || 0}</b><span>очков навыков</span></div>
        </div>
        <div class="tiny" style="margin-top:12px;line-height:1.55">Опыт дают матчи, голы, передачи, высокая оценка, решения на поле и тренировки. Каждый новый уровень приносит 1 очко навыков.</div>
      </div>
      <div class="card">
        <h3>Рейтинг и потенциал</h3>
        <div class="small muted">Рейтинг <b class="strong num">${p.ovr}</b> из потенциала <b class="strong num">${p.pot}</b></div>
        <div class="perf-track"><i class="${ratingLevel}" style="width:${Math.round((p.ovr / p.pot) * 100)}%"></i></div>
        <div class="tile-grid" style="margin-top:12px">
          <div class="tile"><b>${p.ovr}</b><span>рейтинг</span></div>
          <div class="tile"><b>${p.pot}</b><span>потенциал</span></div>
          <div class="tile"><b>${p.level || 1}</b><span>уровень</span></div>
          <div class="tile"><b>${p.sp || 0}</b><span>очки навыков</span></div>
        </div>
        <div class="tiny" style="margin-top:8px">${p.ovr >= p.pot ? 'Потенциал достигнут: улучшения атрибутов недоступны.' : 'Прокачка ограничена потенциалом: рейтинг не поднимется выше ' + p.pot + '.'}</div>
      </div>
    </div>
    <div class="card" style="margin-top:16px">
      <h3>Атрибуты</h3>
      <div class="growth-grid">${attrCards}</div>
      <div class="tiny" style="margin-top:10px">Стоимость улучшения — 1 очко навыков за +1. Ключевые атрибуты роли сильнее влияют на общий рейтинг и на выборы в матче.</div>
    </div>
    <div class="card" style="margin-top:16px">
      <h3>Тренировки</h3>
      <div class="growth-drills">${drills}</div>
      <div class="tiny" style="margin-top:8px">${trainingDone ? 'Тренировка на этой неделе уже выполнена. Следующая будет доступна после следующего матча или события.' : 'Одна тренировка в неделю: выберите направление и получите опыт.'}</div>
      ${lastTraining}
    </div>`;
}

/* ---------- 4.4. Таблица и кубок ---------- */

function buildCupHtml() {
  const cup = S.season.cup;
  const roundsHtml = cup.rounds.map((rd) => {
    if (!rd.pairs.length) return '';
    const pairs = rd.pairs.map((pair) => {
      const home = clubInfo(pair.home);
      const away = clubInfo(pair.away);
      const isMe = pair.home === myClubId() || pair.away === myClubId();
      let sc = '—';
      if (pair.played) {
        sc = `${pair.hs}:${pair.as}`;
        if (pair.hs === pair.as) sc += ` <span class="tiny">пен. ${pair.pensH}:${pair.pensA}</span>`;
      }
      return `<div class="cup-pair ${isMe ? 'me-row' : ''}">
        <span class="nm home ${pair.played && pair.winner === pair.home ? 'won' : ''}">${esc(home.name)}</span>
        <span class="sc">${sc}</span>
        <span class="nm away ${pair.played && pair.winner === pair.away ? 'won' : ''}">${esc(away.name)}</span>
      </div>`;
    }).join('');
    const champ = rd.done && !cup.rounds[cup.rounds.indexOf(rd) + 1] && cup.champion
      ? ` · победитель: ${esc(clubInfo(cup.champion).name)}` : '';
    return `<div class="cup-round"><h4>${esc(rd.name)}${champ}</h4>${pairs}</div>`;
  }).join('');
  return roundsHtml ? `<div class="cup-rounds">${roundsHtml}</div>` : '<p class="muted small">Кубок ещё не начался.</p>';
}

function ensureWorldViewSelection() {
  if (!S || !S.world) return null;
  const countries = WORLD_COUNTRIES.filter((c) => worldLeaguesForCountry(c.idx).length);
  if (!countries.length) return null;
  if (WORLD_VIEW_COUNTRY == null || !countries.some((c) => c.idx === WORLD_VIEW_COUNTRY)) {
    WORLD_VIEW_COUNTRY = countries.some((c) => c.idx === S.country.idx) ? S.country.idx : countries[0].idx;
  }
  const leagues = worldLeaguesForCountry(WORLD_VIEW_COUNTRY);
  if (!WORLD_VIEW_LEAGUE || !leagues.some((l) => l.id === WORLD_VIEW_LEAGUE)) {
    WORLD_VIEW_LEAGUE = leagues[0].id;
  }
  return { countries, leagues, league: S.world.leagues[WORLD_VIEW_LEAGUE] };
}

function buildWorldTableView() {
  if (!S || !S.world) return '';
  const sel = ensureWorldViewSelection();
  if (!sel) return '';
  const wl = sel.league;
  const countryOpts = sel.countries.map((c) => `<option value="${c.idx}" ${c.idx === WORLD_VIEW_COUNTRY ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const leagueOpts = sel.leagues.map((l) => `<option value="${l.id}" ${l.id === WORLD_VIEW_LEAGUE ? 'selected' : ''}>${esc(l.name)} · ${l.ids.length} кл.</option>`).join('');
  const rows = sortedWorldTable(wl.id).map((r, i) => `<tr>
    <td class="num"><b>${i + 1}</b></td>
    <td><div style="display:flex;align-items:center;gap:8px">${crestHtml(clubInfo(r.id), 22)}<b>${esc(r.name)}</b></div></td>
    <td class="num">${r.played}</td>
    <td class="num">${r.w}</td>
    <td class="num">${r.d}</td>
    <td class="num">${r.l}</td>
    <td class="num">${r.gf}</td>
    <td class="num">${r.ga}</td>
    <td class="num">${r.gd > 0 ? '+' : ''}${r.gd}</td>
    <td class="num"><b>${r.pts}</b></td>
  </tr>`).join('');
  const leagueCount = Object.keys(S.world.leagues).length;
  const teamCount = Object.values(S.world.leagues).reduce((sum, l) => sum + l.ids.length, 0);
  const cupText = wl.cupWinner
    ? `<b>${esc((clubInfo(wl.cupWinner) || {}).name || '—')}</b>`
    : 'ещё не завершён';
  return `<div class="card" style="margin-top:16px">
    <div style="display:flex;justify-content:space-between;gap:14px;align-items:flex-end;flex-wrap:wrap">
      <div>
        <h3 style="margin-bottom:2px">Другие лиги мира</h3>
        <div class="tiny">${leagueCount} лиг · ${teamCount} клубов в фоновой симуляции</div>
      </div>
      <div class="start-select-row" style="flex:1 1 420px;max-width:640px">
        <div class="coach-input-wrap">
          <label for="world-country-select">Страна</label>
          <select id="world-country-select" class="start-select">${countryOpts}</select>
        </div>
        <div class="coach-input-wrap">
          <label for="world-league-select">Дивизион</label>
          <select id="world-league-select" class="start-select">${leagueOpts}</select>
        </div>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px">
      <div class="small muted"><b>${esc(wl.name)}</b> · ${esc(WORLD_COUNTRIES[wl.c]?.name || '')} · тур ${wl.round} из ${wl.total}</div>
      <div class="tiny">Кубок дивизиона: ${cupText}</div>
    </div>
    <div style="overflow-x:auto;margin-top:8px">
      <table class="table">
        <thead><tr><th>#</th><th>Клуб</th><th style="text-align:center">И</th><th style="text-align:center">В</th><th style="text-align:center">Н</th><th style="text-align:center">П</th><th style="text-align:center">ГЗ</th><th style="text-align:center">ГП</th><th style="text-align:center">РГ</th><th style="text-align:center">О</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div class="tiny" style="margin-top:8px">Фоновая симуляция обновляется после каждого вашего тура: все остальные дивизионы мира, их таблицы и Кубки дивизионов.</div>
  </div>`;
}

function buildTableView() {
  const table = sortedTable();
  const rows = table.map((c, i) => {
    const place = i + 1;
    const gd = c.gf - c.ga;
    return `<tr class="${c.id === myClubId() ? 'me' : ''}">
      <td class="num"><b>${place}</b></td>
      <td><div style="display:flex;align-items:center;gap:8px">${crestHtml(clubInfo(c.id), 22)}<b>${esc(c.name)}</b>${c.id === myClubId() ? '<span class="badge green" style="margin-left:2px">вы</span>' : ''}</div></td>
      <td class="num">${c.played}</td>
      <td class="num">${c.w}</td>
      <td class="num">${c.d}</td>
      <td class="num">${c.l}</td>
      <td class="num">${c.gf}</td>
      <td class="num">${c.ga}</td>
      <td class="num">${gd > 0 ? '+' : ''}${gd}</td>
      <td class="num"><b>${c.pts}</b></td>
      <td><div style="display:flex;gap:3px;flex-wrap:nowrap">${formDots(c.form)}</div></td>
    </tr>`;
  }).join('');

  return `<div class="view-head"><h1>Таблица</h1><span class="sub">${esc(S.season.leagueName)} · сезон ${S.seasonNumber} (${S.year})</span></div>
    <div class="card" style="overflow-x:auto">
      <table class="table">
        <thead><tr><th>#</th><th>Клуб</th><th style="text-align:center">И</th><th style="text-align:center">В</th><th style="text-align:center">Н</th><th style="text-align:center">П</th><th style="text-align:center">ГЗ</th><th style="text-align:center">ГП</th><th style="text-align:center">РГ</th><th style="text-align:center">О</th><th>Форма</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="tiny" style="margin-top:10px">${S.season.leagueIdx < S.leagues.length - 1 ? '1-е место — чемпион и повышение в классе' : '1-е место — чемпион'} · ${S.season.leagueIdx > 0 ? `<b>${sortedTable().length}</b>-е место — понижение` : 'понижения из низшего дивизиона нет'}. Кубок — отдельный турнир внутри лиги.</div>
    </div>
    ${buildWorldTableView()}
    <div class="card" style="margin-top:16px">
      <h3>Кубок · сетка</h3>
      ${buildCupHtml()}
    </div>`;
}

/* ---------- 4.4a. Международные турниры ---------- */

function intlClubPairHtml(pair) {
  const home = clubInfo(pair.home);
  const away = clubInfo(pair.away);
  const me = pair.home === myClubId() || pair.away === myClubId();
  let sc = '—';
  if (pair.played) {
    sc = `${pair.hs}:${pair.as}`;
    if (pair.hs === pair.as) sc += ` <span class="tiny">пен. ${pair.pensH}:${pair.pensA}</span>`;
  }
  return `<div class="cup-pair ${me ? 'me-row' : ''}">
    <span class="nm home ${pair.played && pair.winner === pair.home ? 'won' : ''}">${esc(home ? home.name : pair.home)}</span>
    <span class="sc">${sc}</span>
    <span class="nm away ${pair.played && pair.winner === pair.away ? 'won' : ''}">${esc(away ? away.name : pair.away)}</span>
  </div>`;
}

function intlNatPairHtml(pair, tour) {
  const home = nationName(pair.home);
  const away = nationName(pair.away);
  const me = tour && tour.playerIn && (pair.home === playerNationIdx() || pair.away === playerNationIdx());
  let sc = '—';
  if (pair.played) {
    sc = `${pair.hs}:${pair.as}`;
    if (pair.hs === pair.as) sc += ` <span class="tiny">пен. ${pair.pensH}:${pair.pensA}</span>`;
  }
  return `<div class="cup-pair ${me ? 'me-row' : ''}">
    <span class="nm home ${pair.played && pair.winner === pair.home ? 'won' : ''}">${esc(home)}</span>
    <span class="sc">${sc}</span>
    <span class="nm away ${pair.played && pair.winner === pair.away ? 'won' : ''}">${esc(away)}</span>
  </div>`;
}

function tournamentRoundsHtml(tour, pairHtml) {
  const rounds = (tour.rounds || []).map((rd) => {
    if (!rd.pairs || !rd.pairs.length) return '';
    const body = rd.pairs.map((pair) => pairHtml(pair, tour)).join('');
    return `<div class="cup-round"><h4>${esc(rd.name)}${rd.done ? ' · завершён' : ''}</h4>${body}</div>`;
  }).join('');
  return rounds ? `<div class="cup-rounds">${rounds}</div>` : '<p class="muted small">Сетка ещё не сформирована.</p>';
}

function buildTournamentsView() {
  if (!S || !S.world) return '';
  const intl = S.world.intl || {};
  const clubComps = ['ucl', 'uel', 'uecl', 'libertadores'].map((id) => intl[id]).filter(Boolean);
  const natInfo = S.world.nationals || { year: S.year, comps: {} };
  const natComps = Object.values(natInfo.comps || {});

  const clubCards = clubComps.length ? clubComps.map((comp) => {
    const w = comp.winner ? clubInfo(comp.winner) : null;
    const r = comp.runnerUp != null ? clubInfo(comp.runnerUp) : null;
    const state = w
      ? `<span class="badge gold">Победитель: ${esc(w.name)}</span>`
      : `<span class="badge blue">Этап ${Math.min(comp.roundsDone + 1, comp.totalRounds)} из ${comp.totalRounds}</span>`;
    const sub = w && r ? `Финалист: ${esc(r.name)}` : (comp.region === 'CONMEBOL' ? 'Южная Америка' : 'Европа');
    return `<div class="card tournament-card">
      <div class="tournament-head"><h3 style="margin:0">${esc(comp.name)}</h3>${state}</div>
      <div class="tiny" style="margin:4px 0 10px">${sub}</div>
      ${tournamentRoundsHtml(comp, intlClubPairHtml)}
    </div>`;
  }).join('') : '<div class="card"><p class="muted small">Международные клубные турниры ещё не созданы.</p></div>';

  const natCards = natComps.length ? natComps.map((tour) => {
    const w = tour.winner != null ? nationName(tour.winner) : null;
    const r = tour.runnerUp != null ? nationName(tour.runnerUp) : null;
    const state = w
      ? `<span class="badge gold">Победитель: ${esc(w)}</span>`
      : `<span class="badge purple">Идёт турнир</span>`;
    const playerBadge = tour.playerIn ? '<span class="badge green">Ваша сборная</span>' : '';
    const sub = w && r
      ? `Финалист: ${esc(r)} · сборных: ${tour.teams.length}`
      : `Раунд ${Math.min(tour.roundsDone + 1, tour.totalRounds)} из ${tour.totalRounds} · сборных: ${tour.teams.length}`;
    return `<div class="card tournament-card">
      <div class="tournament-head"><h3 style="margin:0">${esc(tour.name)} ${tour.year || ''}</h3><div style="display:flex;gap:6px;flex-wrap:wrap">${playerBadge}${state}</div></div>
      <div class="tiny" style="margin:4px 0 10px">${sub}</div>
      ${tournamentRoundsHtml(tour, intlNatPairHtml)}
    </div>`;
  }).join('') : (() => {
    const upcoming = [];
    for (let y = S.year + 1; y <= S.year + 12 && upcoming.length < 4; y++) {
      if (isWorldCupYear(y)) upcoming.push(`ЧМ-${y}`);
      if (isEuroYear(y)) upcoming.push(`ЧЕ-${y}`);
    }
    return `<div class="card"><p class="tournament-empty">В сезоне ${S.seasonNumber} (${S.year}) турниров сборных нет.${upcoming.length ? '<br>Ближайшие: <b>' + upcoming.map(esc).join(', ') + '</b>.' : ''}</p></div>`;
  })();

  const hist = Array.isArray(S.tournamentHistory) ? S.tournamentHistory : [];
  const histHtml = hist.length ? `<div class="card" style="margin-top:16px">
    <h3>Прошлые сезоны · кто что выиграл</h3>
    ${hist.slice(0, 3).map((entry) => `<div class="history-season">
      <b>Сезон ${entry.season} (${entry.year})</b>
      <div class="winner-badges">${(entry.winners || []).map((w) => `<span class="badge ${w.group === 'Турниры сборных' ? 'purple' : w.group === 'Международные клубные турниры' ? 'gold' : 'blue'}">${esc(w.title || w.comp)}: ${esc(w.winner)}</span>`).join(' ')}</div>
    </div>`).join('')}
  </div>` : '';

  return `<div class="view-head"><h1>Турниры</h1><span class="sub">Международные клубные турниры и сборные · сезон ${S.seasonNumber} (${S.year})</span></div>
    <div class="card" style="margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap">
        <div><h3 style="margin:0">Международные клубные турниры</h3><div class="tiny" style="margin-top:3px">Лига чемпионов, Лига Европы, Лига конференций и Копа Либертадорес обновляются по ходу сезона.</div></div>
        <div class="tiny">Сезон ${S.seasonNumber} · ${S.year}</div>
      </div>
    </div>
    <div class="grid cols-2">${clubCards}</div>
    <div class="view-head" style="margin-top:26px"><h2 style="margin:0;font-size:20px">Турниры сборных</h2><span class="sub">${S.year}</span></div>
    <div class="grid cols-2">${natCards}</div>
    ${histHtml}`;
}

/* ---------- 4.5. Календарь ---------- */

function eventResultHtml(ev) {
  const res = ev.result;
  if (!ev.played || !res) return '';
  if (res.bye) return `<div class="st" style="text-align:right">пропуск тура</div>`;
  if (res.skipped) {
    return `<div class="st" style="text-align:right">пропуск (травма)</div>`;
  }
  const isNt = ev.type === 'nt';
  const my = isNt ? res.hs : (res.isHome ? res.hs : res.as);
  const opp = isNt ? res.as : (res.isHome ? res.as : res.hs);
  let cls = my > opp ? 'won' : my < opp ? 'lost' : 'draw';
  if (isNt && res.win != null) cls = res.win ? 'won' : 'lost';
  const pen = isNt && res.pensH != null ? ` <span class="tiny">пен. ${res.pensH}:${res.pensA}</span>` : '';
  let html = `<div class="res ${cls}">${res.hs}:${res.as}${pen}</div>`;
  const bits = [];
  if (res.myGoals) bits.push(`голы: ${res.myGoals}`);
  if (res.myAssists) bits.push(`пасы: ${res.myAssists}`);
  if (res.rating != null) bits.push(`оценка ${res.rating}`);
  bits.push(isNt ? (ev.tournament && res.win === false ? 'сборная · вылет' : 'сборная') : res.isHome ? 'дома' : 'в гостях');
  html += `<div class="st">${bits.join(' · ')}</div>`;
  return html;
}

function buildCalendarView() {
  const me = myClub();
  const season = S.season;
  const items = season.events.map((ev, i) => {
    const played = ev.played;
    const isNext = i === season.eventIndex && S.phase === 'season';
    let rndHtml = '<b>—</b><span>Матч</span>';
    let fixtureHtml = '';
    let resHtml = '';

    if (ev.type === 'league') {
      const f = season.schedule[ev.round].find((x) => x[0] === myClubId() || x[1] === myClubId());
      rndHtml = `<b>${ev.round + 1}</b><span>Тур</span>`;
      if (f) {
        const isHome = f[0] === myClubId();
        const opp = clubInfo(isHome ? f[1] : f[0]);
        fixtureHtml = `<b>${esc(isHome ? me.name : opp.name)} — ${esc(isHome ? opp.name : me.name)}</b><small>${esc(season.leagueName)} · ${isHome ? 'дома' : 'в гостях'}</small>`;
        resHtml = eventResultHtml(ev);
      } else {
        fixtureHtml = `<b>Пропуск тура</b><small>${esc(season.leagueName)} · ваш клуб отдыхает</small>`;
        resHtml = ev.played ? eventResultHtml(ev) : '';
      }
    } else if (ev.type === 'cup') {
      const rd = season.cup.rounds[ev.round];
      rndHtml = `<b>К</b><span>Кубок</span>`;
      const pair = rd.pairs.find((p) => p.home === myClubId() || p.away === myClubId());
      if (pair) {
        const isHome = pair.home === myClubId();
        const opp = clubInfo(isHome ? pair.away : pair.home);
        fixtureHtml = `<b>${esc(isHome ? me.name : opp.name)} — ${esc(isHome ? opp.name : me.name)}</b><small>Кубок · ${esc(rd.name)}</small>`;
        if (pair.played) {
          const won = pair.winner === myClubId();
          const pen = pair.hs === pair.as ? ` <span class="tiny">пен. ${isHome ? pair.pensH : pair.pensA}:${isHome ? pair.pensA : pair.pensH}</span>` : '';
          resHtml = `<div class="res ${won ? 'won' : 'lost'}">${pair.hs}:${pair.as}${pen}</div><div class="st">${won ? 'прошли' : 'вылет'}</div>`;
        }
      } else {
        fixtureHtml = `<b>Кубок · ${esc(rd.name)}</b><small>ваш клуб не участвует в этом раунде</small>`;
        resHtml = rd.done ? `<div class="st">вне турнира</div>` : '';
      }
    } else if (ev.type === 'nt') {
      const info = nationalEventInfo(ev);
      rndHtml = `<b>СБ</b><span>Сборная</span>`;
      fixtureHtml = `<b>${esc(nationName(playerNationIdx()))} — ${esc(info.name)}</b><small>${esc(ev.tournament ? info.label : 'Товарищеский матч сборной')}</small>`;
      resHtml = eventResultHtml(ev);
    }

    return `<div class="cal-item ${played ? 'done' : ''} ${isNext ? 'next' : ''}">
      <div class="rnd">${rndHtml}</div>
      <div class="fixture">${fixtureHtml}</div>
      <div>${resHtml || `<div class="st">${isNext ? 'следующий' : played ? 'завершён' : 'впереди'}</div>`}</div>
    </div>`;
  }).join('');

  return `<div class="view-head"><h1>Календарь</h1><span class="sub">Сезон ${S.seasonNumber} · ${season.schedule.length} туров, Кубок${season.ntOpponents.length ? ', сборная' : ''}</span></div>
    <div class="card"><div class="cal-list">${items}</div></div>`;
}

/* ---------- 4.6. Карьера ---------- */

function contractCardHtml() {
  const p = S.player;
  const c = p.contract;
  const free = !!S.freeAgent || !c;
  const value = playerMarketValue();
  const years = contractYearsLeft();
  const badge = free
    ? '<span class="badge red">Свободный агент</span>'
    : S.transferRequested
      ? '<span class="badge gold">Трансфер запрошен</span>'
      : '<span class="badge green">Контракт действует</span>';
  const actionBtn = !free && S.phase === 'season'
    ? `<div style="margin-top:12px"><button type="button" class="btn btn-gold btn-sm" data-action="request-transfer" ${S.transferRequested ? 'disabled' : ''}>${S.transferRequested ? 'Трансфер запрошен' : 'Запросить трансфер'}</button></div>`
    : '';
  return `<div class="card" style="margin-bottom:16px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">
      <h3 style="margin:0">Контракт и переход</h3>${badge}
    </div>
    <div class="grid cols-2" style="gap:14px">
      <div class="small" style="line-height:1.9">
        <div style="display:flex;justify-content:space-between;gap:10px"><span class="muted">Клуб</span><b>${free ? '—' : esc(myClub().name)}</b></div>
        <div style="display:flex;justify-content:space-between;gap:10px"><span class="muted">Контракт</span><span>${c ? `до конца сезона ${c.endSeason} · осталось ${years} сез.` : 'не заключён'}</span></div>
        <div style="display:flex;justify-content:space-between;gap:10px"><span class="muted">Зарплата</span><b>${c ? fmtM(c.salary) + ' / сезон' : '—'}</b></div>
        <div style="display:flex;justify-content:space-between;gap:10px"><span class="muted">Подъёмные</span><span>${c ? fmtM(c.bonus) : '—'}</span></div>
        <div style="display:flex;justify-content:space-between;gap:10px"><span class="muted">Бонус за гол</span><span>${c ? fmtM(c.goalBonus) : '—'}</span></div>
      </div>
      <div class="small" style="line-height:1.9">
        <div style="display:flex;justify-content:space-between;gap:10px"><span class="muted">Отступные</span><span>${c && c.releaseClause > 0 ? fmtM(c.releaseClause) : 'нет'}</span></div>
        <div style="display:flex;justify-content:space-between;gap:10px"><span class="muted">Рыночная стоимость</span><b>${fmtM(value)}</b></div>
        <div style="display:flex;justify-content:space-between;gap:10px"><span class="muted">Заработано бонусов</span><span>${fmtM(p.career.earnings || 0)}</span></div>
        <div style="display:flex;justify-content:space-between;gap:10px"><span class="muted">Статус перехода</span><span>${free ? 'свободен' : S.transferRequested ? 'запрошен' : 'в клубе'}</span></div>
        <div class="tiny" style="margin-top:6px">${free ? 'Подпишите контракт с клубом в трансферном окне на вкладке «Обзор».' : S.phase === 'offseason' ? 'Трансферное окно открыто: предложения и переговоры — на вкладке «Обзор».' : 'Запросите трансфер, чтобы клубы активнее выходили на вас в межсезонье.'}</div>
      </div>
    </div>
    ${actionBtn}
  </div>`;
}

function buildCareerView() {
  const p = S.player;
  const c = p.career;
  const histRows = S.history.length
    ? [...S.history].reverse().map((h) => `<tr>
        <td>Сезон ${h.season} <span class="tiny">(${h.year})</span></td>
        <td><div style="display:flex;align-items:center;gap:7px">${crestHtml(clubInfo(h.clubId), 20)}<span>${esc(h.clubName)}</span></div></td>
        <td>${esc(shortLeague(h.leagueName))} · ${h.place}-е</td>
        <td class="num">${h.apps}</td>
        <td class="num"><b>${h.goals}</b></td>
        <td class="num">${h.assists}</td>
        <td class="num">${h.avg || '—'}</td>
        <td>${h.honours.length ? h.honours.map((t) => `<span class="badge gold">${esc(t)}</span>`).join(' ') : '<span class="tiny">—</span>'}</td>
      </tr>`).join('')
    : '<tr><td colspan="8" class="muted small">Первый сезон ещё идёт — история появится после его окончания.</td></tr>';

  const honours = S.honours.length
    ? S.honours.map((h) => `<span class="award-chip trophy" title="Сезон ${h.season}">★ ${esc(h.title)}</span>`).join('')
    : '<p class="muted small">Пока ни одного трофея. Всё впереди!</p>';

  const canRetire = S.phase === 'offseason';
  return `<div class="view-head"><h1>Карьера</h1><span class="sub">${esc(p.name)} · ${p.age} лет · ${posInfo(p.pos).name}</span></div>
    <div class="card" style="margin-bottom:16px">
      <div class="player-hero">
        ${playerAvatar()}
        <div class="who">
          <b>${esc(p.name)}</b>
          <small><span class="pos-badge pos-${posInfo(p.pos).group}">${posInfo(p.pos).label}</span> ${posInfo(p.pos).name} · ${p.age} лет · ${esc(styleInfo(p.style).name)} · рейтинг ${p.ovr}/${p.pot}</small>
          <small style="margin-top:6px">Трофеи: ${p.trophies.league} чемпионств · ${p.trophies.cup} кубков · ${p.trophies.boot} бомбардирских титулов · ${p.trophies.mvp} наград «Лучший игрок»</small>
        </div>
      </div>
      <div class="tile-grid" style="margin-top:16px">
        <div class="tile"><b>${c.apps}</b><span>матчей</span></div>
        <div class="tile"><b>${c.goals}</b><span>голов</span></div>
        <div class="tile"><b>${c.assists}</b><span>пасов</span></div>
        <div class="tile"><b>${careerAvg() || '—'}</b><span>ср. оценка</span></div>
        <div class="tile"><b>${c.motm}</b><span>лучший игрок</span></div>
        <div class="tile"><b>${p.nt.caps}</b><span>матчей за сборную</span></div>
        <div class="tile"><b>${p.nt.goals}</b><span>голов за сборную</span></div>
        <div class="tile"><b>${c.seasons}</b><span>сезонов</span></div>
      </div>
    </div>
    ${contractCardHtml()}
    <div class="card" style="margin-bottom:16px">
      <h3>Награды и трофеи</h3>
      <div>${honours}</div>
    </div>
    <div class="card" style="margin-bottom:16px;overflow-x:auto">
      <h3>История сезонов</h3>
      <table class="table">
        <thead><tr><th>Сезон</th><th>Клуб</th><th>Лига</th><th style="text-align:center">И</th><th style="text-align:center">Г</th><th style="text-align:center">П</th><th style="text-align:center">Ср.</th><th>Награды</th></tr></thead>
        <tbody>${histRows}</tbody>
      </table>
    </div>
    <div class="card">
      <h3>Завершение карьеры</h3>
      <p class="muted small" style="line-height:1.55;margin:0 0 12px">${canRetire
        ? 'Можно объявить о завершении карьеры в межсезонье — итоги останутся в истории. В ${RETIRE_AGE} лет карьеру завершает автоматически.'
        : 'Завершить карьеру можно в межсезонье. В ' + RETIRE_AGE + ' лет футболист уходит из футбола автоматически.'}</p>
      <button type="button" class="btn btn-danger btn-sm" data-action="ask-retire" ${canRetire ? '' : 'disabled'}>Завершить карьеру</button>
    </div>`;
}

function shortLeague(name) {
  return name || '';
}

/* ---------- 4.7. Экран завершения карьеры ---------- */

function renderRetired() {
  const el = appEl();
  if (!el) return;
  const p = S.player;
  const c = p.career;
  const hist = S.history.slice(-8).reverse();
  const honours = S.honours.map((h) => `<span class="award-chip trophy" title="Сезон ${h.season}">★ ${esc(h.title)}</span>`).join('');
  el.innerHTML = `<div class="final-screen">
    <div class="final-card">
      <span class="kicker">Карьера завершена</span>
      <h1>${c.goals >= 200 ? 'Легенда футбола' : c.goals >= 80 ? 'Выдающийся форвард' : c.apps >= 100 ? 'Ветеран с большой историей' : 'Спасибо за игру'}</h1>
      <p>${esc(p.name)}, ${p.age} лет · ${posInfo(p.pos).name}. Вы провели ${c.seasons} сезонов, сыграли ${c.apps} матчей и забили ${c.goals} голов.</p>
      <div class="trophy-box">
        <div class="trophy-cell"><b>${c.apps}</b><span>матчей</span></div>
        <div class="trophy-cell"><b>${c.goals}</b><span>голов</span></div>
        <div class="trophy-cell"><b>${c.assists}</b><span>пасов</span></div>
        <div class="trophy-cell"><b>${careerAvg() || '—'}</b><span>ср. оценка</span></div>
        <div class="trophy-cell"><b>${p.nt.caps}</b><span>за сборную</span></div>
      </div>
      <div style="margin-bottom:16px">${honours || '<span class="muted small">Без крупных наград — но история всё равно ваша.</span>'}</div>
      ${hist.length ? `<div class="card tight" style="text-align:left;margin-bottom:16px">
        <h3>Последние сезоны</h3>
        <table class="table"><tbody>
          ${hist.map((h) => `<tr><td>Сезон ${h.season} (${h.year})</td><td>${esc(h.clubName)}</td><td>${esc(shortLeague(h.leagueName))} · ${h.place}-е</td><td class="num">${h.goals} г.</td><td class="num">${h.assists} п.</td><td class="num">${h.avg || '—'}</td></tr>`).join('')}
        </tbody></table>
      </div>` : ''}
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <button type="button" class="btn btn-primary" data-action="go-new-career">Начать новую карьеру</button>
        <button type="button" class="btn btn-ghost" data-action="to-menu">В меню</button>
      </div>
    </div>
  </div>`;
}

/* ---------- 4.8. Экран матча ---------- */

function logLineHtml(entry) {
  const min = entry.minute ? entry.minute + "'" : '';
  return `<div class="log-line ${entry.cls}"><span class="min">${min}</span><span>${esc(entry.text)}</span></div>`;
}

/** Сила команд по атаке/защите с учётом позиции и уровня игрока. */
function matchPower() {
  const homeId = MV.home;
  const awayId = MV.away;
  const lvl = MV.playerLvl;
  const grp = posInfo(S.player.pos).group;
  const diff = difficultyMod();
  if (MV.type === 'nt') {
    const myNat = clamp(lerp(nationRating(playerNationIdx()), lvl, 0.35), 40, 99);
    const opp = clamp(Number(MV.oppRating) || 76, 40, 99);
    let myAtk = myNat + 3, myDef = myNat + 2;
    const oppAtk = opp + 3, oppDef = opp + 2;
    if (grp === 'FWD' || grp === 'MID') myAtk += 2.5;
    if (grp === 'GK' || grp === 'DEF') myDef += 2.5;
    return {
      homeAtk: clamp(myAtk, 40, 99), homeDef: clamp(myDef, 40, 99),
      awayAtk: clamp(oppAtk, 40, 99), awayDef: clamp(oppDef, 40, 99),
    };
  }
  const clubAtk = (id) => {
    if (!id) return clamp(76 + diff.ratingDelta, 30, 99);
    let base = matchClubRating(id);
    if (id === myClubId()) base = lerp(base, lvl, 0.55);
    return base;
  };
  let homeAtk = clubAtk(homeId) + 3;
  let homeDef = clubAtk(homeId) + 2;
  let awayAtk = clubAtk(awayId) + 3;
  let awayDef = clubAtk(awayId) + 2;
  if (homeId === myClubId()) {
    if (grp === 'FWD' || grp === 'MID') homeAtk += 2.5;
    if (grp === 'GK' || grp === 'DEF') homeDef += 2.5;
  }
  if (awayId === myClubId()) {
    if (grp === 'FWD' || grp === 'MID') awayAtk += 2.5;
    if (grp === 'GK' || grp === 'DEF') awayDef += 2.5;
  }
  homeAtk = clamp(homeAtk, 40, 99); homeDef = clamp(homeDef, 40, 99);
  awayAtk = clamp(awayAtk, 40, 99); awayDef = clamp(awayDef, 40, 99);
  return { homeAtk, homeDef, awayAtk, awayDef };
}

function lerp(a, b, t) { return a + (b - a) * t; }

function matchStatsHtml() {
  if (!MV) return '';
  const mine = MV.home === myClubId() ? 'home' : 'away';
  const myAtt = MV.stats[mine];
  const other = mine === 'home' ? 'away' : 'home';
  const oppAtt = MV.stats[other];
  return `<div class="live-stat"><b>${myAtt.onTarget}</b><span>ваши удары в створ</span></div>
    <div class="live-stat"><b>${oppAtt.onTarget}</b><span>удары соперника</span></div>
    <div class="live-stat"><b>${MV.perf}</b><span>ваша оценка на поле</span></div>`;
}

function buildMatchView() {
  if (!MV) return '<div class="card"><p class="muted">Матч ещё не начался.</p></div>';
  const homeTeam = MV.type === 'nt' ? { name: nationName(playerNationIdx()), badge: nationBadge(nationName(playerNationIdx()), 44) } : { name: clubInfo(MV.home).name, badge: crestHtml(clubInfo(MV.home), 44) };
  const awayTeam = MV.type === 'nt' ? { name: MV.oppName, badge: nationBadge(MV.oppName, 44) } : { name: clubInfo(MV.away).name, badge: crestHtml(clubInfo(MV.away), 44) };
  const label = MV.type === 'league' ? `Тур ${MV.round + 1} · ${esc(S.season.leagueName)}`
    : MV.type === 'cup' ? `Кубок · ${esc(S.season.cup.rounds[MV.round].name)}`
    : (MV.nationalLabel || `Сборная ${nationName(playerNationIdx())} · товарищеский матч`);
  const minuteText = MV.finished ? 'Финал' : MV.minute === 0 ? 'Старт' : MV.minute === 45 ? 'Перерыв' : MV.minute + "'";
  const minuteCls = MV.finished ? 'finished' : MV.minute === 45 ? 'halftime' : '';
  const dis = MV.finished ? 'disabled' : '';

  const controls = `<div class="match-controls">
    <div class="seg" aria-label="Скорость">
      <button type="button" class="${MV.speed === 1 ? 'active' : ''}" data-action="speed" data-speed="1" ${dis}>1×</button>
      <button type="button" class="${MV.speed === 2 ? 'active' : ''}" data-action="speed" data-speed="2" ${dis}>2×</button>
      <button type="button" class="${MV.speed === 4 ? 'active' : ''}" data-action="speed" data-speed="4" ${dis}>4×</button>
    </div>
    ${MV.finished ? '' : '<button type="button" class="btn btn-gold btn-sm" data-action="finish-fast">Доиграть</button>'}
  </div>`;

  let resultHtml = '';
  if (MV.finished) {
    const cls = MV.won ? 'green' : MV.drew ? 'gold' : 'red';
    let resultText = MV.won ? 'Победа!' : MV.drew ? 'Ничья' : 'Поражение';
    if (MV.type === 'cup') resultText = MV.won ? 'Выход в следующий раунд!' : 'Вылет из Кубка';
    if (MV.type === 'nt') {
      if (MV.knockout) {
        resultText = MV.won
          ? (MV.stageName === 'Финал' ? 'Победа в турнире!' : 'Выход в следующий раунд!')
          : 'Вылет из турнира';
      } else {
        resultText = MV.won ? 'Победа сборной!' : MV.drew ? 'Ничья в товарищеском матче' : 'Поражение сборной';
      }
    }
    const penText = MV.pens ? `<div class="small muted">Серия пенальти: ${MV.pens.pensH}:${MV.pens.pensA}</div>` : '';
    const motm = MV.motm ? '<span class="badge gold">Лучший игрок матча</span>' : '';
    resultHtml = `<div class="card tight" style="margin-top:14px">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between">
        <div>
          <div class="tiny">Итог матча</div>
          <b style="font-size:19px" class="${cls}">${resultText}</b> ${motm}
          ${penText}
          <div class="small muted" style="margin-top:4px">Голов: <b class="strong">${MV.myGoals}</b> · голевых пасов: <b class="strong">${MV.myAssists}</b> · оценка: <b class="gold">${MV.rating ?? '—'}</b></div>
          ${MV.xpGained != null ? `<div class="small muted" style="margin-top:4px">Опыт: <b class="gold">+${MV.xpGained} XP</b>${MV.levelUps ? ' · новый уровень!' : ''}</div>` : ''}
        </div>
        <button type="button" class="btn btn-primary" data-action="continue-match">Продолжить</button>
      </div>
    </div>`;
  }

  return `<div class="view-head"><h1>Матч</h1><span class="sub">${label}</span></div>
    <div class="card match-card"><div class="inner">
      <div class="fixture-head">
        <span class="tag">${label}</span>
        <span class="badge ${MV.finished ? '' : 'green'}">${MV.finished ? 'Матч завершён' : 'Идёт матч'}</span>
      </div>
      <div class="fixture-teams">
        <div class="team-side">${homeTeam.badge}<div><b>${esc(homeTeam.name)}</b><small>${MV.type === 'nt' ? (MV.isHome ? 'вы · дома' : 'вы · гости') : (MV.home === myClubId() ? 'вы' : 'хозяева')}</small></div></div>
        <div class="score-box">
          <div class="score num" id="match-score">${MV.homeScore} : ${MV.awayScore}</div>
          <span class="minute ${minuteCls}" id="match-minute">${minuteText}</span>
        </div>
        <div class="team-side away">${awayTeam.badge}<div><b>${esc(awayTeam.name)}</b><small>${MV.type === 'nt' ? (MV.isHome ? 'соперник · гости' : 'соперник · хозяева') : (MV.away === myClubId() ? 'вы' : 'гости')}</small></div></div>
      </div>
      ${controls}
      <div class="live-strip" id="match-stats">${matchStatsHtml()}</div>
      <div id="match-decision">${matchDecisionHtml()}</div>
      <div class="match-log" id="match-log">${MV.log.map(logLineHtml).join('')}</div>
    </div></div>
    ${resultHtml}`;
}

/* =====================================================================
   Часть 5: движок матча (симуляция, голевые события, оценка),
   модалки и обработчики — включая замену их на карьеру игрока.
   ===================================================================== */

let _timer = null;

function addMatchLog(cls, minute, text) {
  if (!MV) return;
  const entry = { cls: cls || 'info', minute: minute || 0, text: String(text) };
  MV.log.push(entry);
  const log = document.getElementById('match-log');
  if (log) {
    log.insertAdjacentHTML('beforeend', logLineHtml(entry));
    log.scrollTop = log.scrollHeight;
  }
}

function flashScore() {
  const el = document.getElementById('match-score');
  if (!el) return;
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
}

function updateMatchDom() {
  if (!MV) return;
  const sc = document.getElementById('match-score');
  if (sc) sc.textContent = `${MV.homeScore} : ${MV.awayScore}`;
  const minEl = document.getElementById('match-minute');
  if (minEl) {
    if (MV.finished) minEl.textContent = 'Финал';
    else if (MV.minute === 45) minEl.textContent = 'Перерыв';
    else minEl.textContent = MV.minute === 0 ? 'Старт' : MV.minute + "'";
    minEl.classList.toggle('finished', !!MV.finished);
    minEl.classList.toggle('halftime', !MV.finished && MV.minute === 45);
  }
  const stats = document.getElementById('match-stats');
  if (stats) stats.innerHTML = matchStatsHtml();
  const decEl = document.getElementById('match-decision');
  if (decEl) decEl.innerHTML = matchDecisionHtml();
}

function delayForSpeed() {
  return MV && MV.speed === 4 ? 16 : MV && MV.speed === 2 ? 34 : 70;
}

function tickLoop() {
  clearTimeout(_timer);
  if (!MV || MV.finished || MV.pendingDecision) return;
  _timer = setTimeout(() => {
    if (!MV || MV.finished || MV.pendingDecision) return;
    MV.minute++;
    minuteSim();
    updateMatchDom();
    if (MV.minute >= 90) { finishMatch(); return; }
    if (MV.pendingDecision) return;
    tickLoop();
  }, delayForSpeed());
}

/* ---------- 5.1. Старт матча ---------- */

function beginNextMatch() {
  if (!S || S.phase !== 'season') return;
  if (MV && !MV.finished) return;
  MV = null;
  let guard = 0;
  while (guard++ < 30) {
    const ev = curEvent();
    if (!ev) { endSeason(); return; }
    if (ev.type === 'league') {
      const round = S.season.schedule[ev.round] || [];
      const myId = myClubId();
      if (!round.some((f) => f[0] === myId || f[1] === myId)) {
        for (const [h, a] of round) applySimLeagueMatch(h, a);
        ev.played = true;
        ev.result = { bye: true };
        S.season.eventIndex++;
        S.player.injury = Math.max(0, S.player.injury - 1);
        S.player.fitness = clamp(S.player.fitness + 10, 0, 100);
        syncWorldProgression();
        save();
        continue;
      }
    }
    if (ev.type === 'cup') {
      const pair = getMyCupPair(ev.round);
      if (!pair) {
        simulateCupRoundRemaining(ev.round, false);
        ev.played = true;
        ev.result = ev.result || null;
        S.season.eventIndex++;
        save();
        continue;
      }
    }
    if (S.player.injury > 0) {
      skipEvent(ev);
      if (S.season.eventIndex >= S.season.events.length) { endSeason(); return; }
      toast('Матч пропущен — лечение', 'ok');
      render();
      return;
    }
    break;
  }
  const ev = curEvent();
  if (!ev) { endSeason(); return; }
  startMatchForEvent(ev);
}

function startMatchForEvent(ev) {
  const p = S.player;
  const myId = myClubId();
  const diff = difficultyMod();
  let homeId, awayId, oppName, oppRating, isHome, kind, round, idx;
  let nationalLabel = '', stageName = '', tournamentName = '', knockout = false;

  if (ev.type === 'league') {
    const f = S.season.schedule[ev.round].find((x) => x[0] === myId || x[1] === myId);
    if (!f) { toast('Матч не найден', 'err'); return; }
    homeId = f[0]; awayId = f[1];
    const oppId = homeId === myId ? awayId : homeId;
    oppName = clubInfo(oppId).name; oppRating = effectiveOpponentRating(oppId);
    isHome = homeId === myId; kind = 'league'; round = ev.round;
  } else if (ev.type === 'cup') {
    const pair = getMyCupPair(ev.round);
    if (!pair) { toast('Матч не найден', 'err'); return; }
    homeId = pair.home; awayId = pair.away;
    const oppId = homeId === myId ? awayId : homeId;
    oppName = clubInfo(oppId).name; oppRating = effectiveOpponentRating(oppId);
    isHome = homeId === myId; kind = 'cup'; round = ev.round;
  } else {
    const info = nationalEventInfo(ev);
    homeId = myId; awayId = null;
    oppName = info.name;
    oppRating = clamp(round1(info.rating + diff.ratingDelta), 30, 99);
    isHome = true;
    if (ev.tournament && S.world && S.world.nationals) {
      const tour = S.world.nationals.comps && S.world.nationals.comps[ev.tournament];
      const pair = tour && tour.rounds[ev.round] && tour.rounds[ev.round].pairs[ev.pairIdx];
      if (pair) isHome = pair.home === playerNationIdx();
      tournamentName = ev.tournamentName || (tour && tour.name) || '';
      stageName = ev.stageName || '';
      knockout = true;
    }
    nationalLabel = info.label;
    kind = 'nt'; round = ev.round != null ? ev.round : ev.idx; idx = ev.idx;
  }

  const startScore = clamp(Math.round(p.ovr + rnd(-2, 2)), 46, 93);
  MV = {
    type: kind, round, idx, eventRef: ev,
    home: homeId, away: awayId, oppName, oppRating, isHome,
    nationalLabel, stageName, tournamentName, knockout,
    oppSquad: makeOpponentSquad(oppRating),
    minute: 0, speed: 1, finished: false, silent: false,
    homeScore: 0, awayScore: 0,
    playerLvl: startScore,
    playerScore: startScore,
    stats: { home: { shots: 0, onTarget: 0 }, away: { shots: 0, onTarget: 0 } },
    perf: 6.0,
    myGoals: 0, myAssists: 0,
    log: [],
    won: false, drew: false, pens: null,
    rating: null, motm: false, subbed: false,
    teammates: shuffle(S.season.teammates.slice()),
    oppScorers: shuffle([randomName(), randomName(), randomName()]),
    decisionMinutes: makeDecisionMinutes(),
    pendingDecision: null,
    usedSituations: {},
    decisionCount: 0,
    finishedFinalize: false,
  };
  VIEW = 'match';
  save();
  addMatchLog('info', 0, kind === 'nt' ? 'Матч сборной начался' : 'Матч начался');
  render();
  tickLoop();
}

function finishFast() {
  if (!MV || MV.finished) return;
  clearTimeout(_timer);
  MV.silent = true;
  if (MV.pendingDecision) {
    const dec = MV.pendingDecision;
    MV.pendingDecision = null;
    applyMatchDecision(MV, dec, autoChoiceKey(dec));
  }
  let guard = 0;
  while (MV && !MV.finished && MV.minute < 90 && guard++ < 200) {
    MV.minute++;
    minuteSim();
  }
  if (!MV) return;
  MV.silent = false;
  finishMatch();
}

/* ---------- 5.1a. Решения игрока в матче ---------- */

const OUTCOME_POSITIVE = new Set(['гол', 'пас прошёл', 'дриблинг прошёл', 'вынос прошёл', 'бросок прошёл']);

function capChoiceLabel(s) {
  const v = String(s || '');
  return v ? v.charAt(0).toUpperCase() + v.slice(1) : v;
}

/** Рейтинги игроков соперника вокруг силы его клуба/сборной. */
function makeOpponentSquad(oppRating) {
  const b = clamp(round1(Number(oppRating) || 70), 35, 95);
  const mk = (shift) => clamp(round1(b + rnd(-3.5, 3.5) + (shift || 0)), 30, 98);
  return { base: b, gk: mk(0.4), def: mk(0), mid: mk(0), atk: mk(0) };
}

function makeDecisionMinutes() {
  return [rndInt(7, 20), rndInt(25, 41), rndInt(48, 64), rndInt(70, 86)].sort((a, b) => a - b);
}

/** Навык игрока для конкретного действия — считается из прокачанных атрибутов. */
function attrSkillForChoice(kind) {
  const a = S.player.attrs;
  switch (kind) {
    case 'dribble': return a.dribbling * 0.55 + a.pace * 0.25 + a.physical * 0.10 + a.passing * 0.10;
    case 'pass': return a.passing * 0.70 + a.dribbling * 0.15 + a.shooting * 0.15;
    case 'shot': return a.shooting * 0.65 + a.pace * 0.10 + a.dribbling * 0.10 + a.physical * 0.15;
    case 'gk_pass': return a.passing * 0.55 + a.dribbling * 0.25 + a.defending * 0.20;
    case 'gk_clear': return a.physical * 0.45 + a.shooting * 0.25 + a.passing * 0.30;
    case 'gk_throw': return a.physical * 0.40 + a.dribbling * 0.30 + a.passing * 0.30;
    default: return S.player.ovr;
  }
}

function styleBonusForChoice(kind) {
  const st = styleInfo(S.player.style);
  return st.bonus === kind ? (st.bonusValue || 3) : 0;
}

function opponentResistanceForChoice(kind, m) {
  const sq = m.oppSquad || makeOpponentSquad(m.oppRating);
  if (kind === 'shot') return sq.gk * 0.65 + sq.def * 0.35;
  if (kind === 'pass' || kind === 'dribble') return sq.def * 0.5 + sq.mid * 0.5;
  return sq.atk * 0.6 + sq.mid * 0.4;
}

/** Шанс успеха: база из справочника + прокачка игрока + удача − рейтинг соперника. */
function decisionChance(m, kind, group) {
  const counts = new Map();
  let total = 0, posCount = 0;
  for (const rec of group.records) {
    const o = rec[2];
    counts.set(o, (counts.get(o) || 0) + 1);
    total++;
    if (OUTCOME_POSITIVE.has(MATCH_SITUATIONS.outcomes[o])) posCount++;
  }
  const pBase = clamp(posCount / Math.max(1, total), 0.01, 0.99);
  const p = S.player;
  const luck = rnd(-4, 4);
  const skill = attrSkillForChoice(kind) + styleBonusForChoice(kind) + (p.form - 75) * 0.05 + (p.fitness - 75) * 0.04 + difficultyMod().decisionBonus + luck;
  const opp = opponentResistanceForChoice(kind, m);
  const odds = (pBase / (1 - pBase)) * Math.exp(0.02 * (skill - opp));
  return { counts, total, pBase, pSuccess: clamp(odds / (1 + odds), 0.02, 0.97), skill, opp, luck };
}

function createMatchDecision(m) {
  if (typeof MATCH_SITUATIONS === 'undefined') return null;
  const roleKey = roleKeyFor(S.player.pos);
  const role = MATCH_SITUATIONS.roles[roleKey];
  if (!role) return null;
  const used = m.usedSituations[roleKey] || (m.usedSituations[roleKey] = []);
  let avail = role.situations.map((_, i) => i).filter((i) => !used.includes(i));
  if (!avail.length) { used.length = 0; avail = role.situations.map((_, i) => i); }
  const sitIndex = pick(avail);
  used.push(sitIndex);
  const sit = role.situations[sitIndex];
  return {
    roleKey, roleTitle: role.title, group: posInfo(S.player.pos).group,
    sitIndex, situation: sit.s, minute: m.minute,
    choices: sit.choices.map((c) => ({ key: c.key, label: c.label })),
  };
}

function autoChoiceKey(dec) {
  const keys = dec.choices.map((c) => c.key);
  if (dec.group === 'GK') return keys.includes('gk_clear') ? 'gk_clear' : keys[0];
  if (dec.group === 'FWD') return keys.includes('shot') ? 'shot' : keys[0];
  if (dec.group === 'MID') return keys.includes('pass') ? 'pass' : (keys.includes('dribble') ? 'dribble' : keys[0]);
  return keys.includes('pass') ? 'pass' : keys[0];
}

function matchDecisionHtml() {
  if (!MV || !MV.pendingDecision) return '';
  const dec = MV.pendingDecision;
  const opp = MV.oppSquad ? Math.round(MV.oppSquad.base) : Math.round(MV.oppRating || 70);
  return `<div class="match-decision">
    <div class="dec-head"><span class="tag">Ваш момент · ${dec.minute}'</span><span class="dec-role">${esc(dec.roleTitle)}</span></div>
    <div class="dec-situation">${esc(dec.situation)}</div>
    <div class="dec-hint">Ваш навык: <b>${S.player.ovr}</b> · Рейтинг игроков соперника: <b>${opp}</b> · На исход влияют прокачка, удача и соперник</div>
    <div class="dec-options">${dec.choices.map((c) => `<button type="button" class="dec-btn" data-action="match-choice" data-choice="${c.key}">${esc(capChoiceLabel(c.label))}</button>`).join('')}</div>
  </div>`;
}

function resolvePendingMatchDecision(choiceKey) {
  if (!MV || !MV.pendingDecision) return;
  const dec = MV.pendingDecision;
  MV.pendingDecision = null;
  applyMatchDecision(MV, dec, choiceKey);
  if (!MV.finished) updateMatchDom();
  if (!MV.finished && MV.minute < 90) tickLoop();
}

function weightedPick(counts) {
  let total = 0;
  for (const c of counts.values()) total += c;
  let r = Math.random() * total;
  for (const [k, c] of counts) { r -= c; if (r <= 0) return k; }
  return [...counts.keys()][0];
}

/** Применяет выбранное действие и его исход к матчу. */
function applyMatchDecision(m, dec, choiceKey) {
  if (!m || typeof MATCH_SITUATIONS === 'undefined') return;
  const role = MATCH_SITUATIONS.roles[dec.roleKey];
  const sit = role && role.situations[dec.sitIndex];
  const group = sit && (sit.choices.find((c) => c.key === choiceKey) || sit.choices[0]);
  if (!group) return;
  const kind = group.key;
  const ch = decisionChance(m, kind, group);
  const positive = new Map(), negative = new Map();
  for (const [o, c] of ch.counts) {
    if (OUTCOME_POSITIVE.has(MATCH_SITUATIONS.outcomes[o])) positive.set(o, c); else negative.set(o, c);
  }
  let pool = Math.random() < ch.pSuccess ? positive : negative;
  if (!pool.size) pool = positive.size ? positive : negative;
  const outcomeIdx = weightedPick(pool);
  const matching = group.records.filter((r) => r[2] === outcomeIdx);
  const rec = pick(matching.length ? matching : group.records);
  const execution = MATCH_SITUATIONS.executions[rec[1]];
  const outcome = MATCH_SITUATIONS.outcomes[rec[2]];
  const choiceLabel = capChoiceLabel(group.label);
  const p = S.player;
  const mySide = (m.home === myClubId() || m.type === 'nt') ? 'home' : 'away';
  const oppSide = mySide === 'home' ? 'away' : 'home';
  const baseText = `${p.name}: ${choiceLabel} — ${execution}`;
  const goalForMe = () => {
    if (mySide === 'home') m.homeScore++; else m.awayScore++;
    m.stats[mySide].shots++; m.stats[mySide].onTarget++;
  };
  const goalForOpp = () => {
    if (oppSide === 'home') m.homeScore++; else m.awayScore++;
    m.stats[oppSide].shots++; m.stats[oppSide].onTarget++;
  };
  m.decisionCount = (m.decisionCount || 0) + 1;

  if (outcome === 'гол') {
    goalForMe();
    m.myGoals++;
    creditGoalBonus();
    m.perf += 1.05;
    addMatchLog('mine', m.minute, `Гол! ${p.name}: ${choiceLabel} — ${execution}. Итог: гол.`);
    if (!m.silent) soundGoal();
    flashScore();
    return;
  }

  if (outcome === 'пас прошёл') {
    m.perf += 0.10;
    const roleInfo = posInfo(p.pos);
    let assisted = false;
    if (roleInfo.group !== 'GK') {
      const assistChance = clamp(roleInfo.assistShare * 0.42 * clamp(ch.pSuccess / Math.max(0.1, ch.pBase), 0.7, 1.35), 0.02, 0.22);
      if (Math.random() < assistChance) {
        assisted = true;
        m.myAssists++;
        m.perf += 0.55;
        goalForMe();
        const scorer = pick(m.teammates);
        addMatchLog('mine', m.minute, `Голевой пас — ${p.name}! Гол забивает ${scorer} (${execution}).`);
        if (!m.silent) soundGoal();
        flashScore();
      }
    }
    if (!assisted) addMatchLog('info', m.minute, `${baseText}. Итог: пас прошёл.`);
    return;
  }

  if (outcome === 'дриблинг прошёл') {
    m.perf += 0.12;
    addMatchLog('info', m.minute, `${baseText}. Итог: дриблинг прошёл.`);
    return;
  }

  if (outcome === 'вынос прошёл' || outcome === 'бросок прошёл') {
    m.perf += 0.08;
    addMatchLog('info', m.minute, `${baseText}. Итог: ${outcome}.`);
    return;
  }

  if (kind === 'shot') {
    m.stats[mySide].shots++;
    if (outcome === 'вратарь' || outcome === 'штанга / перекладина') m.stats[mySide].onTarget++;
    let perfDelta = -0.02;
    if (outcome === 'штанга / перекладина') perfDelta = 0.10;
    else if (outcome === 'вратарь') perfDelta = 0.02;
    else if (outcome === 'угловой') perfDelta = 0.04;
    else if (outcome === 'защитник') perfDelta = -0.01;
    else if (outcome === 'аут') perfDelta = -0.03;
    m.perf += perfDelta;
    addMatchLog('info', m.minute, `${baseText}. Итог: ${outcome}.`);
    return;
  }

  if (outcome === 'фол') {
    m.perf -= 0.02;
    addMatchLog('info', m.minute, `${baseText}. Итог: фол.`);
    return;
  }

  if (outcome.includes('гол соперника')) {
    goalForOpp();
    m.perf -= 0.35;
    addMatchLog('red', m.minute, `${baseText}. Итог: ${outcome}.`);
    flashScore();
    return;
  }
  if (outcome.includes('удар соперника')) {
    m.stats[oppSide].shots++;
    if (Math.random() < 0.34) m.stats[oppSide].onTarget++;
    m.perf -= 0.14;
    addMatchLog('red', m.minute, `${baseText}. Итог: ${outcome}.`);
    return;
  }
  if (outcome.includes('контратака соперника')) {
    m.perf -= 0.10;
    addMatchLog('red', m.minute, `${baseText}. Итог: ${outcome}.`);
    return;
  }
  if (outcome.includes('обрезка') || outcome.includes('потеря')) {
    m.perf -= 0.10;
    addMatchLog('card', m.minute, `${baseText}. Итог: ${outcome}.`);
    return;
  }
  m.perf -= 0.05;
  addMatchLog('info', m.minute, `${baseText}. Итог: ${outcome}.`);
}

/* ---------- 5.2. Поминутная симуляция ---------- */

function minuteSim() {
  const m = MV;
  if (!m || m.finished) return;

  // к 60-й минуте игрока могут заменить при плохой форме/готовности
  const p = S.player;
  if (!m.subbed && m.minute === 60 && m.type !== 'nt') {
    const subChance = 0.15 + (p.fitness < 60 ? 0.4 : 0) + (p.form < 70 ? 0.25 : 0);
    if (Math.random() < subChance) {
      m.subbed = true;
      addMatchLog('info', m.minute, `${p.name} покидает поле из-за усталости`);
    }
  }

  const power = matchPower();
  const lamH = lambdaFor(power.homeAtk, power.awayDef, true);
  const lamA = lambdaFor(power.awayAtk, power.homeDef, false);

  // удары
  if (Math.random() < (lamH * 2.0) / 90) { m.stats.home.shots++; if (Math.random() < 0.34) m.stats.home.onTarget++; }
  if (Math.random() < (lamA * 2.0) / 90) { m.stats.away.shots++; if (Math.random() < 0.34) m.stats.away.onTarget++; }

  // голы
  if (Math.random() < lamH / 90) goalEvent('home');
  if (Math.random() < lamA / 90) goalEvent('away');

  // карточки у игрока
  const mySide = myHomeSide();
  if (Math.random() < 0.0022 && m.type !== 'nt') {
    if (Math.random() < 0.5) {
      addMatchLog('card', m.minute, `Жёлтая карточка — ${p.name}`);
      m.perf -= 0.3;
    } else if (m.home === myClubId() || m.away === myClubId()) {
      addMatchLog('card', m.minute, `Жёлтая карточка — ${pick(m.teammates)} ("свои")`);
    }
  }
  if (Math.random() < (0.0004 + ((p.attrs.physical || 50) < 55 ? 0.0003 : 0)) * difficultyMod().injury) myInjuryEvent();

  if (m.minute === 45) addMatchLog('info', 45, 'Перерыв');

  // Момент выбора для игрока: таймер остановится до его решения.
  if (!m.subbed && !m.pendingDecision && m.decisionMinutes && m.decisionMinutes.includes(m.minute)) {
    const dec = createMatchDecision(m);
    if (dec) {
      if (m.silent) applyMatchDecision(m, dec, autoChoiceKey(dec));
      else m.pendingDecision = dec;
    }
  }
}

function myHomeSide() { return MV.home === myClubId() || MV.type === 'nt' ? 'home' : 'away'; }

/** Гол одной из сторон; для своей команды определяет автора/ассистента. */
function goalEvent(side) {
  const m = MV;
  if (side === 'home') {
    m.homeScore++; m.stats.home.shots++; m.stats.home.onTarget++;
  } else {
    m.awayScore++; m.stats.away.shots++; m.stats.away.onTarget++;
  }
  const mySide = myHomeSide();
  const p = S.player;
  const isMine = side === mySide;

  if (isMine) {
    if (m.subbed) {
      // игрок уже заменён — голы забивают партнёры
      addMatchLog('goal', m.minute, `Гол — ${pick(m.teammates)}`);
    } else {
      // вероятность участия игрока в голе с учётом позиции и стиля
      const pos = posInfo(p.pos);
      const style = styleInfo(p.style);
      const lvlFactor = clamp(0.72 + (p.ovr - 55) / 60, 0.5, 1.5);
      const goalChance = clamp(pos.goalShare * style.goalK * (m.type === 'nt' ? 0.9 : 1) * lvlFactor, 0.01, 0.85);
      const assistChance = clamp(pos.assistShare * style.assistK * lvlFactor, 0.01, 0.85);

      if (Math.random() < goalChance) {
        m.myGoals++;
        creditGoalBonus();
        const assist = Math.random() < 0.55 ? pick(m.teammates) : null;
        addMatchLog('mine', m.minute, `Гол! ${p.name}${assist ? ' — пас ' + assist : ''}`);
        m.perf += 1.05;
      } else if (Math.random() < assistChance) {
        m.myAssists++;
        const scorer = pick(m.teammates);
        addMatchLog('mine', m.minute, `Голевой пас — ${p.name}! Гол забивает ${scorer}`);
        m.perf += 0.68;
      } else {
        addMatchLog('goal', m.minute, `Гол — ${pick(m.teammates)}`);
      }
    }
    if (!m.silent) soundGoal();
  } else {
    const scorer = m.type === 'nt' ? 'игрок сборной ' + m.oppName : pick(m.oppScorers);
    addMatchLog('goal', m.minute, `Гол — ${scorer}`);
    m.perf -= 0.12;
  }
  flashScore();
  updateMatchDom();
}

function myInjuryEvent() {
  const m = MV;
  const p = S.player;
  if (p.injury > 0) return;
  const matches = rndInt(1, 3);
  p.injury = matches;
  m.perf -= 0.5;
  addMatchLog('red', m.minute, `Травма! ${p.name} — пропустит ${matches} матч.`);
}

function lambdaFor(atk, defOpp, isHome) {
  return clamp(1.30 * (atk / Math.max(1, defOpp)) * (isHome ? 1.12 : 0.95), 0.22, 3.8);
}

/* ---------- 5.3. Завершение матча ---------- */

function finishMatch() {
  if (!MV || MV.finished) return;
  MV.finished = true;
  clearTimeout(_timer);
  finalizeMatch();
  if (S.phase === 'offseason' || S.phase === 'retired') { MV = null; render(); return; }
  if (S.season.eventIndex >= S.season.events.length) { MV = null; endSeason(); return; }
  VIEW = 'match';
  render();
}

function finalizeMatch() {
  const m = MV;
  if (!m || m.finishedFinalize) return;
  m.finishedFinalize = true;

  const p = S.player;
  const mySide = myHomeSide();
  const myG = mySide === 'home' ? m.homeScore : m.awayScore;
  const oppG = mySide === 'home' ? m.awayScore : m.homeScore;
  const myId = myClubId();
  const ev = m.eventRef;

  // итог
  if (m.type === 'league') {
    m.won = myG > oppG; m.drew = myG === oppG;
  } else if (m.type === 'cup') {
    const pair = S.season.cup.rounds[m.round].pairs.find((x) => x.home === myId || x.away === myId);
    pair.hs = m.homeScore; pair.as = m.awayScore;
    if (m.homeScore === m.awayScore) {
      const pen = penaltyShootout(pair.home, pair.away);
      pair.pensH = pen.pensH; pair.pensA = pen.pensA; pair.winner = pen.winner;
      m.pens = { pensH: pen.pensH, pensA: pen.pensA };
    } else {
      pair.winner = m.homeScore > m.awayScore ? pair.home : pair.away;
    }
    pair.played = true;
    m.won = pair.winner === myId; m.drew = false;
  } else if (m.type === 'nt') {
    if (ev && ev.tournament) {
      resolveNationalPlayerMatch(ev, m);
    } else {
      m.won = myG > oppG; m.drew = myG === oppG;
    }
  } else {
    m.won = myG > oppG; m.drew = myG === oppG;
  }

  if (m.type === 'nt' && m.knockout && m.won && m.stageName === 'Финал') {
    const title = `${m.tournamentName || 'Турнир сборных'} — победитель`;
    if (!S.honours.some((h) => h.season === S.seasonNumber && h.title === title)) {
      S.honours.push({ season: S.seasonNumber, title, kind: 'trophy' });
    }
  }

  // оценка игрока: старт 6.0 + бонусы за голы/пасы/победу и штрафы из perf
  const base = 6.0 + (m.won ? 0.45 : m.drew ? 0.05 : -0.45) + (m.perf - 6.0) + rnd(0, 0.4);
  let rating = round1(clamp(base, 4.0, 10.0));
  if (m.type === 'nt') rating = round1(clamp(rating + 0.1, 4.0, 10.0));
  m.rating = rating;

  // лучший игрок матча
  const motmRoll = rating >= 7.4 && (m.myGoals >= 2 || m.myGoals + m.myAssists >= 2);
  m.motm = !!motmRoll;

  // запись результата в событие
  ev.played = true;
  ev.result = {
    hs: m.homeScore, as: m.awayScore, myGoals: m.myGoals, myAssists: m.myAssists,
    rating, win: m.won, draw: m.drew, oppName: m.oppName, isHome: m.isHome, motm: m.motm,
  };
  if (m.pens) { ev.result.pensH = m.pens.pensH; ev.result.pensA = m.pens.pensA; }

  // статистика
  p.seasonStats.apps++; p.seasonStats.goals += m.myGoals; p.seasonStats.assists += m.myAssists;
  if (m.motm) p.seasonStats.motm++;
  p.seasonStats.ratingSum += rating; p.seasonStats.ratingCount++;
  if (m.type === 'nt') { p.nt.caps++; p.nt.goals += m.myGoals; }

  // форма и готовность
  p.form = clamp(p.form + (m.won ? 3 : m.drew ? 0 : -4) + m.myGoals * 3 + m.myAssists * 2 + (m.motm ? 4 : 0), 50, 100);
  p.fitness = clamp(p.fitness - rnd(9, 14), 20, 100);
  if (p.injury > 0) p.fitness = clamp(p.fitness - 4, 10, 100);

  // опыт и уровень
  const xpInfo = grantXp(matchXpFor(m));
  m.xpGained = xpInfo.amount;
  m.levelUps = xpInfo.levels;
  ev.result.xp = xpInfo.amount;
  ev.result.levelUps = xpInfo.levels;

  // результаты других матчей и кубка
  if (m.type === 'league') {
    applyLeagueResult(m.home, m.away, m.homeScore, m.awayScore);
    for (const [h, a] of S.season.schedule[m.round]) {
      if (h === m.home && a === m.away) continue;
      applySimLeagueMatch(h, a);
    }
  } else if (m.type === 'cup') {
    simulateCupRoundRemaining(m.round, true);
  }

  // новости
  const scoreText = `${m.homeScore}:${m.awayScore}`;
  if (m.type === 'league') {
    const myName = myClub().name;
    if (m.won) addNews(`Тур ${m.round + 1}: «${myName}» обыгрывает «${m.oppName}» — ${scoreText}${m.myGoals ? `, ${p.name} забивает ${m.myGoals}.` : '.'}`, 'ok');
    else if (m.drew) addNews(`Тур ${m.round + 1}: «${myName}» и «${m.oppName}» делят очки — ${scoreText}.`, 'info');
    else addNews(`Тур ${m.round + 1}: «${myName}» уступает «${m.oppName}» — ${scoreText}.`, 'warn');
  } else if (m.type === 'cup') {
    if (m.won) addNews(`Кубок: «${myClub().name}» проходит дальше, обыграв «${m.oppName}» — ${scoreText}.`, 'ok');
    else addNews(`Кубок: «${myClub().name}» выбывает — поражение от «${m.oppName}» ${scoreText}.`, 'warn');
  } else if (m.type === 'nt') {
    const natLabel = `Сборная ${nationName(playerNationIdx())}`;
    if (m.knockout) {
      const tour = m.tournamentName || 'Турнир сборных';
      const stage = m.stageName ? ` · ${m.stageName}` : '';
      if (m.won) {
        const champ = m.stageName === 'Финал';
        addNews(`${natLabel}: ${champ ? `победа в турнире «${tour}»!` : `выход в следующий раунд турнира «${tour}»`} · победа над соперником (${m.oppName}) — ${scoreText}${m.myGoals ? `, ${p.name} отличился.` : '.'}`, champ ? 'trophy' : 'ok');
      } else {
        addNews(`${natLabel} выбывает из турнира «${tour}»${stage} — поражение от ${m.oppName} ${scoreText}.`, 'warn');
      }
    } else {
      addNews(`${natLabel}: ${m.won ? 'победа' : m.drew ? 'ничья' : 'поражение'} в товарищеском матче с соперником (${m.oppName}) — ${scoreText}${m.myGoals ? `, ${p.name} отличился.` : '.'}`, m.won ? 'ok' : 'info');
    }
  }
  if (m.motm) addNews(`${p.name} — лучший игрок матча с «${m.oppName}» (оценка ${rating}).`, 'award');

  S.season.eventIndex++;
  if (m.type === 'league') syncWorldProgression();
  save();
}

function continueFromMatch() {
  if (!MV || !MV.finished) return;
  MV = null;
  VIEW = 'home';
  render();
}

/* ---------- 5.4. Модалки: трансфер, завершение, новая карьера ---------- */

function offerKindLabel(o) {
  return o.kind === 'renew' ? 'Продление контракта' : o.kind === 'free' ? 'Свободный агент' : 'Трансфер';
}

function openAcceptOfferConfirm(offerId) {
  NEGOTIATION = null;
  const offer = findOffer(offerId);
  const c = offer && clubInfo(offer.clubId);
  if (!c || !offer) return;
  const renew = offer.kind === 'renew';
  const title = renew ? `Продлить контракт с «${esc(c.name)}»?` : `Подписать контракт с «${esc(c.name)}»?`;
  const feeLine = offer.kind === 'transfer' && offer.fee > 0
    ? `<div class="small muted" style="margin-top:6px">Трансферная сумма: <b>${fmtM(offer.fee)}</b>${offer.isRelease ? ' · активированы отступные' : ''}.</div>` : '';
  openModal(`<div class="modal-head"><h2>${title}</h2><button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">✕</button></div>
    <div class="modal-body">
      <div class="hint">${offerKindLabel(offer)} · ${esc(leagueNameByTier(offer.tier))}.<br>
      Срок: <b>${offer.length} сез.</b> · зарплата: <b>${fmtM(offer.salary)}/сезон</b> · подъёмные: <b>${fmtM(offer.bonus)}</b> · бонус за гол: <b>${fmtM(offer.goalBonus)}</b> · отступные: <b>${offer.releaseClause > 0 ? fmtM(offer.releaseClause) : 'нет'}</b>.</div>
      ${feeLine}
      <div class="hint" style="margin-top:8px">${renew ? 'Вы останетесь в клубе и начнёте новый сезон с новым контрактом.' : 'Переход изменит клуб и лигу на следующий сезон. Трансферное окно закроется после подписания.'}</div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-action="close-modal">Отмена</button>
        <button type="button" class="btn btn-primary" data-action="confirm-offer" data-offer="${offer.id}">${renew ? 'Продлить' : 'Подписать'}</button>
      </div>
    </div>`);
}

function negSalaryStep(v) { return v >= 5 ? 0.5 : 0.2; }
function negBonusStep(v) { return v >= 1 ? 0.5 : 0.1; }
function negClauseStep(v) { return v >= 20 ? 5 : 1; }

function startNegotiation(offerId) {
  const offer = findOffer(offerId);
  if (!offer) return;
  NEGOTIATION = {
    offerId: offer.id, salary: offer.salary, length: offer.length, bonus: offer.bonus,
    releaseClause: offer.releaseClause, message: null,
  };
  openNegotiationModal();
}

function openNegotiationModal() {
  if (!NEGOTIATION || !S) return;
  const offer = findOffer(NEGOTIATION.offerId);
  if (!offer) { NEGOTIATION = null; closeModal(); return; }
  const c = clubInfo(offer.clubId);
  const sStep = negSalaryStep(NEGOTIATION.salary);
  const bStep = negBonusStep(NEGOTIATION.bonus);
  const cStep = negClauseStep(NEGOTIATION.releaseClause || offer.minClause);
  const row = (label, field, valueText, step) => `<div class="neg-row">
      <span>${label}</span>
      <div class="neg-ctrl">
        <button type="button" class="icon-btn" data-action="neg-adjust" data-field="${field}" data-delta="${-step}" aria-label="Уменьшить">−</button>
        <b>${valueText}</b>
        <button type="button" class="icon-btn" data-action="neg-adjust" data-field="${field}" data-delta="${step}" aria-label="Увеличить">+</button>
      </div>
    </div>`;
  const maxHint = `Клуб готов обсуждать: зарплата до <b>${fmtM(offer.maxSalary)}</b>, срок до <b>${offer.maxLength} сез.</b>, подъёмные до <b>${fmtM(offer.maxBonus)}</b>, отступные от <b>${fmtM(offer.minClause)}</b>. Раундов уступок: <b>${offer.roundsLeft || 0}</b>.`;
  openModal(`<div class="modal-head"><h2>Переговоры с «${esc(c.name)}»</h2><button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">✕</button></div>
    <div class="modal-body">
      <div class="small muted" style="margin-bottom:8px">${offerKindLabel(offer)} · ${esc(leagueNameByTier(offer.tier))} · рейтинг клуба ${offer.rating}</div>
      ${NEGOTIATION.message ? `<div class="hint" style="margin-bottom:10px">${esc(NEGOTIATION.message)}</div>` : ''}
      <div class="neg-box">
        ${row('Зарплата', 'salary', `${fmtM(NEGOTIATION.salary)} / сезон`, sStep)}
        ${row('Срок контракта', 'length', `${NEGOTIATION.length} сез.`, 1)}
        ${row('Подъёмные', 'bonus', fmtM(NEGOTIATION.bonus), bStep)}
        <div class="neg-row"><span>Бонус за гол</span><b>${fmtM(offer.goalBonus)}</b></div>
        ${row('Отступные', 'releaseClause', NEGOTIATION.releaseClause > 0 ? fmtM(NEGOTIATION.releaseClause) : 'нет', cStep)}
      </div>
      <div class="tiny" style="margin-top:8px;line-height:1.5">${maxHint}</div>
      ${offer.fee > 0 ? `<div class="tiny" style="margin-top:6px">Трансферная сумма: <b>${fmtM(offer.fee)}</b>${offer.isRelease ? ' · активированы отступные' : ''}.</div>` : ''}
      <div class="modal-actions" style="flex-wrap:wrap">
        <button type="button" class="btn btn-ghost" data-action="close-modal">Отмена</button>
        <button type="button" class="btn btn-ghost" data-action="accept-offer" data-offer="${offer.id}">Подписать условия клуба</button>
        <button type="button" class="btn btn-primary" data-action="neg-submit">Отправить требование</button>
      </div>
    </div>`);
}

function adjustNegotiation(field, delta) {
  if (!NEGOTIATION) return;
  const offer = findOffer(NEGOTIATION.offerId);
  if (!offer) return;
  if (field === 'salary') NEGOTIATION.salary = round1(clamp(NEGOTIATION.salary + delta, 0.1, offer.maxSalary * 1.5));
  else if (field === 'length') NEGOTIATION.length = clamp(Math.round(NEGOTIATION.length + delta), 1, 5);
  else if (field === 'bonus') NEGOTIATION.bonus = round1(clamp(NEGOTIATION.bonus + delta, 0, offer.maxBonus * 1.5));
  else if (field === 'releaseClause') NEGOTIATION.releaseClause = round1(clamp(NEGOTIATION.releaseClause + delta, 0, offer.maxClause * 1.5));
  NEGOTIATION.message = null;
  openNegotiationModal();
}

function submitNegotiation() {
  if (!NEGOTIATION) return;
  const offer = findOffer(NEGOTIATION.offerId);
  if (!offer) { closeModal(); return; }
  const salaryRatio = NEGOTIATION.salary / Math.max(0.01, offer.maxSalary);
  const bonusRatio = offer.maxBonus > 0 ? NEGOTIATION.bonus / offer.maxBonus : 1;
  const lengthRatio = NEGOTIATION.length / Math.max(1, offer.maxLength);
  let clauseRatio = 1;
  if (NEGOTIATION.releaseClause <= 0) clauseRatio = 1.1;
  else if (NEGOTIATION.releaseClause < offer.minClause) clauseRatio = Math.min(1.5, offer.minClause / NEGOTIATION.releaseClause);
  const score = Math.max(salaryRatio, bonusRatio, lengthRatio, clauseRatio);
  const clubName = (clubInfo(offer.clubId) && clubInfo(offer.clubId).name) || 'Клуб';
  if (score <= 1.0001) {
    offer.salary = NEGOTIATION.salary;
    offer.length = NEGOTIATION.length;
    offer.bonus = NEGOTIATION.bonus;
    offer.releaseClause = NEGOTIATION.releaseClause;
    offer.status = 'agreed';
    NEGOTIATION = null;
    closeModal();
    addNews(`«${clubName}» согласовал ваши условия контракта.`, 'transfer');
    toast('Клуб согласовал условия — можно подписывать!', 'ok');
    save(); render();
    return;
  }
  if (score <= 1.12 && (offer.roundsLeft || 0) > 0) {
    offer.roundsLeft = (offer.roundsLeft || 0) - 1;
    offer.salary = round1(Math.min(NEGOTIATION.salary, offer.maxSalary));
    offer.bonus = round1(Math.min(NEGOTIATION.bonus, offer.maxBonus));
    offer.length = Math.min(NEGOTIATION.length, offer.maxLength);
    offer.releaseClause = round1(Math.max(NEGOTIATION.releaseClause, offer.minClause));
    offer.status = 'counter';
    NEGOTIATION.salary = offer.salary;
    NEGOTIATION.length = offer.length;
    NEGOTIATION.bonus = offer.bonus;
    NEGOTIATION.releaseClause = offer.releaseClause;
    NEGOTIATION.message = `Клуб предлагает встречные условия: ${fmtM(offer.salary)}/сезон, ${offer.length} сез., подъёмные ${fmtM(offer.bonus)}, отступные ${fmtM(offer.releaseClause)}.`;
    save();
    openNegotiationModal();
    return;
  }
  S.offers = S.offers.filter((o) => o.id !== offer.id);
  NEGOTIATION = null;
  closeModal();
  addNews(`«${clubName}» вышел из переговоров: требования оказались слишком высокими.`, 'transfer');
  toast('Клуб отказался от сделки', 'err');
  if (S.freeAgent && !S.offers.length) S.offers = generateOffers();
  save(); render();
}

function openSeasonWinnersModal() {
  if (!S) return;
  const winners = S.lastSummary && Array.isArray(S.lastSummary.winners) && S.lastSummary.winners.length
    ? S.lastSummary.winners
    : collectSeasonWinners();
  if (!winners.length) return;
  const groups = [];
  for (const w of winners) {
    let g = groups.find((x) => x.name === w.group);
    if (!g) { g = { name: w.group, items: [] }; groups.push(g); }
    g.items.push(w);
  }
  const body = groups.map((g) => `<div class="winner-group">
    <div class="winner-group-title">${esc(g.name)}</div>
    ${g.items.map((w) => `<div class="winner-row">
      <span><b>${esc(w.comp)}</b>${w.title && w.title !== w.comp ? `<small>${esc(w.title)}</small>` : ''}</span>
      <span style="text-align:right"><b class="gold">${esc(w.winner)}</b>${w.detail ? `<small>${esc(w.detail)}</small>` : ''}</span>
    </div>`).join('')}
  </div>`).join('');
  const title = `Сезон ${S.seasonNumber}${S.year ? ' (' + S.year + ')' : ''}: кто что выиграл`;
  openModal(`<div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">✕</button></div>
    <div class="modal-body">
      <div class="hint">Итоги чемпионата, Кубка страны, международных клубных турниров и турниров сборных.</div>
      ${body}
      <div class="modal-actions"><button type="button" class="btn btn-primary" data-action="close-modal">Продолжить</button></div>
    </div>`);
}

function openRetireConfirm() {
  openModal(`<div class="modal-head"><h2>Завершить карьеру?</h2><button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">✕</button></div>
    <div class="modal-body">
      <div class="hint">Это финальное решение: вы больше не сыграете матч, но итоги карьеры останутся в истории. Начать новую карьеру можно будет с 16 лет.</div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-action="close-modal">Отмена</button>
        <button type="button" class="btn btn-danger" data-action="confirm-retire">Завершить карьеру</button>
      </div>
    </div>`);
}

function openNewCareerConfirm() {
  openModal(`<div class="modal-head"><h2>Начать новую карьеру?</h2><button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">✕</button></div>
    <div class="modal-body">
      <div class="hint">Текущее сохранение будет удалено: футболист, сезоны, клубы и трофеи. Это действие нельзя отменить.</div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-action="close-modal">Остаться</button>
        <button type="button" class="btn btn-danger" data-action="confirm-new-career">Удалить и начать заново</button>
      </div>
    </div>`);
}

/* ---------- 5.5. Обработчик действий ---------- */

function handleAction(action, d) {
  switch (action) {
    case 'pick-pos':
      if (SELECTED_POS !== d.pos) {
        SELECTED_POS = d.pos;
        SELECTED_STYLE = defaultStyleForPos(SELECTED_POS);
      }
      soundClick(); renderStartScreen(); break;
    case 'pick-style': SELECTED_STYLE = resolveStyleForPos(SELECTED_POS, d.style); soundClick(); renderStartScreen(); break;
    case 'pick-difficulty': SELECTED_DIFFICULTY = d.difficulty; soundClick(); renderStartScreen(); break;
    case 'pick-club': SELECTED_CLUB = d.club; soundClick(); renderStartScreen(); break;
    case 'start-career': {
      const inp = document.getElementById('player-name');
      if (inp) NAME_INPUT = inp.value;
      startCareer(SELECTED_CLUB, NAME_INPUT, SELECTED_POS, SELECTED_STYLE);
      break;
    }
    case 'continue-career':
      if (!S) break;
      if (S.phase === 'retired') { renderRetired(); break; }
      ENTERED = true; VIEW = 'home'; soundClick(); render();
      break;
    case 'view-retired': renderRetired(); break;
    case 'ask-new-career': openNewCareerConfirm(); break;
    case 'confirm-new-career':
      S = null; MV = null; wipeSave(); ENTERED = false; VIEW = 'home'; SELECTED_DIFFICULTY = 'normal'; SELECTED_NATION = null; closeModal(); render();
      break;
    case 'go-new-career':
      S = null; MV = null; wipeSave(); ENTERED = false; VIEW = 'home'; SELECTED_DIFFICULTY = 'normal'; SELECTED_NATION = null; closeModal(); render();
      break;
    case 'to-menu':
      if (MV && !MV.finished) { toast('Сначала завершите матч', 'err'); break; }
      ENTERED = false; save(); render();
      break;
    case 'switch-view':
      if (MV && !MV.finished && d.view !== 'match') { toast('Сначала завершите матч', 'err'); break; }
      if (MV && MV.finished && d.view !== 'match') MV = null;
      VIEW = d.view; soundClick(); render();
      break;
    case 'play-match': beginNextMatch(); break;
    case 'speed': if (MV) MV.speed = Number(d.speed) || 1; render(); break;
    case 'finish-fast': finishFast(); break;
    case 'match-choice': resolvePendingMatchDecision(d.choice); break;
    case 'continue-match': continueFromMatch(); break;
    case 'accept-offer': openAcceptOfferConfirm(d.offer || d.club); break;
    case 'confirm-offer': acceptOffer(d.offer || d.club); break;
    case 'open-negotiation': startNegotiation(d.offer); break;
    case 'neg-adjust': adjustNegotiation(d.field, Number(d.delta) || 0); break;
    case 'neg-submit': submitNegotiation(); break;
    case 'request-transfer': {
      if (!S || S.freeAgent || !S.player.contract) { toast('Сейчас нельзя запросить трансфер', 'err'); break; }
      if (S.phase !== 'season') { toast('Трансферное окно уже открыто — выбирайте предложения', 'err'); break; }
      if (S.transferRequested) { toast('Трансфер уже запрошен', 'err'); break; }
      S.transferRequested = true;
      addNews(`${S.player.name} запросил трансфер у «${myClub().name}».`, 'transfer');
      toast('Трансфер запрошен — клубы проявят интерес в межсезонье', 'ok');
      save();
      render();
      break;
    }
    case 'upgrade-attr': {
      const res = upgradeAttribute(d.attr);
      if (!res.ok) { toast(res.reason, 'err'); break; }
      soundClick();
      save();
      toast(res.ovrAfter > res.ovrBefore ? `Рейтинг ${res.ovrBefore} → ${res.ovrAfter}` : `${ATTR_LABEL[res.key]} +1`, 'ok');
      render();
      break;
    }
    case 'train': {
      const res = doTraining(d.drill);
      if (res.ok) { soundClick(); toast(`Тренировка: +${res.xp} XP`, 'ok'); render(); }
      break;
    }
    case 'start-new-season': startNewSeason(); break;
    case 'show-season-winners': openSeasonWinnersModal(); break;
    case 'ask-retire': openRetireConfirm(); break;
    case 'confirm-retire': closeModal(); retireCareer(); break;
    case 'toggle-sound': SOUND_ON = !SOUND_ON; soundClick(); render(); break;
    case 'close-modal': closeModal(); break;
    default: break;
  }
}

document.addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;
  const actionEl = target.closest('[data-action]');
  if (actionEl) {
    e.preventDefault();
    handleAction(actionEl.dataset.action, actionEl.dataset);
    return;
  }
  if (target.classList && target.classList.contains('modal-backdrop')) closeModal();
});

document.addEventListener('input', (e) => {
  if (e.target && e.target.id === 'player-name') NAME_INPUT = e.target.value;
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t || !t.id) return;
  if (t.id === 'country-select') {
    SELECTED_COUNTRY = clamp(Number(t.value) || 0, 0, WORLD_COUNTRIES.length - 1);
    SELECTED_LEAGUE = 0;
    SELECTED_CLUB = null;
    renderStartScreen();
  } else if (t.id === 'league-select') {
    SELECTED_LEAGUE = Number(t.value) || 0;
    SELECTED_CLUB = null;
    renderStartScreen();
  } else if (t.id === 'nation-select') {
    SELECTED_NATION = clamp(Number(t.value) || 0, 0, Math.max(0, WORLD_COUNTRIES.length - 1));
    renderStartScreen();
  } else if (t.id === 'world-country-select') {
    WORLD_VIEW_COUNTRY = Number(t.value);
    WORLD_VIEW_LEAGUE = null;
    render();
  } else if (t.id === 'world-league-select') {
    WORLD_VIEW_LEAGUE = t.value;
    render();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

/* ---------- 5.6. Запуск ---------- */

function init() {
  const saved = loadSave();
  if (saved) { S = saved; normalizeLoadedState(); }
  ENTERED = false;
  render();
  const inp = document.getElementById('player-name');
  if (inp) { inp.focus(); inp.select(); }
}

init();
