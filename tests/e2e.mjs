// Проверка в невидимом браузере: открывает сайт, распознаёт пример и загруженный файл,
// сравнивает номера клавиш с настоящей мелодией. Сайт должен быть запущен: npm run preview
// Запуск: node tests/e2e.mjs [адрес] [папка-для-скриншотов]
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { MELODY } from '../scripts/make-demo.mjs';

const URL_ = process.argv[2] || 'http://127.0.0.1:5181/';
const SHOTS = process.argv[3] || '.';
const shell = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell`;

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || (existsSync(shell) ? shell : undefined),
});
const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

let fails = 0;
const check = (ok, msg) => {
  console.log(ok ? '✔' : '✖', msg);
  if (!ok) fails++;
};

await page.goto(URL_);
await page.evaluate(() => localStorage.clear());
await page.reload();

// Ссылка YouTube → встроенный плеер
await page.fill('#link', 'https://youtu.be/dQw4w9WgXcQ');
await page.click('#link-form button');
check(
  (await page.getAttribute('#embed iframe', 'src'))?.includes('youtube-nocookie.com/embed/dQw4w9WgXcQ'),
  'ссылка YouTube превращается во встроенный плеер',
);

const expected = MELODY.map(([m]) => m);
const sameMelody = (got) => {
  const shift = got[0] - expected[0];
  let ok = 0;
  for (let i = 0; i < Math.min(got.length, expected.length); i++) if (got[i] - shift === expected[i]) ok++;
  return { ok, total: expected.length, len: got.length };
};

async function runAndCheck(name, trigger) {
  const t0 = Date.now();
  await trigger();
  await page.waitForSelector('#step-result:not([hidden]) .chip', { timeout: 180000 });
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  const got = await page.evaluate(() => window.__piano.view.melody.map((n) => n.pitch));
  const r = sameMelody(got);
  check(r.ok >= r.total * 0.9 && Math.abs(r.len - r.total) <= 3, `${name}: угадано ${r.ok} из ${r.total} нот (нашлось ${r.len}), ${sec} с`);
  return got;
}

await runAndCheck('пример «Ода к радости»', () => page.click('#btn-demo'));

const numbers = await page.$$eval('.chip .lbl', (els) => els.map((e) => e.textContent));
console.log('  первая строчка:', numbers.slice(0, 12).join(' '));
const lines = await page.$$eval('.line', (els) => els.length);
check(lines >= 2, `туториал разбит на строчки (${lines})`);
const keys = await page.$$eval('.key', (els) => els.map((e) => e.querySelector('.lbl').textContent));
check(keys[0] === '1' && keys.length >= 8, `клавиатура пронумерована: ${keys.join(' ')}`);
await page.screenshot({ path: `${SHOTS}/tutorial.png`, fullPage: true });

// Режим до-ре-ми
await page.selectOption('#mode', 'doremi');
const doremi = await page.evaluate(() => window.__piano.tutorialText());
check(doremi.split('\n')[3].startsWith('3 3 4 5 5 4 3 2'), 'режим до-ре-ми: «3 3 4 5 5 4 3 2 …»');
await page.selectOption('#mode', 'keys');

// Транспонирование
await page.click('#tr-up');
check((await page.textContent('#tr-val')) === '+1', 'кнопка «выше» сдвигает тональность');
await page.click('#tr-white');
const blacks = await page.$$eval('.chip.black', (e) => e.length);
check(blacks === 0, 'кнопка «без чёрных клавиш» убирает чёрные клавиши');

// Проигрывание: подсветка клавиш
await page.click('#play-all');
await page.waitForSelector('.key.on', { timeout: 3000 }).then(
  () => check(true, 'при проигрывании подсвечиваются клавиши'),
  () => check(false, 'при проигрывании подсвечиваются клавиши'),
);
await page.click('#stop-all');

// Загрузка файла
await page.evaluate(() => (document.getElementById('step-result').hidden = true));
await runAndCheck('загруженный файл', () =>
  page.setInputFiles('#file', fileURLToPath(new URL('../public/demo.wav', import.meta.url))),
);

// Туториал сохраняется после перезагрузки
await page.reload();
check(await page.isVisible('#step-result .chip'), 'после перезагрузки туториал на месте');

// Телефон
await page.setViewportSize({ width: 390, height: 844 });
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
check(!overflow, 'на телефоне нет горизонтальной прокрутки страницы');
await page.screenshot({ path: `${SHOTS}/phone.png`, fullPage: false });

check(errors.length === 0, `ошибок в консоли нет${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
console.log(fails ? `\nНе прошло проверок: ${fails}` : '\nВсе проверки прошли.');
process.exit(fails ? 1 : 0);
