// Создаёт public/demo.wav — «Оду к радости» Бетховена (общественное достояние)
// с мелодией и тихим басом, чтобы проверить распознавание. Запуск: node scripts/make-demo.mjs
import { writeFileSync } from 'node:fs';

const SR = 22050;
const BEAT = 0.42;
// [нота MIDI, длительность в долях]
export const MELODY = [
  [64, 1], [64, 1], [65, 1], [67, 1], [67, 1], [65, 1], [64, 1], [62, 1],
  [60, 1], [60, 1], [62, 1], [64, 1], [64, 1.5], [62, 0.5], [62, 2],
  [64, 1], [64, 1], [65, 1], [67, 1], [67, 1], [65, 1], [64, 1], [62, 1],
  [60, 1], [60, 1], [62, 1], [64, 1], [62, 1.5], [60, 0.5], [60, 2],
];
const BASS = [48, 43, 48, 43, 48, 43, 43, 48]; // по одной ноте на 4 доли

const total = MELODY.reduce((s, [, d]) => s + d, 0) * BEAT + 1;
const out = new Float32Array(Math.ceil(total * SR));
const midiHz = (m) => 440 * 2 ** ((m - 69) / 12);

function piano(midi, start, dur, vol) {
  const f = midiHz(midi);
  const s0 = Math.floor(start * SR);
  const len = Math.floor((dur + 0.25) * SR);
  for (let i = 0; i < len && s0 + i < out.length; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.005) * Math.exp(-t * 2.2) * (t > dur ? Math.exp(-(t - dur) * 25) : 1);
    const v =
      Math.sin(2 * Math.PI * f * t) +
      0.4 * Math.sin(4 * Math.PI * f * t) +
      0.15 * Math.sin(6 * Math.PI * f * t);
    out[s0 + i] += vol * env * v;
  }
}

let t = 0.3;
for (const [m, d] of MELODY) {
  piano(m, t, d * BEAT * 0.95, 0.35);
  t += d * BEAT;
}
BASS.forEach((m, i) => piano(m, 0.3 + i * 4 * BEAT, 4 * BEAT * 0.9, 0.12));

const buf = Buffer.alloc(44 + out.length * 2);
buf.write('RIFF', 0);
buf.writeUInt32LE(36 + out.length * 2, 4);
buf.write('WAVEfmt ', 8);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(1, 22);
buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 2, 28);
buf.writeUInt16LE(2, 32);
buf.writeUInt16LE(16, 34);
buf.write('data', 36);
buf.writeUInt32LE(out.length * 2, 40);
out.forEach((v, i) => buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), 44 + i * 2));
if (process.argv[1].endsWith('make-demo.mjs')) {
  writeFileSync(new URL('../public/demo.wav', import.meta.url), buf);
  console.log('demo.wav:', (buf.length / 1024).toFixed(0), 'КБ,', total.toFixed(1), 'с');
}
