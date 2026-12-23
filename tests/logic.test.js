import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractMelody, splitLines } from '../src/melody.js';
import { keyboardRange, label, labelText, bestTranspose, isBlack } from '../src/notation.js';

const n = (pitchMidi, startTimeSeconds, durationSeconds, amplitude = 0.8) => ({
  pitchMidi,
  startTimeSeconds,
  durationSeconds,
  amplitude,
});

test('из аккорда берётся верхняя нота, бас отбрасывается', () => {
  const notes = [n(64, 0, 0.5), n(60, 0, 1.0), n(48, 0, 2), n(67, 0.5, 0.5), n(55, 0.5, 1)];
  const m = extractMelody(notes);
  assert.deepEqual(m.map((x) => x.pitch), [64, 67]);
});

test('обертон на октаву выше тихой нотой не считается мелодией', () => {
  const notes = [n(62, 0, 0.5, 0.9), n(74, 0.01, 0.4, 0.4), n(64, 0.5, 0.5, 0.9)];
  assert.deepEqual(extractMelody(notes).map((x) => x.pitch), [62, 64]);
});

test('перекрывающиеся ноты обрезаются — играется по одной', () => {
  const m = extractMelody([n(60, 0, 1), n(62, 0.5, 0.5)]);
  assert.equal(m[0].end, 0.5);
});

test('строчки режутся по паузам и по длине', () => {
  const mel = [];
  for (let i = 0; i < 5; i++) mel.push({ pitch: 60, start: i * 0.3, end: i * 0.3 + 0.25 });
  for (let i = 0; i < 3; i++) mel.push({ pitch: 62, start: 5 + i * 0.3, end: 5 + i * 0.3 + 0.25 });
  assert.deepEqual(splitLines(mel).map((l) => l.length), [5, 3]);
  assert.deepEqual(splitLines(mel, { maxLen: 2 }).map((l) => l.length), [2, 2, 1, 2, 1]);
});

test('клавиатура начинается и кончается белой клавишей, номера идут подряд', () => {
  const r = keyboardRange([61, 76]);
  assert.equal(r.lo, 60);
  assert.equal(label(60, 'keys', r).text, '1');
  assert.equal(label(61, 'keys', r).text, '2');
  assert.equal(label(64, 'keys', r).text, '5');
});

test('до-ре-ми цифрами с октавами', () => {
  assert.equal(labelText(60, 'doremi'), '1');
  assert.equal(labelText(67, 'doremi'), '5');
  assert.equal(labelText(72, 'doremi'), "1'");
  assert.equal(labelText(59, 'doremi'), '7,');
  assert.equal(labelText(66, 'doremi'), '#4');
});

test('автосдвиг убирает чёрные клавиши', () => {
  const ddur = [62, 64, 66, 67, 69, 71, 73, 74]; // Ре мажор: две чёрные
  const s = bestTranspose(ddur);
  assert.equal(ddur.filter((p) => isBlack(p + s)).length, 0);
});
