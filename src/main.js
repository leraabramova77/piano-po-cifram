import './style.css';
import { parseLink, fetchTitle } from './link.js';
import { extractMelody, splitLines, longThreshold } from './melody.js';
import { keyboardRange, label, labelText, bestTranspose, isBlack, noteName } from './notation.js';
import { playNote, playSequence, stop } from './player.js';

const $ = (id) => document.getElementById(id);
const state = { raw: null, title: '', transpose: 0, mode: 'keys', sens: 0.5, speed: 1 };
let view = null; // { melody, lines, range }

// ---------- 1. Ссылка ----------
$('link-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const link = parseLink($('link').value);
  const box = $('embed');
  if (!link) {
    box.innerHTML = '<p class="error">Не похоже на ссылку. Скопируйте адрес песни целиком.</p>';
    return;
  }
  box.innerHTML = embedHtml(link);
  fetchTitle(link).then((t) => {
    if (t) setTitle(t);
  });
  if (link.kind === 'file') {
    try {
      const r = await fetch(link.url);
      if (!r.ok) throw new Error();
      await processArrayBuffer(await r.arrayBuffer());
    } catch {
      box.insertAdjacentHTML(
        'beforeend',
        '<p class="error">Файл по этой ссылке не скачивается из браузера. Скачайте его и загрузите кнопкой «Загрузить файл».</p>',
      );
    }
  }
});

function embedHtml(link) {
  if (link.kind === 'youtube')
    return `<iframe class="player" src="https://www.youtube-nocookie.com/embed/${link.id}" title="Плеер YouTube" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
  if (link.kind === 'spotify')
    return `<iframe class="player spotify" src="https://open.spotify.com/embed/${link.type}/${link.id}" title="Плеер Spotify" allow="autoplay; encrypted-media"></iframe>
      <p class="hint small">Spotify без входа играет только 30 секунд. Для всей песни войдите в Spotify в этом браузере.</p>`;
  if (link.kind === 'file') return `<audio class="player-audio" controls src="${escapeAttr(link.url)}"></audio>`;
  return `<p class="hint">Встроить плеер для этого сайта не получится. Откройте песню <a href="${escapeAttr(
    link.url,
  )}" target="_blank" rel="noopener">в этой же вкладке рядом</a> или в другой вкладке и запишите её звук (шаг 2).</p>`;
}

function setTitle(t) {
  state.title = t;
  $('title').value = t;
}

// ---------- 2. Звук ----------
$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (!state.title) setTitle(f.name.replace(/\.[^.]+$/, ''));
  await processArrayBuffer(await f.arrayBuffer());
  e.target.value = '';
});

$('btn-demo').addEventListener('click', async () => {
  setTitle('Ода к радости (Бетховен)');
  const r = await fetch(import.meta.env.BASE_URL + 'demo.wav');
  await processArrayBuffer(await r.arrayBuffer());
});

let recorder = null;
let recTimer = null;

$('btn-tab').addEventListener('click', async () => {
  if (!navigator.mediaDevices?.getDisplayMedia)
    return showError('Этот браузер не умеет записывать звук вкладки. Попробуйте Chrome или Edge на компьютере.');
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: true,
      preferCurrentTab: true,
      selfBrowserSurface: 'include',
      systemAudio: 'include',
    });
    stream.getVideoTracks().forEach((t) => t.stop());
    if (!stream.getAudioTracks().length)
      return showError('Звук не пришёл. Нажмите ещё раз и включите галочку «Поделиться звуком вкладки».');
    startRecording(new MediaStream(stream.getAudioTracks()));
  } catch {
    showError('Запись отменена.');
  }
});

$('btn-mic').addEventListener('click', async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    startRecording(stream);
  } catch {
    showError('Нет доступа к микрофону.');
  }
});

function startRecording(stream) {
  const chunks = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop());
    clearInterval(recTimer);
    $('rec').hidden = true;
    const blob = new Blob(chunks, { type: recorder.mimeType });
    recorder = null;
    if (blob.size < 1000) return showError('Запись получилась пустой.');
    await processArrayBuffer(await blob.arrayBuffer());
  };
  stream.getAudioTracks()[0].addEventListener('ended', () => recorder?.state === 'recording' && recorder.stop());
  recorder.start(1000);
  const t0 = Date.now();
  $('rec').hidden = false;
  $('rec-time').textContent = '0:00';
  recTimer = setInterval(() => {
    const s = Math.floor((Date.now() - t0) / 1000);
    $('rec-time').textContent = fmtTime(s);
    if (s >= 600) recorder?.stop(); // не больше 10 минут
  }, 500);
}
$('btn-stop').addEventListener('click', () => recorder?.state === 'recording' && recorder.stop());

