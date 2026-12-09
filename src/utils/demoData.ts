import { addDaysISO, type LifeOsCloudPayload } from './lifeMetrics';

/**
 * Generates a deterministic, realistic 14-day Thai demo dataset anchored to `todayIso`
 * so first-time users can preview rich heatmaps, flexible streaks, Spider Graph,
 * mood correlations, and Weekly Review without modifying their personal data.
 */
export function buildDemoDataset(todayIso: string): LifeOsCloudPayload {
  const trackers = [
    { id: 'sleep', name: 'การนอนหลับ', icon: '😴', unit: 'ชม.', target: 8, step: 0.5, color: 'indigo', weeklyGoal: 7 },
    { id: 'exercise', name: 'การออกกำลังกาย', icon: '🏋️', unit: 'นาที', target: 45, step: 15, color: 'emerald', weeklyGoal: 4 },
    { id: 'reading', name: 'การอ่านหนังสือ', icon: '📚', unit: 'นาที', target: 30, step: 10, color: 'violet', weeklyGoal: 5 },
    { id: 'water', name: 'การดื่มน้ำ', icon: '💧', unit: 'แก้ว', target: 8, step: 1, color: 'cyan', weeklyGoal: 7 },
    { id: 'mindfulness', name: 'โฟกัสและสมาธิ', icon: '🧘', unit: 'นาที', target: 60, step: 15, color: 'amber', weeklyGoal: 5 },
    { id: 'energy', name: 'ระดับพลังงาน', icon: '⚡', unit: 'คะแนน', target: 10, step: 1, color: 'rose', weeklyGoal: 7 },
  ];

  const sleepVals = [6.5, 7.0, 7.5, 6.0, 8.0, 8.5, 7.5, 7.0, 8.0, 7.5, 8.0, 8.5, 7.5, 8.0];
  const exerciseVals = [30, 0, 45, 0, 45, 60, 0, 45, 30, 0, 45, 45, 50, 45];
  const readingVals = [20, 15, 30, 10, 30, 40, 20, 30, 30, 25, 35, 30, 30, 30];
  const waterVals = [6, 7, 8, 5, 8, 8, 7, 8, 8, 8, 8, 9, 8, 7];
  const focusVals = [45, 30, 60, 20, 60, 75, 45, 60, 60, 45, 60, 75, 60, 45];
  const energyVals = [6, 7, 8, 5, 8, 9, 7, 8, 8, 7, 9, 9, 8, 8];

  const moodSeq = [
    { emotionId: 'calm', emoId: 'calm', quadrant: 'low_pleasant', time: '09:15', contexts: ['พักผ่อน'], note: 'เช้านี้เริ่มวันแบบไม่รีบร้อน' },
    { emotionId: 'focused', emoId: 'focused', quadrant: 'high_pleasant', time: '14:20', contexts: ['ทำงาน'], note: 'โฟกัสงานได้ดีขึ้นหลังพักดื่มน้ำ' },
    { emotionId: 'grateful', emoId: 'grateful', quadrant: 'low_pleasant', time: '21:10', contexts: ['ออกกำลังกาย'], note: 'ขอบคุณตัวเองที่ออกกำลังกายครบ' },
    { emotionId: 'tired', emoId: 'tired', quadrant: 'low_unpleasant', time: '19:40', contexts: ['ทำงาน'], note: 'นอนน้อยไปหน่อยเมื่อคืน' },
    { emotionId: 'energized', emoId: 'energized', quadrant: 'high_pleasant', time: '10:00', contexts: ['ออกกำลังกาย'], note: 'ออกกำลังกายตอนเช้าสดชื่นมาก' },
    { emotionId: 'content', emoId: 'content', quadrant: 'low_pleasant', time: '20:30', contexts: ['พักผ่อน'], note: 'วันหยุดพักผ่อนเต็มอิ่ม' },
    { emotionId: 'peaceful', emoId: 'peaceful', quadrant: 'low_pleasant', time: '21:00', contexts: ['พักผ่อน'], note: 'วันพักผ่อนสบายใจ' },
    { emotionId: 'motivated', emoId: 'motivated', quadrant: 'high_pleasant', time: '09:30', contexts: ['ทำงาน'], note: 'พร้อมลุยโปรเจกต์สัปดาห์ใหม่' },
    { emotionId: 'joyful', emoId: 'joyful', quadrant: 'high_pleasant', time: '18:15', contexts: ['ทำงาน'], note: 'ทำงานเสร็จก่อนเวลา' },
    { emotionId: 'stressed', emoId: 'stressed', quadrant: 'high_unpleasant', time: '16:00', contexts: ['ทำงาน'], note: 'ประชุมติดกันทั้งบ่าย' },
    { emotionId: 'proud', emoId: 'proud', quadrant: 'high_pleasant', time: '20:45', contexts: ['ออกกำลังกาย'], note: 'ปิดงานสำคัญและวิ่งครบ 45 นาที' },
    { emotionId: 'joyful', emoId: 'joyful', quadrant: 'high_pleasant', time: '19:20', contexts: ['อยู่กับครอบครัว/เพื่อน'], note: 'พลังงานดีมากทั้งวัน' },
    { emotionId: 'serene', emoId: 'serene', quadrant: 'low_pleasant', time: '21:30', contexts: ['อ่านหนังสือ'], note: 'อ่านหนังสือก่อนนอน 30 นาที' },
    { emotionId: 'inspired', emoId: 'inspired', quadrant: 'high_pleasant', time: '10:15', contexts: ['ทำงาน'], note: 'หัวโล่งและมีไอเดียใหม่ๆ เพียบ' },
  ];

  const logs: LifeOsCloudPayload['logs'] = {};
  const moods: LifeOsCloudPayload['moods'] = {};
  const reflections: LifeOsCloudPayload['reflections'] = {};
  const dayUpdatedAt: Record<string, number> = {};
  const now = Date.now();

  for (let i = 0; i < 14; i++) {
    const dateKey = addDaysISO(todayIso, i - 13);
    logs[dateKey] = {
      sleep: sleepVals[i],
      exercise: exerciseVals[i],
      reading: readingVals[i],
      water: waterVals[i],
      mindfulness: focusVals[i],
      energy: energyVals[i],
    };
    moods[dateKey] = [
      {
        id: `demo_mood_${i}`,
        ...moodSeq[i],
      },
    ];
    const factors =
      exerciseVals[i] >= 45
        ? ['☀️ รับแสงแดดเช้า', '🥗 กินอาหารคลีน/โปรตีนถึง', '📵 งดจอก่อนนอน 1 ชม.']
        : i === 9
          ? ['☕ ดื่มคาเฟอีนหลังบ่าย 2']
          : ['☀️ รับแสงแดดเช้า', '🌳 ออกไปเดินธรรมชาติ'];
    reflections[dateKey] = {
      factors,
      tags: factors,
      win:
        exerciseVals[i] >= 45
          ? 'ออกกำลังกายครบตามเป้าและโฟกัสงานสำคัญเสร็จตามเวลา'
          : 'ประคองจังหวะชีวิตและดื่มน้ำสม่ำเสมอ',
      gratitude: 'ขอบคุณร่างกายที่แข็งแรงและเวลาคุณภาพกับตัวเอง',
    };
    dayUpdatedAt[dateKey] = now - (13 - i) * 3600 * 1000;
  }

  // Mark 4 days ago as a Rest Day to demonstrate streak protection
  const restDays = [addDaysISO(todayIso, -4)];

  const todos = [
    {
      id: 'demo_todo_1',
      title: 'สรุปแผนงานประจำสัปดาห์และจัดลำดับ P1',
      date: todayIso,
      time: '09:30',
      duration: 45,
      priority: 1,
      category: 'work',
      completed: true,
    },
    {
      id: 'demo_todo_2',
      title: 'วิ่งโซน 2 หรือเวทเทรนนิ่ง 45 นาที',
      date: todayIso,
      time: '17:30',
      duration: 45,
      priority: 2,
      category: 'exercise',
      completed: false,
    },
    {
      id: 'demo_todo_3',
      title: 'อ่านหนังสือ 20 หน้าก่อนนอนและงดจอมือถือ',
      date: todayIso,
      time: '21:30',
      duration: 30,
      priority: 3,
      category: 'study',
      completed: false,
    },
  ];

  const routines = [
    {
      id: 'demo_rt_1',
      title: 'ดื่มน้ำ 1 แก้ว + รับแสงแดดเช้า 10 นาที',
      time: '07:30',
      duration: 15,
      priority: 2,
      category: 'personal',
      recurrence: 'daily',
      anchorDate: addDaysISO(todayIso, -13),
      completedDates: {
        [addDaysISO(todayIso, -2)]: true,
        [addDaysISO(todayIso, -1)]: true,
        [todayIso]: true,
      },
    },
    {
      id: 'demo_rt_2',
      title: 'เช็คอินอารมณ์และจด 1 เรื่องที่ภูมิใจก่อนนอน',
      time: '22:00',
      duration: 15,
      priority: 3,
      category: 'rest',
      recurrence: 'daily',
      anchorDate: addDaysISO(todayIso, -13),
      completedDates: {
        [addDaysISO(todayIso, -1)]: true,
      },
    },
  ];

  return {
    trackers,
    logs,
    moods,
    routines,
    todos,
    reflections,
    photos: {},
    restDays,
    sectionPrefs: { hubMatrixCollapsed: false, hubPhotosCollapsed: false, hubReflectionCollapsed: false },
    onboardingDone: true,
    dayUpdatedAt,
  };
}
