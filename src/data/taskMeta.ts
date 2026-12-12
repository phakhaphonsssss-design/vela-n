// Display metadata for task priority and category (pure data, no state).

export const PRIORITY_META = {
  1: { label: 'P1', name: 'สำคัญสุด', badge: 'bg-focus/10 text-focus border-focus/30', ring: 'border-zinc-400 dark:border-zinc-500' },
  2: { label: 'P2', name: 'สำคัญมาก', badge: 'bg-recharge/15 text-recharge-ink border-recharge/30', ring: 'border-zinc-400 dark:border-zinc-500' },
  3: { label: 'P3', name: 'ปกติ', badge: 'bg-surface text-ink-2 border-line', ring: 'border-zinc-400 dark:border-zinc-500' },
  4: { label: 'P4', name: 'ทั่วไป', badge: 'bg-surface text-ink-2 border-line', ring: 'border-zinc-400 dark:border-zinc-500' }
};

export const CATEGORY_META = {
  work:        { label: '💼 งานหลัก', color: 'indigo' },
  exercise:    { label: '🏋️ ออกกำลังกาย', color: 'emerald' },
  rest:        { label: '☕ ช่วงพัก', color: 'amber' },
  study:       { label: '📚 อ่านหนังสือ', color: 'violet' },
  personal:    { label: '🌱 ส่วนตัว', color: 'cyan' },
  anniversary: { label: '🎂 วันสำคัญประจำปี', color: 'rose' }
};
