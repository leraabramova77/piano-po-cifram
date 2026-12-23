// Превращает «кашу» распознанных нот (много нот одновременно) в одну мелодию,
// которую удобно играть одним пальцем, и режет её на строчки.

/** Оставляет из одновременно звучащих нот самую верхнюю (там обычно мелодия). */
export function extractMelody(notes, opts = {}) {
  const {
    minPitch = 48, // До малой октавы: ниже — обычно бас
    maxPitch = 96,
    minDur = 0.09,
    sensitivity = 0.5, // 0 — только громкие ноты, 1 — почти все
  } = opts;

  const loudest = notes.reduce((m, n) => Math.max(m, n.amplitude), 0) || 1;
  const minAmp = loudest * (0.55 - 0.45 * sensitivity);

  let list = notes
    .map((n) => ({
      pitch: n.pitchMidi,
      start: n.startTimeSeconds,
      end: n.startTimeSeconds + n.durationSeconds,
      amp: n.amplitude,
    }))
    .filter(
      (n) =>
        n.pitch >= minPitch &&
        n.pitch <= maxPitch &&
        n.end - n.start >= minDur &&
        n.amp >= minAmp,
    )
    .sort((a, b) => a.start - b.start || b.pitch - a.pitch);

  // 1. Убираем «призраки» — обертоны (на октаву/дуоциму/две октавы выше) более громкой ноты.
  const ghost = new Set();
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    for (let j = i - 1; j >= 0 && n.start - list[j].start < 0.08; j--) check(list[j], n, i);
    for (let j = i + 1; j < list.length && list[j].start - n.start < 0.08; j++) check(list[j], n, i);
  }
  function check(base, n, i) {
    const d = n.pitch - base.pitch;
    if ((d === 12 || d === 19 || d === 24) && n.amp < base.amp * 0.85) ghost.add(i);
  }
  list = list.filter((_, i) => !ghost.has(i));

  // 2. «Линия горизонта»: нота выбрасывается, если в момент её начала уже/ещё звучит нота выше.
  const kept = [];
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    let covered = false;
    for (let j = 0; j < list.length; j++) {
      const m = list[j];
      if (m.start > n.start + 0.06) break;
      if (j === i || m.pitch <= n.pitch) continue;
      if (m.end - n.start < Math.min(0.12, (n.end - n.start) * 0.6)) continue;
      if (m.amp < n.amp * 0.45) continue;
      covered = true;
      break;
    }
    if (!covered) kept.push({ ...n });
  }

  // 3. Одна нота за раз: если следующая началась, предыдущая заканчивается.
  const mono = [];
  for (const n of kept) {
    const prev = mono[mono.length - 1];
    if (prev && n.start - prev.start < 0.05) {
      if (n.pitch > prev.pitch) mono[mono.length - 1] = n;
      continue;
    }
    if (prev && prev.end > n.start) prev.end = n.start;
    mono.push(n);
  }
  return mono.filter((n) => n.end - n.start >= 0.05);
}

/** Режет мелодию на строчки: по паузам и не длиннее maxLen нот. */
export function splitLines(melody, { gap = 0.6, maxLen = 12 } = {}) {
  const lines = [];
  let cur = [];
  for (let i = 0; i < melody.length; i++) {
    const n = melody[i];
    const prev = melody[i - 1];
    const pause = prev ? n.start - prev.end : 0;
    if (cur.length && (pause > gap || cur.length >= maxLen)) {
      lines.push(cur);
      cur = [];
    }
    cur.push(n);
  }
  if (cur.length) lines.push(cur);
  return lines;
}

/** Длинные ноты (заметно длиннее обычной) помечаем, чтобы их держали. */
export function longThreshold(melody) {
  if (!melody.length) return Infinity;
  const d = melody.map((n) => n.end - n.start).sort((a, b) => a - b);
  return d[Math.floor(d.length / 2)] * 1.8;
}
