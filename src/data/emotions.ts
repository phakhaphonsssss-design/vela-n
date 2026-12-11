// How We Feel 64-Emotion Atlas (4 quadrants) + lookup maps. Moved from app.ts (P1, no behaviour change).
export const EMOTION_QUADRANTS = {
  high_pleasant: {
    id: 'high_pleasant',
    title: 'พลังงานสูง · เชิงบวก',
    subtitle: 'ตื่นตัว มีพลัง สดใส กระตือรือร้น',
    color: 'amber',
    hex: '#E0B04F',
    bgClass: 'bg-paper border-line',
    pillClass: 'bg-amber-400/20 hover:bg-amber-400/35 text-ink border-transparent',
    emotions: [
      { id: 'ecstatic', th: 'เบิกบานสุดขีด', en: 'Ecstatic', emoji: '🤩', energy: 5, valence: 5 },
      { id: 'inspired', th: 'มีแรงบันดาลใจ', en: 'Inspired', emoji: '✨', energy: 5, valence: 5 },
      { id: 'energized', th: 'เปี่ยมพลัง', en: 'Energized', emoji: '⚡', energy: 5, valence: 4 },
      { id: 'excited', th: 'ตื่นเต้นดีใจ', en: 'Excited', emoji: '🎉', energy: 5, valence: 4 },
      { id: 'enthusiastic', th: 'กระตือรือร้น', en: 'Enthusiastic', emoji: '🔥', energy: 4, valence: 4 },
      { id: 'joyful', th: 'ร่าเริงสดใส', en: 'Joyful', emoji: '😄', energy: 4, valence: 5 },
      { id: 'proud', th: 'ภูมิใจในตัวเอง', en: 'Proud', emoji: '🏆', energy: 4, valence: 5 },
      { id: 'optimistic', th: 'มองโลกแง่ดี', en: 'Optimistic', emoji: '🌈', energy: 4, valence: 4 },
      { id: 'focused', th: 'โฟกัสเต็มร้อย', en: 'Focused / Flow', emoji: '🎯', energy: 4, valence: 4 },
      { id: 'playful', th: 'สนุกสนานขี้เล่น', en: 'Playful', emoji: '🥳', energy: 4, valence: 4 },
      { id: 'motivated', th: 'มีแรงฮึดสู้', en: 'Motivated', emoji: '🚀', energy: 5, valence: 4 },
      { id: 'creative', th: 'หัวแล่นสร้างสรรค์', en: 'Creative', emoji: '🎨', energy: 4, valence: 4 },
      { id: 'confident', th: 'มั่นใจเต็มเปี่ยม', en: 'Confident', emoji: '🦁', energy: 4, valence: 5 },
      { id: 'amused', th: 'เพลิดเพลินขบขัน', en: 'Amused', emoji: '😊', energy: 3, valence: 4 },
      { id: 'curious', th: 'อยากรู้อยากลอง', en: 'Curious', emoji: '🧐', energy: 4, valence: 4 },
      { id: 'passionate', th: 'หลงใหลตั้งใจ', en: 'Passionate', emoji: '❤️‍🔥', energy: 5, valence: 5 }
    ]
  },
  low_pleasant: {
    id: 'low_pleasant',
    title: 'พลังงานต่ำ · สงบผ่อนคลาย',
    subtitle: 'ผ่อนคลาย สบายใจ นิ่งสงบ ขอบคุณ',
    color: 'emerald',
    hex: '#5FAE93',
    bgClass: 'bg-paper border-line',
    pillClass: 'bg-emerald-400/20 hover:bg-emerald-400/35 text-ink border-transparent',
    emotions: [
      { id: 'calm', th: 'สงบนิ่ง', en: 'Calm', emoji: '🌿', energy: 2, valence: 4 },
      { id: 'relaxed', th: 'ผ่อนคลายสบายตัว', en: 'Relaxed', emoji: '😌', energy: 1, valence: 4 },
      { id: 'grateful', th: 'รู้สึกขอบคุณ', en: 'Grateful', emoji: '🙏', energy: 2, valence: 5 },
      { id: 'content', th: 'อิ่มเอมพอใจ', en: 'Content', emoji: '🍵', energy: 2, valence: 4 },
      { id: 'peaceful', th: 'ร่มเย็นในใจ', en: 'Peaceful', emoji: '🕊️', energy: 1, valence: 5 },
      { id: 'serene', th: 'ปลอดโปร่งโล่งสบาย', en: 'Serene', emoji: '🌤️', energy: 1, valence: 5 },
      { id: 'safe', th: 'ปลอดภัยอุ่นใจ', en: 'Safe & Secure', emoji: '🏡', energy: 2, valence: 4 },
      { id: 'loved', th: 'ได้รับความรัก/อบอุ่น', en: 'Loved', emoji: '🤍', energy: 2, valence: 5 },
      { id: 'fulfilled', th: 'รู้สึกเติมเต็ม', en: 'Fulfilled', emoji: '🌕', energy: 2, valence: 5 },
      { id: 'balanced', th: 'สมดุลลงตัว', en: 'Balanced', emoji: '⚖️', energy: 2, valence: 4 },
      { id: 'rested', th: 'พักผ่อนเพียงพอ', en: 'Well-Rested', emoji: '🛌', energy: 2, valence: 4 },
      { id: 'thoughtful', th: 'ใคร่ครวญอย่างสงบ', en: 'Thoughtful', emoji: '💭', energy: 2, valence: 4 },
      { id: 'cozy', th: 'อบอุ่นสบาย', en: 'Cozy', emoji: '🧣', energy: 1, valence: 4 },
      { id: 'relieved', th: 'โล่งอกหายเหนื่อย', en: 'Relieved', emoji: '😮‍💨', energy: 2, valence: 4 },
      { id: 'mellow', th: 'ชิลล์สบายๆ', en: 'Mellow', emoji: '🍃', energy: 1, valence: 4 },
      { id: 'mindful', th: 'มีสติอยู่กับปัจจุบัน', en: 'Mindful', emoji: '🧘', energy: 2, valence: 5 }
    ]
  },
  high_unpleasant: {
    id: 'high_unpleasant',
    title: 'พลังงานสูง · ตึงเครียด',
    subtitle: 'กังวล เครียด เร่งรีบ หงุดหงิด ล้นมือ',
    color: 'rose',
    hex: '#CA695E',
    bgClass: 'bg-paper border-line',
    pillClass: 'bg-rose-400/20 hover:bg-rose-400/35 text-ink border-transparent',
    emotions: [
      { id: 'stressed', th: 'เครียดตึง', en: 'Stressed', emoji: '😣', energy: 4, valence: 2 },
      { id: 'anxious', th: 'กังวลใจ', en: 'Anxious', emoji: '😰', energy: 4, valence: 2 },
      { id: 'overwhelmed', th: 'งานล้นมือ/รับไม่ไหว', en: 'Overwhelmed', emoji: '🤯', energy: 5, valence: 1 },
      { id: 'frustrated', th: 'หงุดหงิดไม่ได้ดั่งใจ', en: 'Frustrated', emoji: '😤', energy: 4, valence: 2 },
      { id: 'irritated', th: 'รำคาญใจ', en: 'Irritated', emoji: '😒', energy: 3, valence: 2 },
      { id: 'restless', th: 'กระสับกระส่าย', en: 'Restless', emoji: '🌀', energy: 4, valence: 2 },
      { id: 'pressured', th: 'กดดันเร่งรีบ', en: 'Pressured', emoji: '⏱️', energy: 4, valence: 2 },
      { id: 'nervous', th: 'ประหม่าตื่นกลัว', en: 'Nervous', emoji: '😬', energy: 4, valence: 2 },
      { id: 'angry', th: 'โกรธเคือง', en: 'Angry', emoji: '😠', energy: 5, valence: 1 },
      { id: 'panicked', th: 'ตื่นตระหนก', en: 'Panicked', emoji: '😱', energy: 5, valence: 1 },
      { id: 'impatient', th: 'ใจร้อนรอไม่ไหว', en: 'Impatient', emoji: '⚡', energy: 4, valence: 2 },
      { id: 'jealous', th: 'เปรียบเทียบ/น้อยใจ', en: 'Envious', emoji: '👀', energy: 3, valence: 2 },
      { id: 'Scattered', th: 'สมาธิแตกซ่าน', en: 'Scattered', emoji: '🌪️', energy: 4, valence: 2 },
      { id: 'defensive', th: 'ระแวดระวังตัว', en: 'Defensive', emoji: '🛡️', energy: 4, valence: 2 },
      { id: 'shocked', th: 'ตกใจคาดไม่ถึง', en: 'Shocked', emoji: '😳', energy: 5, valence: 2 },
      { id: 'annoyed', th: 'ขุ่นเคืองใจ', en: 'Annoyed', emoji: '💢', energy: 4, valence: 2 }
    ]
  },
  low_unpleasant: {
    id: 'low_unpleasant',
    title: 'พลังงานต่ำ · เหนื่อยล้า',
    subtitle: 'อ่อนเพลีย ง่วง เบื่อ หมดไฟ เหงา',
    color: 'indigo',
    hex: '#5879C3',
    bgClass: 'bg-paper border-line',
    pillClass: 'bg-indigo-400/20 hover:bg-indigo-400/35 text-ink border-transparent',
    emotions: [
      { id: 'tired', th: 'เหนื่อยล้าอ่อนเพลีย', en: 'Tired', emoji: '😪', energy: 1, valence: 2 },
      { id: 'exhausted', th: 'หมดแรงสูบพลังงาน', en: 'Exhausted', emoji: '🪫', energy: 1, valence: 1 },
      { id: 'burned_out', th: 'หมดไฟ', en: 'Burned Out', emoji: '🕯️', energy: 1, valence: 1 },
      { id: 'bored', th: 'เบื่อหน่ายเนือยๆ', en: 'Bored', emoji: '🥱', energy: 1, valence: 2 },
      { id: 'sad', th: 'เศร้าซึม', en: 'Sad', emoji: '😢', energy: 1, valence: 1 },
      { id: 'lonely', th: 'เหงาโดดเดี่ยว', en: 'Lonely', emoji: '🌧️', energy: 1, valence: 1 },
      { id: 'unmotivated', th: 'ขี้เกียจ/ไร้แรงจูงใจ', en: 'Unmotivated', emoji: '🦥', energy: 1, valence: 2 },
      { id: 'disappointed', th: 'ผิดหวังเสียดาย', en: 'Disappointed', emoji: '😞', energy: 2, valence: 2 },
      { id: 'drained', th: 'สมองตื้อคิดไม่ออก', en: 'Mentally Drained', emoji: '🌫️', energy: 1, valence: 2 },
      { id: 'sleepy', th: 'ง่วงนอนมาก', en: 'Sleepy', emoji: '💤', energy: 1, valence: 2 },
      { id: 'insecure', th: 'ไม่มั่นใจในตัวเอง', en: 'Insecure', emoji: '🥀', energy: 2, valence: 2 },
      { id: 'guilty', th: 'รู้สึกผิดติดค้าง', en: 'Guilty', emoji: '😔', energy: 2, valence: 1 },
      { id: 'numb', th: 'ชาชินไร้ความรู้สึก', en: 'Numb', emoji: '🪨', energy: 1, valence: 2 },
      { id: 'homesick', th: 'โหยหา/คิดถึง', en: 'Nostalgic / Homesick', emoji: '🌆', energy: 2, valence: 2 },
      { id: 'helpless', th: 'เคว้งคว้างไปต่อไม่ถูก', en: 'Stuck', emoji: '⚓', energy: 1, valence: 1 },
      { id: 'gloomy', th: 'หม่นหมอง', en: 'Gloomy', emoji: '☁️', energy: 1, valence: 2 }
    ]
  }
};

// Lookup map for all emotions + positive set for Weekly Review correlations
export const EMOTION_BY_ID: Record<string, any> = {};
export const POSITIVE_EMO_IDS = new Set<string>();
Object.values(EMOTION_QUADRANTS).forEach(q => {
  q.emotions.forEach(e => {
    EMOTION_BY_ID[e.id] = { ...e, quadrant: q.id, quadrantTitle: q.title, color: q.color, hex: q.hex };
    if (q.id === 'high_pleasant' || q.id === 'low_pleasant') {
      POSITIVE_EMO_IDS.add(e.id);
    }
  });
});
