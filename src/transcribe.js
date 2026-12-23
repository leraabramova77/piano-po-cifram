// Распознавание нот прямо в браузере — нейросеть Spotify Basic Pitch (бесплатно, без сервера).
import * as tf from '@tensorflow/tfjs';
import {
  BasicPitch,
  outputToNotesPoly,
  addPitchBendsToNoteEvents,
  noteFramesToTime,
} from '@spotify/basic-pitch';

const SR = 22050;
let basicPitch;

/** Любой звуковой файл → один канал, 22050 Гц (так хочет нейросеть). */
export async function decodeToMono(arrayBuffer) {
  const ctx = new AudioContext();
  try {
    const buf = await ctx.decodeAudioData(arrayBuffer);
    const off = new OfflineAudioContext(1, Math.ceil(buf.duration * SR), SR);
    const src = off.createBufferSource();
    src.buffer = buf;
    src.connect(off.destination);
    src.start();
    return await off.startRendering();
  } finally {
    ctx.close();
  }
}

/** Возвращает все услышанные ноты: { pitchMidi, startTimeSeconds, durationSeconds, amplitude }. */
export async function transcribe(audioBuffer, onProgress = () => {}) {
  if (!basicPitch) {
    await tf.ready();
    basicPitch = new BasicPitch(tf.loadGraphModel(import.meta.env.BASE_URL + 'model/model.json'));
  }
  const frames = [];
  const onsets = [];
  const contours = [];
  await basicPitch.evaluateModel(
    audioBuffer,
    (f, o, c) => {
      frames.push(...f);
      onsets.push(...o);
      contours.push(...c);
    },
    onProgress,
  );
  return noteFramesToTime(
    addPitchBendsToNoteEvents(
      contours,
      outputToNotesPoly(frames, onsets, 0.5, 0.3, 11, true, null, null, true),
    ),
  ).map((n) => ({
    pitchMidi: n.pitchMidi,
    startTimeSeconds: +n.startTimeSeconds.toFixed(3),
    durationSeconds: +n.durationSeconds.toFixed(3),
    amplitude: +n.amplitude.toFixed(3),
  }));
}
