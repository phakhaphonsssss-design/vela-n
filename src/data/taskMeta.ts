// Display metadata for task priority and category (pure data, no state).

export const PRIORITY_META = {
  1: { label: 'P1', name: 'สำคัญสุด', badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30', ring: 'border-rose-500' },
  2: { label: 'P2', name: 'สำคัญมาก', badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30', ring: 'border-amber-500' },
  3: { label: 'P3', name: 'ปกติ', badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30', ring: 'border-sky-500' },
  4: { label: 'P4', name: 'ทั่วไป', badge: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 border-zinc-400/30', ring: 'border-zinc-400' }
};

export const CATEGORY_META = {
  work:        { label: '💼 งานหลัก', color: 'indigo' },
  exercise:    { label: '🏋️ ออกกำลังกาย', color: 'emerald' },
  rest:        { label: '☕ ช่วงพัก', color: 'amber' },
  study:       { label: '📚 อ่านหนังสือ', color: 'violet' },
  personal:    { label: '🌱 ส่วนตัว', color: 'cyan' },
  anniversary: { label: '🎂 วันสำคัญประจำปี', color: 'rose' }
};