let busy = false;
async function processArrayBuffer(ab) {
  if (busy) return;
  busy = true;
  setStatus('Готовлю звук…', 0);
  try {
    const { decodeToMono, transcribe } = await import('./transcribe.js');
    const audio = await decodeToMono(ab);
    setStatus('Слушаю песню и ищу ноты…', 0.02);
    const raw = await transcribe(audio, (p) =>
      setStatus(`Слушаю песню и ищу ноты… ${Math.round(p * 100)}%`, p),
    );
    state.raw = raw;
    state.transpose = 0;
    $('status').hidden = true;
    render();
    save();
    $('step-result').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    console.error(err);
    showError('Не получилось разобрать звук. Попробуйте другой файл или запишите заново.');
  } finally {
    busy = false;
  }
}

function setStatus(text, p) {
  $('status').hidden = false;
  $('status').classList.remove('err');
  $('status-text').textContent = text;
  $('bar-fill').style.width = `${Math.round(p * 100)}%`;
}
function showError(text) {
  $('status').hidden = false;
  $('status').classList.add('err');
  $('status-text').textContent = text;
  $('bar-fill').style.width = '0';
}

// ---------- 3. Туториал ----------
function computeView() {
  const melody = extractMelody(state.raw, { sensitivity: state.sens }).map((n) => ({
    ...n,
    pitch: n.pitch + state.transpose,
  }));
  return { melody, lines: splitLines(melody), range: keyboardRange(melody.map((n) => n.pitch)) };
}

function render() {
  if (!state.raw) return;
  stop();
  view = computeView();
  $('step-result').hidden = false;
  $('mode').value = state.mode;
  $('sens').value = state.sens;
  $('tr-val').textContent = state.transpose > 0 ? `+${state.transpose}` : state.transpose;
  renderKeyboard();
  renderLines();
}

function renderKeyboard() {
  const { range, melody } = view;
  const used = new Set(melody.map((n) => n.pitch));
  const kb = $('keyboard');
  kb.innerHTML = '';
  let whiteIndex = 0;
  for (let m = range.lo; m <= range.hi; m++) {
    const key = document.createElement('button');
    const black = isBlack(m);
    key.className = `key ${black ? 'black' : 'white'}${used.has(m) ? ' used' : ''}`;
    key.dataset.midi = m;
    if (black) key.style.left = `calc(${whiteIndex} * var(--kw) - var(--bw) / 2)`;
    else whiteIndex++;
    key.innerHTML = `${labelHtml(m)}<small>${noteName(m)}</small>`;
    key.title = noteName(m);
    key.addEventListener('click', () => flash(m, 0.5));
    kb.appendChild(key);
  }
  kb.style.setProperty('--whites', whiteIndex);
}

function labelHtml(m) {
  const { text, octave } = label(m, state.mode, view.range);
  const dots = '•'.repeat(Math.abs(octave));
  if (!octave) return `<span class="lbl">${text}</span>`;
  return `<span class="lbl">${octave > 0 ? `<i class="up">${dots}</i>` : ''}${text}${
    octave < 0 ? `<i class="down">${dots}</i>` : ''
  }</span>`;
}

function renderLines() {
  const { lines, melody } = view;
  const list = $('lines');
  list.innerHTML = '';
  if (!melody.length) {
    list.innerHTML =
      '<li class="empty">Мелодию не удалось услышать. Сдвиньте «Сколько нот брать» вправо или попробуйте запись погромче.</li>';
    return;
  }
  const longT = longThreshold(melody);
  let idx = 0;
  lines.forEach((line, li) => {
    const item = document.createElement('li');
    item.className = 'line';
    const head = document.createElement('div');
    head.className = 'line-head';
    head.innerHTML = `<span>Строчка ${li + 1}</span><span class="time">${fmtTime(Math.floor(line[0].start))}</span>`;
    const play = document.createElement('button');
    play.className = 'line-play';
    play.textContent = '▶';
    play.title = 'Сыграть строчку';
    const startIdx = idx;
    play.addEventListener('click', () => playFrom(startIdx, line.length));
    head.prepend(play);
    const notes = document.createElement('div');
    notes.className = 'notes';
    line.forEach((n) => {
      const chip = document.createElement('button');
      chip.className = `chip${isBlack(n.pitch) ? ' black' : ''}`;
      chip.dataset.i = idx++;
      const hold = n.end - n.start >= longT ? '<span class="hold">—</span>' : '';
      chip.innerHTML = `${labelHtml(n.pitch)}${hold}<small>${noteName(n.pitch)}</small>`;
      chip.addEventListener('click', () => flash(n.pitch, n.end - n.start));
      notes.appendChild(chip);
    });
    item.append(head, notes);
    list.appendChild(item);
  });
}

