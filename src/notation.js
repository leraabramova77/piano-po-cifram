// Номера клавиш, названия нот, подбор тональности без чёрных клавиш.

const BLACK = new Set([1, 3, 6, 8, 10]);
const NAMES = ['До', 'До#', 'Ре', 'Ре#', 'Ми', 'Фа', 'Фа#', 'Соль', 'Соль#', 'Ля', 'Ля#', 'Си'];
const DEGREE = ['1', '#1', '2', '#2', '3', '4', '#4', '5', '#5', '6', '#6', '7'];

export const isBlack = (midi) => BLACK.has(((midi % 12) + 12) % 12);
export const noteName = (midi) => NAMES[((midi % 12) + 12) % 12];

/** Какие клавиши рисовать: от самой низкой ноты мелодии до самой высокой (края — белые клавиши). */
export function keyboardRange(pitches) {
  if (!pitches.length) return { lo: 60, hi: 72 };
  let lo = Math.min(...pitches);
  let hi = Math.max(...pitches);
  if (isBlack(lo)) lo -= 1;
  if (isBlack(hi)) hi += 1;
  // Чтобы клавиатура не была крошечной — минимум 8 белых клавиш.
  while (whiteCount(lo, hi) < 8) {
    hi += 1;
    if (isBlack(hi)) hi += 1;
  }
  return { lo, hi };
}

function whiteCount(lo, hi) {
  let c = 0;
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) c++;
  return c;
}

/**
 * Подпись ноты.
 * mode 'keys'   — номер клавиши по порядку слева направо (1, 2, 3 …), считаются и чёрные.
 * mode 'doremi' — цифры 1–7 (до-ре-ми-фа-соль-ля-си), октава — точками сверху/снизу.
 */
export function label(midi, mode, range) {
  if (mode === 'keys') return { text: String(midi - range.lo + 1), octave: 0 };
  const octave = Math.floor(midi / 12) - 5; // 0 — первая октава (До = 60)
  return { text: DEGREE[((midi % 12) + 12) % 12], octave };
}

/** Текстовая форма подписи (для копирования): 1' — октавой выше, 1, — октавой ниже. */
export function labelText(midi, mode, range) {
  const { text, octave } = label(midi, mode, range);
  return text + (octave > 0 ? "'".repeat(octave) : ','.repeat(-octave));
}

/** Сдвиг (в полутонах), при котором в мелодии меньше всего чёрных клавиш. */
export function bestTranspose(pitches) {
  let best = 0;
  let bestCount = Infinity;
  for (const shift of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
    const count = pitches.filter((p) => isBlack(p + shift)).length;
    if (count < bestCount) {
      best = shift;
      bestCount = count;
    }
  }
  return best;
}
