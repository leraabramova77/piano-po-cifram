// Простое «пианино» на Web Audio: проигрывает мелодию и сообщает, какая нота звучит.
let ctx;
let timers = [];
let voices = [];

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

function audio() {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function playNote(midi, dur = 0.5, when = 0) {
  const c = audio();
  const t0 = c.currentTime + when;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(0.25, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.08, t0 + Math.max(0.1, dur));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.35);
  g.connect(c.destination);
  for (const [type, mult, vol] of [['triangle', 1, 1], ['sine', 2, 0.25]]) {
    const o = c.createOscillator();
    const og = c.createGain();
    o.type = type;
    o.frequency.value = hz(midi) * mult;
    og.gain.value = vol;
    o.connect(og).connect(g);
    o.start(t0);
    o.stop(t0 + dur + 0.4);
    voices.push(o);
  }
}

/** notes: [{pitch,start,end}], onNote(index) вызывается в момент ноты, onEnd — в конце. */
export function playSequence(notes, { speed = 1, onNote = () => {}, onEnd = () => {} } = {}) {
  stop();
  if (!notes.length) return;
  const t0 = notes[0].start;
  notes.forEach((n, i) => {
    const at = (n.start - t0) / speed;
    const dur = Math.min(2, (n.end - n.start) / speed);
    playNote(n.pitch, dur, at + 0.05);
    timers.push(setTimeout(() => onNote(i), (at + 0.05) * 1000));
  });
  const last = notes[notes.length - 1];
  timers.push(setTimeout(onEnd, ((last.end - t0) / speed + 0.4) * 1000));
}

export function stop() {
  timers.forEach(clearTimeout);
  timers = [];
  voices.forEach((o) => {
    try {
      o.stop();
    } catch {}
  });
  voices = [];
}