function flash(midi, dur) {
  playNote(midi, Math.min(1.5, dur));
  const key = document.querySelector(`.key[data-midi="${midi}"]`);
  if (!key) return;
  key.classList.add('on');
  setTimeout(() => key.classList.remove('on'), Math.min(1500, dur * 1000));
}

function playFrom(start, count) {
  const notes = view.melody.slice(start, start + count);
  clearHighlight();
  playSequence(notes, {
    speed: state.speed,
    onNote: (i) => {
      clearHighlight();
      const n = notes[i];
      document.querySelector(`.key[data-midi="${n.pitch}"]`)?.classList.add('on');
      const chip = document.querySelector(`.chip[data-i="${start + i}"]`);
      chip?.classList.add('on');
      chip?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    },
    onEnd: clearHighlight,
  });
}
function clearHighlight() {
  document.querySelectorAll('.on').forEach((el) => el.classList.remove('on'));
}

$('play-all').addEventListener('click', () => view && playFrom(0, view.melody.length));
$('stop-all').addEventListener('click', () => {
  stop();
  clearHighlight();
});
$('mode').addEventListener('change', (e) => {
  state.mode = e.target.value;
  render();
  save();
});
$('sens').addEventListener('change', (e) => {
  state.sens = +e.target.value;
  render();
  save();
});
$('speed').addEventListener('change', (e) => (state.speed = +e.target.value));
$('tr-down').addEventListener('click', () => shiftBy(-1));
$('tr-up').addEventListener('click', () => shiftBy(1));
$('tr-white').addEventListener('click', () => {
  const base = extractMelody(state.raw, { sensitivity: state.sens }).map((n) => n.pitch);
  state.transpose = bestTranspose(base);
  render();
  save();
});
function shiftBy(d) {
  state.transpose = Math.max(-12, Math.min(12, state.transpose + d));
  render();
  save();
}
$('title').addEventListener('input', (e) => {
  state.title = e.target.value;
  save();
});

$('copy').addEventListener('click', async () => {
  const text = tutorialText();
  try {
    await navigator.clipboard.writeText(text);
    $('copy').textContent = 'Скопировано ✓';
  } catch {
    $('copy').textContent = 'Не удалось скопировать';
  }
  setTimeout(() => ($('copy').textContent = 'Скопировать текстом'), 2000);
});
$('print').addEventListener('click', () => window.print());

export function tutorialText() {
  const { lines, range } = view;
  const longT = longThreshold(view.melody);
  const legend =
    state.mode === 'keys'
      ? `Клавиши пронумерованы слева направо, клавиша 1 — ${noteName(range.lo)}.`
      : "Цифры 1–7 = до-ре-ми-фа-соль-ля-си, ' — октавой выше, , — октавой ниже.";
  return [
    `🎹 ${state.title || 'Песня'} — пианино по цифрам`,
    legend,
    '',
    ...lines.map(
      (l) =>
        l
          .map((n) => labelText(n.pitch, state.mode, range) + (n.end - n.start >= longT ? '—' : ''))
          .join(' '),
    ),
  ].join('\n');
}

// ---------- Запоминаем последний туториал ----------
function save() {
  try {
    localStorage.setItem('piano-last', JSON.stringify(state));
  } catch {}
}
try {
  const s = JSON.parse(localStorage.getItem('piano-last') || 'null');
  if (s?.raw?.length) {
    Object.assign(state, s, { speed: 1 });
    $('title').value = state.title;
    render();
  }
} catch {}

function fmtTime(s) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function escapeAttr(s) {
  return s.replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]);
}

window.__piano = { state, get view() { return view; }, tutorialText };
