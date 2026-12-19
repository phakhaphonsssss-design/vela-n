// "This month" picture: 1080x1350 PNG drawn on this device, then shared or downloaded. Content: insights/summary.ts.
import type { AppCtx } from '../appContext';
import { buildMonthCard, type MonthCard } from '../insights/summary';
import { CAUSE_NOTE } from '../insights/text';
import { getTodayISO } from '../utils/dates';

const WIDTH = 1080;
const HEIGHT = 1350;
const PAD = 88;
const INNER = WIDTH - PAD * 2;
const font = (size: number, weight: 400 | 500 | 600) => `${weight} ${size}px "IBM Plex Sans", "IBM Plex Sans Thai Looped", sans-serif`;

let fontsLoading: Promise<unknown> | null = null;

/**
 * A canvas does not wait for web fonts, and the Thai part of a font is only fetched once Thai text asks for it.
 * Called when the summary opens, so a press on the button can share at once (sharing needs a recent press).
 */
export function preloadCardFonts() {
  fontsLoading ??= Promise.all(([400, 500, 600] as const).map((w) => document.fonts.load(font(32, w), 'ภาษาไทย Aa 123')))
    .then(() => document.fonts.ready)
    .catch(() => { fontsLoading = null; }); // offline without a cached font: the system font is used
  return fontsLoading;
}

/** Thai has no spaces between words: break at word boundaries. */
function wrap(c: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const words = 'Segmenter' in Intl
    ? [...new Intl.Segmenter('th', { granularity: 'word' }).segment(text)].map((s) => s.segment)
    : [...text];
  const lines = [''];
  for (const word of words) {
    const last = lines.length - 1;
    if (lines[last].endsWith('(')) { // never leave an opening bracket at the end of a line
      lines[last] += word;
      if (c.measureText(lines[last]).width <= width) continue;
      const at = lines[last].lastIndexOf('(');
      lines.push(lines[last].slice(at));
      lines[last] = lines[last].slice(0, at);
      continue;
    }
    if (lines[last] && c.measureText(lines[last] + word).width > width) lines.push(word.trimStart());
    else lines[last] += word;
  }
  if (lines.length <= maxLines) return lines;
  return [...lines.slice(0, maxLines - 1), fit(c, lines.slice(maxLines - 1).join(''), width)];
}

/** One line, cut with "…" when too long. */
function fit(c: CanvasRenderingContext2D, text: string, width: number): string {
  if (c.measureText(text).width <= width) return text;
  const letters = 'Segmenter' in Intl ? [...new Intl.Segmenter('th').segment(text)].map((s) => s.segment) : [...text];
  while (letters.length && c.measureText(`${letters.join('')}…`).width > width) letters.pop();
  return `${letters.join('')}…`;
}

function paint(card: MonthCard): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const c = canvas.getContext('2d')!;
  const styles = getComputedStyle(document.documentElement);
  const color = (name: string) => styles.getPropertyValue(`--vela-${name}`).trim();
  const { summary } = card;

  const text = (value: string, x: number, y: number, size: number, weight: 400 | 500 | 600, ink = 'ink', align: CanvasTextAlign = 'left') => {
    c.font = font(size, weight);
    c.fillStyle = color(ink);
    c.textAlign = align;
    c.fillText(value, x, y);
  };
  const rule = (y: number) => {
    c.fillStyle = color('line');
    c.fillRect(PAD, y, INNER, 2);
  };

  c.fillStyle = color('paper');
  c.fillRect(0, 0, WIDTH, HEIGHT);

  text('VELA', PAD, 124, 30, 600, 'ink-2');
  text(card.title, PAD, 208, 64, 600);

  // Three counts
  const counts: [string, string][] = [
    [`${summary.loggedDays}`, `วันที่บันทึก จาก ${summary.days} วัน`],
    [summary.mood === null ? '–' : summary.mood.toFixed(1), 'อารมณ์เฉลี่ย เต็ม 5'],
    [`${summary.restDays}`, 'วันพัก'],
  ];
  counts.forEach(([value, label], i) => {
    const x = PAD + (INNER / 3) * i;
    text(value, x, 324, 64, 600);
    text(label, x, 368, 26, 400, 'ink-2');
  });
  rule(420);

  // Days at goal, the most first
  text('ทำถึงเป้า', PAD, 486, 30, 500, 'ink-2');
  const habits = summary.habits.filter((h) => h.goalDays > 0).sort((a, b) => b.goalDays - a.goalDays).slice(0, 4);
  if (!habits.length) text('ยังไม่มีวันที่ถึงเป้าในเดือนนี้', PAD, 548, 32, 400);
  habits.forEach((h, i) => {
    const y = 546 + i * 84;
    c.font = font(32, 500);
    text(fit(c, h.name, INNER - 180), PAD, y, 32, 500);
    text(`${h.goalDays} วัน`, WIDTH - PAD, y, 32, 500, 'ink', 'right');
    c.fillStyle = color('line');
    c.fillRect(PAD, y + 20, INNER, 12);
    c.fillStyle = color('focus');
    c.beginPath();
    c.roundRect(PAD, y + 20, INNER * (h.goalDays / summary.days), 12, [0, 6, 6, 0]);
    c.fill();
  });
  rule(886);

  text('อารมณ์ที่พบบ่อย', PAD, 952, 30, 500, 'ink-2');
  const emotions = summary.emotions.slice(0, 3);
  if (!emotions.length) text('ยังไม่มีบันทึกอารมณ์ในเดือนนี้', PAD, 1010, 32, 400);
  emotions.forEach((e, i) => {
    const x = PAD + (INNER / 3) * i;
    c.font = font(32, 500);
    text(fit(c, `${e.emoji} ${e.th}`, INNER / 3 - 24), x, 1010, 32, 500);
    text(`${e.count} ครั้ง`, x, 1050, 26, 400, 'ink-2');
  });

  if (card.insight) {
    rule(1096);
    c.font = font(34, 500);
    const lines = wrap(c, card.insight.sentence, INNER, 2);
    lines.forEach((l, i) => text(l, PAD, 1162 + i * 52, 34, 500));
    text(`${card.insight.evidence} · ${CAUSE_NOTE}`, PAD, 1162 + lines.length * 52 + 4, 24, 400, 'ink-2');
  }
  return canvas;
}

async function shareMonthCard(ctx: AppCtx) {
  const today = getTodayISO();
  // A slow network must not block the card: after 3 s it is drawn with the system font
  await Promise.race([preloadCardFonts(), new Promise((done) => setTimeout(done, 3000))]);
  const canvas = paint(buildMonthCard(ctx.state, today));
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('canvas.toBlob returned nothing');
  const file = new File([blob], `vela-${today.slice(0, 7)}.png`, { type: 'image/png' });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return; // the user closed the share sheet
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  ctx.showToast('ดาวน์โหลดการ์ดเดือนนี้แล้ว');
}

export function bindMonthCardEvents(ctx: AppCtx) {
  const btn = document.getElementById('btnMonthCard') as HTMLButtonElement;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try {
      await shareMonthCard(ctx);
    } catch (e) {
      ctx.showToast('สร้างการ์ดไม่สำเร็จ ลองกดอีกครั้ง');
    } finally {
      btn.disabled = false;
    }
  });
}
