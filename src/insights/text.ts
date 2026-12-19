// Thai wording of insights. Never advises, never blames; says "goes with", not "causes".
import type { Confidence, Insight, Strength } from './engine';

export const CONFIDENCE_TEXT: Record<Confidence, string> = {
  unsure: 'ยังไม่แน่ใจ',
  emerging: 'เริ่มเห็นแนวโน้ม',
  clear: 'ค่อนข้างชัด',
};
export const STRENGTH_TEXT: Record<Strength, string> = { small: 'เล็กน้อย', medium: 'ปานกลาง', large: 'มาก' };
export const WEEKDAY_TEXT = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];
export const CAUSE_NOTE = 'ความสัมพันธ์ไม่ได้แปลว่าเป็นสาเหตุ';

/** Plain text: escape it before putting it in HTML, the tracker name is typed by the user. */
export function insightSentence(insight: Insight): string {
  if (insight.status === 'needMoreDays') return `อีก ${insight.daysLeft} วันจะเริ่มเห็นแพทเทิร์น`;
  if (insight.status === 'notFound') return 'ยังไม่เห็นความเกี่ยวข้องที่ชัดในช่วงนี้';
  const name = (insight.trackerName ?? '').split(' (')[0];
  const direction = insight.effect > 0 ? 'ดีกว่า' : 'แย่กว่า';
  const points = Math.abs(insight.effect).toFixed(1);
  switch (insight.kind) {
    case 'goal': return `วันที่${name}ถึงเป้า อารมณ์${direction}ประมาณ ${points} คะแนน (เต็ม 5)`;
    case 'amount': return `วันที่${name}มากกว่า อารมณ์มัก${direction}`;
    case 'yesterday': return `หลังวันที่${name}มากกว่า อารมณ์วันถัดไปมัก${direction}`;
    case 'weekday': return `${WEEKDAY_TEXT[insight.numbers.weekday!]}พลังงานมักต่ำกว่าค่าเฉลี่ยประมาณ ${points} คะแนน (เต็ม 5)`;
  }
}

/** "จาก 42 วัน · ค่อนข้างชัด" */
export function insightEvidence(insight: Insight): string {
  return insight.status === 'found' ? `จาก ${insight.days} วัน · ${CONFIDENCE_TEXT[insight.confidence]}` : '';
}
