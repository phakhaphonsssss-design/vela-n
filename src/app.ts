// @ts-nocheck
import Chart from "chart.js/auto";
import { cloudSync, type CloudUser, type SyncChangeOptions } from "./services/cloudSync";
import { loadAllLocalPhotos, saveAllLocalPhotos } from "./services/localMediaDb";
import { clampWeeklyGoal, sanitizeLifeOsPayload } from "./utils/lifeMetrics";
import { buildWeeklyReview, computeFlexibleStreak, formatStreakBadgeText } from "./utils/streaksAndReview";
import { mergeCloudPayloads } from "./utils/syncMerge";
import { buildDemoDataset } from "./utils/demoData";

export function startApp() {
      // -----------------------------------------------------------
      // 1. CLOUD SYNC, SANDBOX & GRANULAR DIRTY TRACKING
      // -----------------------------------------------------------
      let currentUser: CloudUser | null = null;
      let unsubscribeCloudState: (() => void) | null = null;
      let isApplyingRemoteState = false;
      let isDemoMode = false;
      let realStateSnapshot = null;
      const pendingDirtyDates = new Set();
      let pendingChangedPhotos = [];
      const pendingDeletedPhotoIds = new Set();
      let pendingSyncRoot = false;
      let pendingFullSync = false;
      let cloudPushDebounceTimer = null;


      // -----------------------------------------------------------
      // 2. HOW WE FEEL 64-EMOTION ATLAS (4 QUADRANTS)
      // -----------------------------------------------------------
      const EMOTION_QUADRANTS = {
        high_pleasant: {
          id: 'high_pleasant',
          title: 'พลังงานสูง · เชิงบวก',
          subtitle: 'ตื่นตัว มีพลัง สดใส กระตือรือร้น',
          color: 'amber',
          hex: '#F59E0B',
          bgClass: 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60',
          pillClass: 'bg-amber-400/20 hover:bg-amber-400/35 text-amber-900 dark:text-amber-200 border-amber-400/40',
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
          hex: '#10B981',
          bgClass: 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/60',
          pillClass: 'bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-900 dark:text-emerald-200 border-emerald-500/40',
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
          hex: '#F43F5E',
          bgClass: 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/60',
          pillClass: 'bg-rose-500/20 hover:bg-rose-500/35 text-rose-900 dark:text-rose-200 border-rose-500/40',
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
          hex: '#6366F1',
          bgClass: 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/80 dark:border-indigo-800/60',
          pillClass: 'bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-900 dark:text-indigo-200 border-indigo-500/40',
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
      const EMOTION_BY_ID = {};
      const POSITIVE_EMO_IDS = new Set();
      Object.values(EMOTION_QUADRANTS).forEach(q => {
        q.emotions.forEach(e => {
          EMOTION_BY_ID[e.id] = { ...e, quadrant: q.id, quadrantTitle: q.title, color: q.color, hex: q.hex };
          if (q.id === 'high_pleasant' || q.id === 'low_pleasant') {
            POSITIVE_EMO_IDS.add(e.id);
          }
        });
      });

      // -----------------------------------------------------------
      // 3. COLOR PALETTE HELPERS FOR PROPORTIONAL HEATMAPS (Forte)
      // -----------------------------------------------------------
      const COLOR_PALETTES = {
        emerald: ['#F4F4F5', '#D1FAE5', '#6EE7B7', '#34D399', '#10B981', '#047857'],
        indigo:  ['#F4F4F5', '#E0E7FF', '#A5B4FC', '#818CF8', '#6366F1', '#4338CA'],
        amber:   ['#F4F4F5', '#FEF3C7', '#FCD34D', '#FBBF24', '#F59E0B', '#B45309'],
        rose:    ['#F4F4F5', '#FFE4E6', '#FDA4AF', '#FB7185', '#F43F5E', '#BE123C'],
        cyan:    ['#F4F4F5', '#CFFAFE', '#67E8F9', '#22D3EE', '#06B6D4', '#0E7490'],
        violet:  ['#F4F4F5', '#EDE9FE', '#C4B5FD', '#A78BFA', '#8B5CF6', '#6D28D9'],
        orange:  ['#F4F4F5', '#FFEDD5', '#FDBA74', '#FB923C', '#F97316', '#C2410C']
      };

      const COLOR_PALETTES_DARK = {
        emerald: ['#27272A', '#064E3B', '#065F46', '#047857', '#059669', '#10B981'],
        indigo:  ['#27272A', '#1E1B4B', '#312E81', '#3730A3', '#4F46E5', '#6366F1'],
        amber:   ['#27272A', '#451A03', '#78350F', '#92400E', '#D97706', '#F59E0B'],
        rose:    ['#27272A', '#4C0519', '#881337', '#9F1239', '#E11D48', '#F43F5E'],
        cyan:    ['#27272A', '#083344', '#164E63', '#155E75', '#0891B2', '#06B6D4'],
        violet:  ['#27272A', '#2E1065', '#4C1D95', '#5B21B6', '#7C3AED', '#8B5CF6'],
        orange:  ['#27272A', '#431407', '#7C2D12', '#9A3412', '#EA580C', '#F97316']
      };

      function getIntensityLevel(value, target) {
        if (!value || value <= 0 || !target || target <= 0) return 0;
        const ratio = value / target;
        if (ratio < 0.35) return 1;
        if (ratio < 0.65) return 2;
        if (ratio < 0.90) return 3;
        if (ratio < 1.15) return 4;
        return 5; // Exceeded or hit 100%+
      }

      function getHeatmapCellHex(colorName, level) {
        const isDark = document.documentElement.classList.contains('dark');
        const map = isDark ? COLOR_PALETTES_DARK : COLOR_PALETTES;
        const shades = map[colorName] || map.emerald;
        return shades[Math.min(5, Math.max(0, level))];
      }

      // -----------------------------------------------------------
      // 4. DATE UTILITIES
      // -----------------------------------------------------------
      function formatDateISO(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
      }

      function parseDateISO(dateStr) {
        const [y, m, d] = dateStr.split('-').map(Number);
        return new Date(y, m - 1, d);
      }

      function addDaysISO(dateStr, delta) {
        const dt = parseDateISO(dateStr);
        dt.setDate(dt.getDate() + delta);
        return formatDateISO(dt);
      }

      function formatThaiDateReadable(dateStr) {
        const dt = parseDateISO(dateStr);
        return dt.toLocaleDateString('th-TH', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        });
      }

      function formatShortDayMonth(dateStr) {
        const dt = parseDateISO(dateStr);
        return dt.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' });
      }

      // Use current date (2026-11-04 or browser date)
      const TODAY_ISO = formatDateISO(new Date());

      // -----------------------------------------------------------
      // 5. CLEAN ZERO-MOCK DEFAULT STATE + CURATED PRESETS
      // -----------------------------------------------------------
      const CURATED_PRESET_TRACKERS = [
        { id: 'energy', name: 'ระดับพลังงาน', icon: '⚡', unit: 'คะแนน', target: 10, step: 1, color: 'amber', desc: 'ติดตามความสดชื่นและระดับพลังงานในแต่ละวัน' },
        { id: 'screen_free', name: 'เวลาปลอดหน้าจอ', icon: '📵', unit: 'นาที', target: 60, step: 15, color: 'rose', desc: 'พักสายตาและงดหน้าจอก่อนนอนเพื่อคุณภาพการนอนที่ดีขึ้น' },
        { id: 'sunlight', name: 'รับแสงแดดธรรมชาติ', icon: '☀️', unit: 'นาที', target: 20, step: 5, color: 'orange', desc: 'ออกไปรับแสงแดดช่วงเช้าเพื่อปรับสมดุลนาฬิกาชีวิต' },
        { id: 'steps', name: 'การเดินขยับร่างกาย', icon: '👟', unit: 'พันก้าว', target: 8, step: 1, color: 'emerald', desc: 'ติดตามก้าวเดินและการเคลื่อนไหวร่างกายในแต่ละวัน' },
        { id: 'nutrition', name: 'มื้ออาหารสุขภาพ', icon: '🥗', unit: 'มื้อ', target: 3, step: 1, color: 'emerald', desc: 'ทานอาหารที่มีประโยชน์ครบมื้อและลดของหวาน' },
        { id: 'coding_skill', name: 'ฝึกฝนพัฒนาทักษะ', icon: '💻', unit: 'นาที', target: 60, step: 15, color: 'indigo', desc: 'สะสมชั่วโมงการเรียนรู้ทักษะใหม่หรือทำงานสำคัญ' },
        { id: 'social', name: 'เวลาคุณภาพกับคนรอบข้าง', icon: '🤝', unit: 'นาที', target: 45, step: 15, color: 'violet', desc: 'ใช้เวลากับครอบครัว เพื่อน หรือคนที่คุณรัก' },
        { id: 'saving', name: 'คุมงบและออมเงิน', icon: '💰', unit: 'ครั้ง', target: 1, step: 1, color: 'cyan', desc: 'เช็คอินวันที่ใช้จ่ายตามแผนโดยไม่ซื้อของเกินจำเป็น' }
      ];

      function buildDefaultState() {
        // 6 Core Wheel-of-Life dimensions (All logs start at 0 — NO FAKE/MAKEUP DATA)
        const trackers = [
          { id: 'sleep', name: 'การนอนหลับ', icon: '😴', unit: 'ชม.', target: 8, step: 0.5, color: 'indigo', weeklyGoal: 7 },
          { id: 'exercise', name: 'การออกกำลังกาย', icon: '🏋️', unit: 'นาที', target: 45, step: 15, color: 'emerald', weeklyGoal: 4 },
          { id: 'reading', name: 'การอ่านหนังสือ', icon: '📚', unit: 'นาที', target: 30, step: 10, color: 'violet', weeklyGoal: 5 },
          { id: 'water', name: 'การดื่มน้ำ', icon: '💧', unit: 'แก้ว', target: 8, step: 1, color: 'cyan', weeklyGoal: 7 },
          { id: 'mindfulness', name: 'โฟกัสและสมาธิ', icon: '🧘', unit: 'นาที', target: 60, step: 15, color: 'amber', weeklyGoal: 5 },
          { id: 'energy', name: 'ระดับพลังงาน', icon: '⚡', unit: 'คะแนน', target: 10, step: 1, color: 'rose', weeklyGoal: 7 }
        ];

        return {
          selectedDate: TODAY_ISO,
          activeView: 'today',
          todoSubTab: 'weekly',
          calendarMode: 'month',
          calendarFocusDate: TODAY_ISO,
          analyticsStartDate: addDaysISO(TODAY_ISO, -13),
          analyticsEndDate: TODAY_ISO,
          analyticsPreset: '14',
          selectedColorModal: 'emerald',
          selectedEmotionDraft: 'inspired',
          selectedMoodContexts: [],
          moodQuadrantFilter: 'all',
          dayTodoFilter: 'all',
          trackers,
          logs: {},         // Clean empty logs
          moods: {},        // Clean empty moods
          routines: [],     // Clean empty routines
          todos: [],        // Clean empty todos
          reflections: {},  // reflections[dateStr] = { win: '', gratitude: '', factors: [] }
          photos: {},       // Stored locally in IndexedDB + individual docs in Firestore /photos
          restDays: [],     // Flexible streak Rest Days (YYYY-MM-DD)
          sectionPrefs: {
            hubMatrixCollapsed: false,
            hubPhotosCollapsed: false,
            hubReflectionCollapsed: false
          },
          onboardingDone: false,
          dayUpdatedAt: {}
        };
      }

      const STORAGE_KEY = 'vela_life_os_v1';
      const LEGACY_STORAGE_KEY = 'kronos_life_os_clean_v2';
      let state = loadLocalState();

      function loadLocalState() {
        try {
          const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.trackers) && parsed.logs && parsed.moods) {
              const def = buildDefaultState();
              return {
                ...def,
                ...parsed,
                restDays: Array.isArray(parsed.restDays) ? parsed.restDays : [],
                sectionPrefs: { ...def.sectionPrefs, ...(parsed.sectionPrefs || {}) },
                dayUpdatedAt: parsed.dayUpdatedAt || {},
                selectedDate: parsed.selectedDate || TODAY_ISO
              };
            }
          }
        } catch (e) {
          console.warn('LocalStorage read fallback:', e);
        }
        return buildDefaultState();
      }

      function saveState(skipCloud = false, syncOpts: {
        dirtyDate?: string;
        changedPhotos?: { dateKey: string; photo: any }[];
        deletedPhotoId?: string;
        syncRoot?: boolean;
        fullSync?: boolean;
        photosChanged?: boolean;
      } = {}) {
        // Never overwrite real user storage or cloud while previewing Demo Mode
        if (isDemoMode) return;

        if (syncOpts.dirtyDate) {
          if (!state.dayUpdatedAt) state.dayUpdatedAt = {};
          state.dayUpdatedAt[syncOpts.dirtyDate] = Date.now();
          pendingDirtyDates.add(syncOpts.dirtyDate);
        }
        if (syncOpts.changedPhotos?.length) {
          pendingChangedPhotos.push(...syncOpts.changedPhotos);
        }
        if (syncOpts.deletedPhotoId) {
          pendingDeletedPhotoIds.add(syncOpts.deletedPhotoId);
        }
        if (syncOpts.fullSync) {
          pendingFullSync = true;
          pendingSyncRoot = true;
        } else if (syncOpts.syncRoot !== false && !syncOpts.dirtyDate && !syncOpts.changedPhotos?.length && !syncOpts.deletedPhotoId) {
          pendingSyncRoot = true;
        } else if (syncOpts.syncRoot === true) {
          pendingSyncRoot = true;
        }

        // Persist lightweight JSON in localStorage (photos live in IndexedDB so localStorage never overflows 5MB!)
        try {
          const lightweightState = { ...state, photos: {} };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(lightweightState));
        } catch (e) {
          console.warn('LocalStorage save warning:', e);
        }

        if (syncOpts.photosChanged || syncOpts.changedPhotos?.length || syncOpts.deletedPhotoId || syncOpts.fullSync) {
          saveAllLocalPhotos(state.photos || {}).catch((err) => {
            console.warn('IndexedDB photo persist notice:', err);
          });
        }

        if (!skipCloud && !isApplyingRemoteState && currentUser && cloudSync.isConfigured()) {
          scheduleCloudPush();
        }
      }

      function scheduleCloudPush() {
        if (cloudPushDebounceTimer) clearTimeout(cloudPushDebounceTimer);
        cloudPushDebounceTimer = setTimeout(() => {
          cloudPushDebounceTimer = null;
          pushStateToCloud();
        }, 250);
      }

      // -----------------------------------------------------------
      // 6. FIREBASE CLOUD SYNC LOGIC (GRANULAR SUBCOLLECTIONS + MERGE)
      // -----------------------------------------------------------
      function buildCloudPayload() {
        return sanitizeLifeOsPayload({
          trackers: state.trackers,
          logs: state.logs,
          moods: state.moods,
          routines: state.routines,
          todos: state.todos,
          reflections: state.reflections || {},
          photos: state.photos || {},
          restDays: state.restDays || [],
          sectionPrefs: state.sectionPrefs || {},
          onboardingDone: Boolean(state.onboardingDone),
          dayUpdatedAt: state.dayUpdatedAt || {}
        });
      }

      function applyRemotePayload(remote) {
        if (!remote || isDemoMode) return false;
        isApplyingRemoteState = true;
        try {
          const merged = mergeCloudPayloads(buildCloudPayload(), remote);
          state.trackers = merged.trackers;
          state.logs = merged.logs;
          state.moods = merged.moods;
          state.routines = merged.routines;
          state.todos = merged.todos;
          state.reflections = merged.reflections;
          state.photos = merged.photos;
          state.restDays = merged.restDays || [];
          state.sectionPrefs = { ...(state.sectionPrefs || {}), ...(merged.sectionPrefs || {}) };
          state.onboardingDone = Boolean(state.onboardingDone || merged.onboardingDone);
          state.dayUpdatedAt = merged.dayUpdatedAt || state.dayUpdatedAt || {};
          saveState(true, { photosChanged: true });
          renderAll();
          return true;
        } finally {
          isApplyingRemoteState = false;
        }
      }

      async function pushStateToCloud(forceFull = false) {
        if (!cloudSync.isConfigured() || !currentUser || isDemoMode) return;
        const options: SyncChangeOptions = forceFull || pendingFullSync
          ? { fullSync: true, syncRoot: true }
          : {
              dirtyDates: Array.from(pendingDirtyDates),
              changedPhotos: [...pendingChangedPhotos],
              deletedPhotoIds: Array.from(pendingDeletedPhotoIds),
              syncRoot: pendingSyncRoot
            };

        pendingDirtyDates.clear();
        pendingChangedPhotos = [];
        pendingDeletedPhotoIds.clear();
        pendingSyncRoot = false;
        pendingFullSync = false;

        try {
          await cloudSync.pushState(currentUser, buildCloudPayload(), options);
        } catch (err) {
          console.warn('Firebase cloud push notice:', err);
        }
      }

      async function pullStateFromCloud(silent = false) {
        if (!cloudSync.isConfigured() || !currentUser || isDemoMode) {
          if (!silent) {
            showToast('บันทึกข้อมูลลงในเครื่องเรียบร้อยแล้ว', 'info');
          }
          return;
        }
        try {
          const remote = await cloudSync.pullState(currentUser);
          if (remote && applyRemotePayload(remote)) {
            if (!silent) {
              showToast('ซิงค์และผสานข้อมูลจาก Firebase Cloud สำเร็จ!', 'success');
            }
          } else {
            await pushStateToCloud(true);
            if (!silent) {
              showToast('อัปโหลดข้อมูลเริ่มต้นขึ้น Firebase Cloud แล้ว', 'success');
            }
          }
        } catch (err) {
          console.warn('Firebase cloud pull notice:', err);
          if (!silent) {
            showToast('ซิงค์ข้อมูลในเครื่องเรียบร้อยแล้ว', 'info');
          }
        }
      }

      function updateAuthUI() {
        const userLabel = document.getElementById('authUserLabel');
        const subLabel = document.getElementById('authSubLabel');
        const actionText = document.getElementById('btnAuthActionText');
        const loggedInPanel = document.getElementById('authLoggedInPanel');
        const guestContainer = document.getElementById('authGuestContainer');
        const emailLabel = document.getElementById('authCurrentUserEmail');
        const statusDot = document.getElementById('cloudStatusDot');

        if (currentUser) {
          const displayLabel = currentUser.displayName || currentUser.email || 'เข้าสู่ระบบแล้ว';
          if (userLabel) userLabel.textContent = displayLabel;
          if (subLabel) subLabel.textContent = 'ซิงค์ Firebase Cloud อัตโนมัติ';
          if (actionText) actionText.textContent = 'บัญชีของฉัน';
          if (loggedInPanel) loggedInPanel.classList.remove('hidden');
          if (guestContainer) guestContainer.classList.add('hidden');
          if (emailLabel) emailLabel.textContent = currentUser.email || displayLabel;
          if (statusDot) {
            statusDot.classList.remove('bg-amber-400');
            statusDot.classList.add('bg-emerald-500');
          }
        } else {
          if (userLabel) userLabel.textContent = 'บัญชีส่วนตัว';
          if (subLabel) subLabel.textContent = cloudSync.isConfigured()
            ? 'ซิงค์ Firebase คอม & มือถือ'
            : 'เก็บข้อมูลในเครื่อง (Local)';
          if (actionText) actionText.textContent = 'เข้าสู่ระบบ';
          if (loggedInPanel) loggedInPanel.classList.add('hidden');
          if (guestContainer) guestContainer.classList.remove('hidden');
          if (statusDot) {
            statusDot.classList.remove('bg-emerald-500');
            statusDot.classList.add('bg-amber-400');
          }
        }
      }

      // -----------------------------------------------------------
      // 7. TOAST WITH UNDO & SAFETY CONFIRMATION MODAL
      // -----------------------------------------------------------
      let lastUndoSnapshot = null;

      function saveUndoSnapshot() {
        try {
          lastUndoSnapshot = JSON.stringify(state);
        } catch (e) {}
      }

      function restoreUndoSnapshot() {
        if (!lastUndoSnapshot) return;
        try {
          state = JSON.parse(lastUndoSnapshot);
          lastUndoSnapshot = null;
          saveState();
          renderAll();
          showToast('กู้คืนข้อมูลกลับมาเรียบร้อยแล้ว!', 'success');
        } catch (e) {}
      }

      function showToast(message, type = 'success', allowUndo = false) {
        const container = document.getElementById('toastContainer');
        if (!container) return;
        const el = document.createElement('div');
        const colorClasses = type === 'error'
          ? 'bg-rose-600 text-white'
          : type === 'info'
          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
          : 'bg-emerald-600 text-white';
        el.className = `pointer-events-auto px-4 py-2.5 rounded-2xl text-xs font-semibold shadow-xl flex items-center gap-3 transition-all duration-200 ${colorClasses}`;

        const span = document.createElement('span');
        span.textContent = message;
        el.appendChild(span);

        if (allowUndo && lastUndoSnapshot) {
          const undoBtn = document.createElement('button');
          undoBtn.type = 'button';
          undoBtn.className = 'px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-bold underline shrink-0';
          undoBtn.textContent = 'เรียกคืน (Undo)';
          undoBtn.addEventListener('click', () => {
            restoreUndoSnapshot();
            el.remove();
          });
          el.appendChild(undoBtn);
        }

        container.appendChild(el);
        setTimeout(() => {
          el.style.opacity = '0';
          setTimeout(() => el.remove(), 250);
        }, allowUndo ? 5500 : 2800);
      }

      let pendingConfirmCallback = null;

      function openSafetyConfirm({ title, message, confirmText = 'ยืนยันการลบ', requireCheckbox = false, onConfirm }) {
        const modal = document.getElementById('modalConfirmAction');
        const titleEl = document.getElementById('confirmModalTitle');
        const msgEl = document.getElementById('confirmModalMessage');
        const execBtn = document.getElementById('btnExecuteConfirmModal');
        const chkWrapper = document.getElementById('confirmSafetyCheckWrapper');
        const chkInput = document.getElementById('chkConfirmWipeUnderstand');

        titleEl.textContent = title || 'ยืนยันการทำรายการ';
        msgEl.textContent = message || 'คุณแน่ใจหรือไม่ว่าต้องการดำเนินการนี้?';
        execBtn.textContent = confirmText;
        pendingConfirmCallback = onConfirm;

        if (requireCheckbox) {
          chkWrapper.classList.remove('hidden');
          chkWrapper.classList.add('flex');
          chkInput.checked = false;
          execBtn.disabled = true;
        } else {
          chkWrapper.classList.add('hidden');
          chkWrapper.classList.remove('flex');
          execBtn.disabled = false;
        }

        modal.classList.remove('hidden');
        modal.classList.add('flex');
      }

      function closeSafetyConfirm() {
        const modal = document.getElementById('modalConfirmAction');
        if (modal) {
          modal.classList.add('hidden');
          modal.classList.remove('flex');
        }
        pendingConfirmCallback = null;
      }

      // -----------------------------------------------------------
      // 8. ROUTINE & TODO HELPER FUNCTIONS
      // -----------------------------------------------------------
      function doesRoutineApplyOnDate(routine, dateStr) {
        const dt = parseDateISO(dateStr);
        const dayOfWeek = dt.getDay(); // 0 Sun .. 6 Sat
        if (routine.recurrence === 'daily') return true;
        if (routine.recurrence === 'weekdays') return dayOfWeek >= 1 && dayOfWeek <= 5;
        if (routine.recurrence === 'weekends') return dayOfWeek === 0 || dayOfWeek === 6;
        if (routine.recurrence === 'yearly') {
          const targetMonthDay = routine.monthDay || (routine.anchorDate ? routine.anchorDate.slice(5, 10) : '');
          return targetMonthDay === dateStr.slice(5, 10);
        }
        return true;
      }

      function getCombinedTasksForDate(dateStr) {
        const list = [];
        // 1. Recurring routines applicable to this day
        state.routines.forEach(rt => {
          if (doesRoutineApplyOnDate(rt, dateStr)) {
            list.push({
              id: rt.id,
              isRoutine: true,
              title: rt.title,
              priority: Number(rt.priority) || 3,
              category: rt.category || 'personal',
              time: rt.time || '09:00',
              duration: rt.duration || 30,
              recurrence: rt.recurrence,
              completed: Boolean(rt.completedDates && rt.completedDates[dateStr])
            });
          }
        });
        // 2. Date-specific todos
        state.todos.forEach(td => {
          if (td.date === dateStr) {
            list.push({
              id: td.id,
              isRoutine: false,
              title: td.title,
              priority: Number(td.priority) || 3,
              category: td.category || 'personal',
              time: td.time || '10:00',
              duration: td.duration || 30,
              recurrence: 'once',
              completed: Boolean(td.completed)
            });
          }
        });

        // Sort by Priority (P1 -> P4) then by Time
        list.sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          if (a.priority !== b.priority) return a.priority - b.priority;
          return (a.time || '').localeCompare(b.time || '');
        });
        return list;
      }

      function toggleTaskCompletion(taskId, isRoutine, dateStr) {
        if (isRoutine) {
          const rt = state.routines.find(r => r.id === taskId);
          if (rt) {
            if (!rt.completedDates) rt.completedDates = {};
            rt.completedDates[dateStr] = !rt.completedDates[dateStr];
          }
        } else {
          const td = state.todos.find(t => t.id === taskId);
          if (td) td.completed = !td.completed;
        }
        saveState();
        renderAll();
      }

      function deleteTaskItem(taskId, isRoutine) {
        const itemObj = isRoutine
          ? state.routines.find(r => r.id === taskId)
          : state.todos.find(t => t.id === taskId);
        const itemTitle = itemObj ? itemObj.title : 'รายการนี้';

        openSafetyConfirm({
          title: isRoutine ? `ลบกิจวัตร / วันสำคัญ "${itemTitle}"?` : `ลบงาน "${itemTitle}"?`,
          message: isRoutine
            ? 'รายการที่ทำซ้ำนี้จะถูกลบออกจากตารางทุกวัน (คุณสามารถกดเรียกคืนได้ทันทีหากลบผิด)'
            : 'รายการนี้จะถูกลบออกจากรายการของวันดังกล่าว',
          confirmText: 'ลบรายการ',
          requireCheckbox: false,
          onConfirm: () => {
            saveUndoSnapshot();
            if (isRoutine) {
              state.routines = state.routines.filter(r => r.id !== taskId);
            } else {
              state.todos = state.todos.filter(t => t.id !== taskId);
            }
            saveState();
            renderAll();
            showToast(`ลบ "${itemTitle}" แล้ว`, 'info', true);
          }
        });
      }

      const PRIORITY_META = {
        1: { label: 'P1', name: 'สำคัญสุด', badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30', ring: 'border-rose-500' },
        2: { label: 'P2', name: 'สำคัญมาก', badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30', ring: 'border-amber-500' },
        3: { label: 'P3', name: 'ปกติ', badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30', ring: 'border-sky-500' },
        4: { label: 'P4', name: 'ทั่วไป', badge: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 border-zinc-400/30', ring: 'border-zinc-400' }
      };

      const CATEGORY_META = {
        work:        { label: '💼 งานหลัก', color: 'indigo' },
        exercise:    { label: '🏋️ ออกกำลังกาย', color: 'emerald' },
        rest:        { label: '☕ ช่วงพัก', color: 'amber' },
        study:       { label: '📚 อ่านหนังสือ', color: 'violet' },
        personal:    { label: '🌱 ส่วนตัว', color: 'cyan' },
        anniversary: { label: '🎂 วันสำคัญประจำปี', color: 'rose' }
      };

      // -----------------------------------------------------------
      // 9. RENDERING: NAVIGATION & TOP HEADER
      // -----------------------------------------------------------
      const VIEW_TITLES = {
        today: 'ภาพรวมชีวิตประจำวัน',
        habits: 'แทร็กเกอร์ & ตาราง Heatmap',
        mood: 'บันทึกอารมณ์ & ตารางความรู้สึก',
        todos: 'รายการสิ่งที่ต้องทำ & วันสำคัญ',
        calendar: 'ปฏิทิน & ตารางเวลา',
        analytics: 'สถิติ & กราฟสมดุลชีวิต'
      };

      function switchView(viewName) {
        state.activeView = viewName;
        document.querySelectorAll('.view-section').forEach(sec => sec.classList.add('hidden'));
        const target = document.getElementById(`view-${viewName}`);
        if (target) target.classList.remove('hidden');

        // Highlight active nav buttons
        document.querySelectorAll('.nav-btn').forEach(btn => {
          const isMatch = btn.getAttribute('data-nav') === viewName;
          btn.className = isMatch
            ? 'nav-btn w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shadow-sm transition-all'
            : 'nav-btn w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-all';
        });

        document.querySelectorAll('.nav-btn-mobile').forEach(btn => {
          const isMatch = btn.getAttribute('data-nav') === viewName;
          btn.className = isMatch
            ? 'nav-btn-mobile flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50/80 dark:bg-indigo-950/50'
            : 'nav-btn-mobile flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-medium text-zinc-500 dark:text-zinc-400';
        });

        document.getElementById('mainViewTitle').textContent = VIEW_TITLES[viewName] || 'VELA';

        // Scoped tab rendering so hidden tabs don't slow down Today Hub clicks
        if (viewName === 'habits') {
          renderFullHabitHeatmaps();
        } else if (viewName === 'mood') {
          renderMoodAtlasView();
        } else if (viewName === 'todos') {
          renderTodosView();
        } else if (viewName === 'calendar') {
          renderCalendarView();
        } else if (viewName === 'analytics') {
          setTimeout(renderAnalyticsCharts, 40);
        }
      }

      function selectDateAndInspect(dateStr, switchToHub = false) {
        state.selectedDate = dateStr;
        state.calendarFocusDate = dateStr;
        saveState(true);
        if (switchToHub) {
          switchView('today');
        }
        renderAll();
      }

      // -----------------------------------------------------------
      // 10. RENDERING: DAILY HUB (EMOTION FIRST + HABITS + TODOS)
      // -----------------------------------------------------------
      function renderHeaderAndSidebarBadges() {
        const dStr = state.selectedDate;
        document.getElementById('inputGlobalDate').value = dStr;
        document.getElementById('inputMobileDate').value = dStr;
        document.getElementById('textSelectedDateFull').textContent = `${formatThaiDateReadable(dStr)} (${dStr})`;
        document.getElementById('mobileDateSubtitle').textContent = formatShortDayMonth(dStr);

        const badgeStatus = document.getElementById('badgeSelectedDayStatus');
        if (dStr === TODAY_ISO) {
          badgeStatus.textContent = 'วันนี้';
          badgeStatus.className = 'text-xs font-mono uppercase px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold';
        } else {
          badgeStatus.textContent = 'ดูข้อมูลย้อนหลัง / ล่วงหน้า';
          badgeStatus.className = 'text-xs font-mono uppercase px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold';
        }

        const tasks = getCombinedTasksForDate(dStr);
        const pendingCount = tasks.filter(t => !t.completed).length;

        // Compute Holistic Daily Life Score (0-100)
        let trackerRatioSum = 0;
        const dLog = state.logs[dStr] || {};
        state.trackers.forEach(tr => {
          const v = Number(dLog[tr.id] || 0);
          trackerRatioSum += Math.min(1, v / (tr.target || 1));
        });
        const trackerScore = state.trackers.length ? (trackerRatioSum / state.trackers.length) * 60 : 0;
        const doneTasksCount = tasks.filter(t => t.completed).length;
        const taskScore = tasks.length ? (doneTasksCount / tasks.length) * 25 : (trackerScore > 0 ? 15 : 0);
        const hasMood = (state.moods[dStr] && state.moods[dStr].length > 0) ? 15 : 0;
        const lifeScore = Math.min(100, Math.round(trackerScore + taskScore + hasMood));
        const scoreBadge = document.getElementById('badgeDailyLifeScore');
        if (scoreBadge) {
          scoreBadge.textContent = `คะแนนวันนี้: ${lifeScore}/100`;
        }
        document.getElementById('badgeTodayPending').textContent = pendingCount;
        document.getElementById('badgeTrackersCount').textContent = state.trackers.length;
        document.getElementById('badgeRoutinesCount').textContent = state.routines.length;

        // Sidebar mood preview
        const dayMoods = state.moods[dStr] || [];
        const previewEl = document.getElementById('sidebarMoodPreview');
        const dotEl = document.getElementById('badgeMoodDot');
        if (dayMoods.length > 0) {
          const latest = dayMoods[dayMoods.length - 1];
          const emo = EMOTION_BY_ID[latest.emotionId] || EMOTION_BY_ID.inspired;
          previewEl.innerHTML = `<span class="text-lg">${emo.emoji}</span><span class="truncate">${emo.th} (${emo.en})</span>`;
          dotEl.style.backgroundColor = emo.hex;
        } else {
          previewEl.innerHTML = `<span class="text-zinc-400">ยังไม่ได้บันทึกอารมณ์</span>`;
          dotEl.style.backgroundColor = '#9CA3AF';
        }
      }

      function renderDailyEmotionHero() {
        const dStr = state.selectedDate;
        // Render upcoming yearly events within next 45 days
        const yearlyBanner = document.getElementById('upcomingYearlyEventsBanner');
        if (yearlyBanner) {
          const yearlyList = (state.routines || []).filter(r => r.recurrence === 'yearly' && (r.monthDay || r.anchorDate));
          if (yearlyList.length > 0) {
            const upcomingBadges = [];
            for (let offset = 0; offset <= 45; offset++) {
              const checkDate = addDaysISO(dStr, offset);
              const md = checkDate.slice(5, 10);
              yearlyList.forEach(yr => {
                const yrMd = yr.monthDay || (yr.anchorDate ? yr.anchorDate.slice(5, 10) : '');
                if (yrMd === md) {
                  const labelWhen = offset === 0 ? 'วันนี้!' : `อีก ${offset} วัน (${formatShortDayMonth(checkDate)})`;
                  upcomingBadges.push(`<button type="button" data-jumpdate="${checkDate}" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 transition"><span>🎂 ${yr.title}</span><span class="font-mono text-[11px] opacity-80">· ${labelWhen}</span></button>`);
                }
              });
            }
            if (upcomingBadges.length > 0) {
              yearlyBanner.classList.remove('hidden');
              yearlyBanner.classList.add('flex');
              yearlyBanner.innerHTML = `<span class="text-[11px] font-mono uppercase text-zinc-400">วันสำคัญประจำปีที่ใกล้ถึง:</span>` + upcomingBadges.join('');
            } else {
              yearlyBanner.classList.add('hidden');
              yearlyBanner.classList.remove('flex');
            }
          } else {
            yearlyBanner.classList.add('hidden');
            yearlyBanner.classList.remove('flex');
          }
        }
        const dayMoods = state.moods[dStr] || [];
        const orb = document.getElementById('heroMoodOrb');
        const quadBadge = document.getElementById('heroMoodQuadrantBadge');
        const mainTitle = document.getElementById('heroMoodMainTitle');
        const noteEl = document.getElementById('heroMoodNote');
        const timelineEl = document.getElementById('heroMoodTimeline');

        if (dayMoods.length === 0) {
          orb.textContent = '💭';
          orb.className = 'w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center text-3xl sm:text-4xl bg-zinc-200 dark:bg-zinc-800 text-zinc-600 shrink-0';
          quadBadge.textContent = 'ยังไม่มีบันทึกอารมณ์ของวันนี้';
          quadBadge.className = 'text-xs font-medium px-2.5 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400';
          mainTitle.textContent = 'วันนี้คุณรู้สึกอย่างไร? กดเช็คอินอารมณ์แรกของวัน';
          noteEl.textContent = 'เลือกอารมณ์ของคุณในวันนี้เพื่อบันทึกความรู้สึกและดูแนวโน้มในระยะยาว';
          timelineEl.innerHTML = '';
          return;
        }

        const primary = dayMoods[dayMoods.length - 1];
        const emo = EMOTION_BY_ID[primary.emotionId] || EMOTION_BY_ID.inspired;

        const orbGradientMap = {
          amber: 'from-amber-400 to-orange-500 text-white',
          emerald: 'from-emerald-400 to-teal-600 text-white',
          rose: 'from-rose-500 to-red-600 text-white',
          indigo: 'from-indigo-500 to-slate-700 text-white'
        };
        orb.textContent = emo.emoji;
        orb.className = `w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center text-3xl sm:text-4xl shadow-md shrink-0 bg-gradient-to-br ${orbGradientMap[emo.color] || orbGradientMap.amber}`;

        quadBadge.textContent = emo.quadrantTitle;
        quadBadge.className = 'text-xs font-semibold px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200';
        mainTitle.textContent = `${emo.th} · ${emo.en}`;
        const ctxText = primary.contexts && primary.contexts.length ? ` · กิจกรรม: ${primary.contexts.join(', ')}` : '';
        noteEl.textContent = `${primary.note || 'บันทึกความรู้สึกประจำวัน'} (เวลา ${primary.time || '09:30'}${ctxText})`;

        // Render all mood logs of that day with individual delete buttons
        timelineEl.innerHTML = dayMoods.map((m, idx) => {
          const info = EMOTION_BY_ID[m.emotionId] || EMOTION_BY_ID.calm;
          return `<span class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700">
            <span>${info.emoji}</span>
            <span class="font-medium">${info.th}</span>
            <span class="text-[10px] font-mono text-zinc-400">${m.time || ''}</span>
            <button type="button" data-del-mood-idx="${idx}" data-del-mood-date="${dStr}" class="ml-0.5 w-4 h-4 rounded-full hover:bg-rose-500/20 text-zinc-400 hover:text-rose-500 flex items-center justify-center text-[10px] transition" title="ลบบันทึกอารมณ์นี้">✕</button>
          </span>`;
        }).join('');
      }

      function renderDailyTrackersHub() {
        const dStr = state.selectedDate;
        if (!state.logs[dStr]) state.logs[dStr] = {};
        const dayLog = state.logs[dStr];
        const restDays = Array.isArray(state.restDays) ? state.restDays : [];

        let totalRatio = 0;
        const container = document.getElementById('dailyTrackersList');
        container.innerHTML = state.trackers.map(tr => {
          const val = Number(dayLog[tr.id] || 0);
          const ratio = tr.target > 0 ? Math.min(1, val / tr.target) : 0;
          totalRatio += ratio;
          const pct = Math.round((val / tr.target) * 100);
          const level = getIntensityLevel(val, tr.target);
          const cellHex = getHeatmapCellHex(tr.color, Math.max(1, level));
          const weeklyGoal = clampWeeklyGoal(tr.weeklyGoal ?? 7);
          const streak = computeFlexibleStreak(tr, state.logs, restDays, dStr);
          const streakText = formatStreakBadgeText(streak);
          const streakActive = streak.currentStreak > 0;

          // Mini 14-day spark heatmap strip
          let miniStrip = '';
          for (let i = 13; i >= 0; i--) {
            const histDate = addDaysISO(dStr, -i);
            const histVal = state.logs[histDate] ? Number(state.logs[histDate][tr.id] || 0) : 0;
            const histLvl = getIntensityLevel(histVal, tr.target);
            const hex = getHeatmapCellHex(tr.color, histLvl);
            const isSelected = histDate === dStr ? 'ring-1 ring-zinc-900 dark:ring-white' : '';
            miniStrip += `<button type="button" data-jumpdate="${histDate}" title="${histDate}: ${histVal} ${tr.unit}" style="background-color:${hex}" class="w-3.5 h-3.5 rounded-[4px] heatmap-cell ${isSelected}"></button>`;
          }

          return `
            <div class="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex flex-col justify-between gap-3 shadow-sm">
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                  <span class="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0" style="background-color:${cellHex}22">${tr.icon}</span>
                  <div class="min-w-0">
                    <h4 class="font-bold text-sm leading-snug truncate">${tr.name}</h4>
                    <p class="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">เป้า: ${tr.target} ${tr.unit}${weeklyGoal < 7 ? ` · ${weeklyGoal} วัน/สัปดาห์` : '/วัน'}</p>
                  </div>
                </div>
                <span class="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 shrink-0">${pct}%</span>
              </div>

              <!-- Flexible Streak Badge -->
              <div class="flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-lg ${streakActive ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'}">
                  ${streakText}
                </span>
                ${streak.isProtectedByRestToday && !streakText.includes('วันพัก') ? '<span class="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-300">🛌 วันพัก</span>' : ''}
              </div>

              <!-- Ergonomic Value Controls + 1-Tap Target Hit -->
              <div class="flex items-center justify-between gap-1.5 bg-zinc-50 dark:bg-zinc-800/60 p-2 rounded-2xl border border-zinc-200/60 dark:border-zinc-700/60">
                <button type="button" data-trk-dec="${tr.id}" aria-label="ลดค่า ${tr.name}" class="w-9 h-9 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 font-mono font-bold text-base hover:bg-zinc-100 dark:hover:bg-zinc-700 shadow-sm shrink-0" title="ลดค่า">−</button>
                <div class="flex items-baseline justify-center min-w-0">
                  <input type="number" data-trk-input="${tr.id}" aria-label="ค่า ${tr.name}" value="${val}" min="0" step="${tr.step || 1}" class="w-16 text-center font-mono font-bold text-base bg-transparent focus:outline-none" />
                  <span class="text-xs text-zinc-500 truncate">${tr.unit}</span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" data-trk-inc="${tr.id}" aria-label="เพิ่มค่า ${tr.name}" class="w-9 h-9 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 font-mono font-bold text-base hover:opacity-90 shadow-sm" title="เพิ่มค่า (+${tr.step || 1})">＋</button>
                  <button type="button" data-trk-hit="${tr.id}" aria-label="ทำครบเป้า ${tr.name}" class="h-9 px-2.5 rounded-xl text-[11px] font-bold transition ${val >= tr.target ? 'bg-emerald-500 text-white shadow-sm' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'}" title="เติมเต็มเป้าหมายทันที (${tr.target} ${tr.unit})">
                    ${val >= tr.target ? '✓ ครบ' : 'ครบเป้า'}
                  </button>
                </div>
              </div>

              <!-- Progress Bar + 14-Day Proportional Strip -->
              <div class="space-y-2">
                <div class="w-full h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <div class="h-full rounded-full transition-all duration-300" style="width:${Math.min(100, pct)}%; background-color:${getHeatmapCellHex(tr.color, 4)}"></div>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] font-mono text-zinc-400 whitespace-nowrap shrink-0">14 วันล่าสุด</span>
                  <div class="flex items-center gap-[3px] p-0.5 min-w-0">${miniStrip}</div>
                </div>
              </div>
            </div>
          `;
        }).join('');

        const avgPct = state.trackers.length > 0 ? Math.round((totalRatio / state.trackers.length) * 100) : 0;
        document.getElementById('dailyCompletionPct').textContent = `สำเร็จเฉลี่ย ${avgPct}% ของเป้าวันนี้`;

        // Render Weekly Review highlight + Rest Day button + 28-day matrix
        renderRestDayToggleUI();
        renderHubWeeklyReviewCard();
        renderHubMatrixHeatmap();
      }

      function renderRestDayToggleUI() {
        const dStr = state.selectedDate;
        const isRest = Array.isArray(state.restDays) && state.restDays.includes(dStr);
        const btn = document.getElementById('btnToggleRestDay');
        const label = document.getElementById('btnToggleRestDayText');
        if (!btn || !label) return;
        if (isRest) {
          label.textContent = 'วันพัก (เปิดอยู่)';
          btn.className = 'px-3 py-2 rounded-xl text-xs font-bold bg-sky-500 text-white border border-sky-500 shadow-sm transition flex items-center gap-1.5 whitespace-nowrap';
        } else {
          label.textContent = 'ตั้งเป็นวันพัก';
          btn.className = 'px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 hover:bg-sky-50 dark:hover:bg-sky-950/40 shadow-sm transition flex items-center gap-1.5 whitespace-nowrap';
        }
      }

      function renderHubWeeklyReviewCard() {
        const card = document.getElementById('hubWeeklyReviewCard');
        if (!card) return;
        const review = buildWeeklyReview({
          trackers: state.trackers,
          logs: state.logs,
          moods: state.moods,
          reflections: state.reflections || {},
          restDays: state.restDays || [],
          referenceDate: state.selectedDate || TODAY_ISO,
          positiveEmoIds: POSITIVE_EMO_IDS
        });
        const deltaBadge = review.scoreDelta > 0
          ? `<span class="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">+${review.scoreDelta}% จากสัปดาห์ก่อน</span>`
          : review.scoreDelta < 0
            ? `<span class="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">${review.scoreDelta}% จากสัปดาห์ก่อน</span>`
            : `<span class="text-xs font-mono font-semibold px-2 py-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">คงที่จากสัปดาห์ก่อน</span>`;

        card.innerHTML = `
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="space-y-1 min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold">WEEKLY REVIEW · 7 วันล่าสุด</span>
                ${deltaBadge}
              </div>
              <h4 class="text-sm sm:text-base font-bold">คะแนนสมดุลเฉลี่ย ${review.avgScore}% · บันทึกแล้ว ${review.activeDays}/7 วัน</h4>
              <p class="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">💡 ${review.moodCorrelationInsight}</p>
            </div>
            <button type="button" data-open-weekly-review="1" class="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm transition shrink-0 self-start sm:self-center">
              ดูสรุปเต็ม & แชร์ →
            </button>
          </div>
        `;
      }

      function renderWelcomeAndDemoBanners() {
        const demoBanner = document.getElementById('demoModeBanner');
        const welcomeBanner = document.getElementById('welcomeOnboardingBanner');
        if (demoBanner) {
          demoBanner.classList.toggle('hidden', !isDemoMode);
        }
        if (welcomeBanner) {
          const hasAnyLoggedDay = Object.values(state.logs || {}).some((dayObj) =>
            dayObj && Object.values(dayObj).some((v) => Number(v) > 0)
          );
          let dismissed = false;
          try {
            dismissed = sessionStorage.getItem('vela_welcome_dismissed') === '1';
          } catch (e) {}
          const showWelcome = !isDemoMode && !state.onboardingDone && !hasAnyLoggedDay && !dismissed;
          welcomeBanner.classList.toggle('hidden', !showWelcome);
        }
      }

      function applySectionCollapsePrefs() {
        const prefs = state.sectionPrefs || {};
        ['hubMatrixCollapsed', 'hubPhotosCollapsed', 'hubReflectionCollapsed'].forEach((key) => {
          const body = document.getElementById(`sectionBody_${key}`);
          if (!body) return;
          body.classList.toggle('hidden', Boolean(prefs[key]));
        });
      }

      function renderHubMatrixHeatmap() {
        const container = document.getElementById('hubMatrixHeatmap');
        const dStr = state.selectedDate;
        const days = [];
        for (let i = 27; i >= 0; i--) {
          days.push(addDaysISO(TODAY_ISO, -i));
        }

        let headerCells = days.map(d => {
          const dayNum = d.slice(8, 10);
          const isSel = d === dStr ? 'text-indigo-600 dark:text-indigo-400 font-bold underline' : 'text-zinc-400';
          return `<button type="button" data-jumpdate="${d}" class="w-5 text-[10px] font-mono text-center ${isSel}" title="คลิกเพื่อดูวันที่ ${d}">${dayNum}</button>`;
        }).join('');

        // Emotion Row first!
        let moodCells = days.map(d => {
          const mList = state.moods[d] || [];
          const latest = mList[mList.length - 1];
          const emo = latest ? EMOTION_BY_ID[latest.emotionId] : null;
          const hex = emo ? emo.hex : (document.documentElement.classList.contains('dark') ? '#27272A' : '#F4F4F5');
          const isSel = d === dStr ? 'ring-2 ring-zinc-900 dark:ring-white' : '';
          return `<button type="button" data-jumpdate="${d}" style="background-color:${hex}" class="w-5 h-5 rounded-[5px] heatmap-cell flex items-center justify-center text-[10px] ${isSel}" title="${d}: ${emo ? emo.th : 'ไม่ได้บันทึกอารมณ์'}">${emo ? emo.emoji : ''}</button>`;
        }).join('');

        let trackerRows = state.trackers.map(tr => {
          const cells = days.map(d => {
            const val = state.logs[d] ? Number(state.logs[d][tr.id] || 0) : 0;
            const lvl = getIntensityLevel(val, tr.target);
            const hex = getHeatmapCellHex(tr.color, lvl);
            const isSel = d === dStr ? 'ring-2 ring-zinc-900 dark:ring-white' : '';
            return `<button type="button" data-jumpdate="${d}" style="background-color:${hex}" class="w-5 h-5 rounded-[5px] heatmap-cell ${isSel}" title="${d} · ${tr.name}: ${val}/${tr.target} ${tr.unit}"></button>`;
          }).join('');
          return `
            <div class="flex items-center gap-2 py-1">
              <div class="w-36 shrink-0 text-xs font-medium truncate">${tr.icon} ${tr.name}</div>
              <div class="flex items-center gap-1">${cells}</div>
            </div>
          `;
        }).join('');

        container.innerHTML = `
          <div class="min-w-[740px] space-y-1">
            <div class="flex items-center gap-2 pb-1">
              <div class="w-36 shrink-0 text-[10px] font-mono uppercase text-zinc-400">หัวข้อ / วันที่</div>
              <div class="flex items-center gap-1">${headerCells}</div>
            </div>
            <div class="flex items-center gap-2 py-1 border-b border-zinc-100 dark:border-zinc-800">
              <div class="w-36 shrink-0 text-xs font-semibold text-amber-600 dark:text-amber-400">🎭 อารมณ์หลัก</div>
              <div class="flex items-center gap-1">${moodCells}</div>
            </div>
            ${trackerRows}
          </div>
        `;
      }

      function renderHubTodos() {
        const dStr = state.selectedDate;
        const allTasks = getCombinedTasksForDate(dStr);
        const filtered = state.dayTodoFilter === 'pending'
          ? allTasks.filter(t => !t.completed)
          : allTasks;

        const doneCount = allTasks.filter(t => t.completed).length;
        document.getElementById('todoDaySummaryText').textContent = `สำเร็จแล้ว ${doneCount}/${allTasks.length} รายการ · เรียงตาม Priority 1-4`;

        const container = document.getElementById('hubTodoListContainer');
        if (filtered.length === 0) {
          container.innerHTML = `
            <div class="py-10 text-center text-xs text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl">
              ไม่มีรายการค้างในมุมมองนี้ กดเพิ่มงานหรือกิจวัตรด้านบนได้เลย
            </div>
          `;
          return;
        }

        container.innerHTML = filtered.map(item => {
          const pMeta = PRIORITY_META[item.priority] || PRIORITY_META[3];
          const cMeta = CATEGORY_META[item.category] || CATEGORY_META.personal;
          const recBadge = item.isRoutine
            ? (item.recurrence === 'yearly'
                ? `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-semibold">🎂 ทุกปี</span>`
                : `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">🔁 กิจวัตรซ้ำ</span>`)
            : '';

          return `
            <div class="group p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-800/30 flex items-start justify-between gap-2.5 transition">
              <div class="flex items-start gap-3 min-w-0">
                <button type="button" data-toggle-task="${item.id}" data-is-routine="${item.isRoutine}" data-task-date="${dStr}"
                  class="mt-0.5 w-6 h-6 rounded-lg border-2 ${pMeta.ring} flex items-center justify-center shrink-0 transition ${item.completed ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm' : 'hover:bg-zinc-200/50 dark:hover:bg-zinc-700/50'}">
                  ${item.completed ? '✓' : ''}
                </button>
                <div class="min-w-0">
                  <p class="text-sm font-semibold leading-snug ${item.completed ? 'line-through text-zinc-400' : ''}">${item.title}</p>
                  <div class="flex flex-wrap items-center gap-1.5 mt-1">
                    <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${pMeta.badge}">${pMeta.label}</span>
                    <span class="text-[10px] font-mono text-zinc-500">⏰ ${item.time} · ${item.duration}น.</span>
                    <span class="text-[10px] px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-700/70 text-zinc-700 dark:text-zinc-300">${cMeta.label}</span>
                    ${recBadge}
                  </div>
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" data-edit-task="${item.id}" data-is-routine="${item.isRoutine}" class="w-7 h-7 rounded-lg flex items-center justify-center text-xs text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition" title="แก้ไขรายการ">✎</button>
                <button type="button" data-del-task="${item.id}" data-is-routine="${item.isRoutine}" class="w-7 h-7 rounded-lg flex items-center justify-center text-xs text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition" title="ลบรายการนี้">✕</button>
              </div>
            </div>
          `;
        }).join('');
      }

      // -----------------------------------------------------------
      // 11. RENDERING: VIEW 2 - FULL FORTE HABIT HEATMAPS
      // -----------------------------------------------------------
      function renderFullHabitHeatmaps() {
        const rangeDays = Number(document.getElementById('selectHeatmapRange').value || 180);
        const container = document.getElementById('fullHabitHeatmapsContainer');

        const daysList = [];
        for (let i = rangeDays - 1; i >= 0; i--) {
          daysList.push(addDaysISO(TODAY_ISO, -i));
        }

        container.innerHTML = state.trackers.map(tr => {
          // Compute stats over range
          let hitDays = 0;
          let sumVal = 0;
          let currentStreak = 0;
          let streakActive = true;

          for (let i = 0; i < daysList.length; i++) {
            const d = addDaysISO(TODAY_ISO, -i);
            const v = state.logs[d] ? Number(state.logs[d][tr.id] || 0) : 0;
            sumVal += v;
            if (v >= tr.target * 0.8) {
              hitDays++;
              if (streakActive) currentStreak++;
            } else if (i > 0) {
              streakActive = false;
            }
          }

          const avgVal = (sumVal / rangeDays).toFixed(1);
          const curDayVal = state.logs[state.selectedDate] ? Number(state.logs[state.selectedDate][tr.id] || 0) : 0;

          // Build 7-row weekly columns grid (GitHub / Forte style)
          const cellsHtml = daysList.map(d => {
            const v = state.logs[d] ? Number(state.logs[d][tr.id] || 0) : 0;
            const lvl = getIntensityLevel(v, tr.target);
            const hex = getHeatmapCellHex(tr.color, lvl);
            const isSel = d === state.selectedDate ? 'ring-2 ring-zinc-900 dark:ring-white' : '';
            return `<button type="button" data-jumpdate="${d}" style="background-color:${hex}" class="w-4 h-4 rounded-[4px] heatmap-cell ${isSel}" title="${d}: ${v}/${tr.target} ${tr.unit} (คลิกเพื่อเลือกวันนี้)"></button>`;
          }).join('');

          // 5-level legend
          let legendHtml = [0, 1, 2, 3, 4, 5].map(l => {
            return `<span class="w-3.5 h-3.5 rounded-[3px] inline-block" style="background-color:${getHeatmapCellHex(tr.color, l)}"></span>`;
          }).join('');

          return `
            <div class="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 space-y-4 shadow-sm">
              <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                  <span class="w-11 h-11 rounded-2xl flex items-center justify-center text-2xl" style="background-color:${getHeatmapCellHex(tr.color, 2)}">${tr.icon}</span>
                  <div>
                    <div class="flex items-center gap-2">
                      <h4 class="text-base font-bold">${tr.name}</h4>
                      <span class="text-xs font-mono px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800">เป้าหมาย: ${tr.target} ${tr.unit}/วัน</span>
                    </div>
                    <p class="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      เฉลี่ย ${avgVal} ${tr.unit}/วัน · ทำถึงเป้า ${hitDays} วัน · Streak ต่อเนื่อง ${currentStreak} วัน
                    </p>
                  </div>
                </div>

                <!-- Quick log for selected date + Edit/Delete Tracker -->
                <div class="flex flex-wrap items-center gap-2">
                  <div class="flex items-center gap-1.5 bg-zinc-100 dark:bg-zinc-800 p-1.5 rounded-xl">
                    <span class="text-[11px] font-mono text-zinc-500 pl-1.5">${state.selectedDate}:</span>
                    <button type="button" data-trk-dec="${tr.id}" class="w-7 h-7 rounded-lg bg-white dark:bg-zinc-700 font-mono text-xs font-bold shadow-sm">−</button>
                    <span class="font-mono text-xs font-bold px-1.5">${curDayVal} ${tr.unit}</span>
                    <button type="button" data-trk-inc="${tr.id}" class="w-7 h-7 rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 font-mono text-xs font-bold shadow-sm">＋</button>
                    <button type="button" data-trk-hit="${tr.id}" class="px-2.5 py-1 rounded-lg text-[11px] font-bold ${curDayVal >= tr.target ? 'bg-emerald-500 text-white' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'}">ครบเป้า</button>
                  </div>
                  <button type="button" data-edit-tracker="${tr.id}" class="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800">ตั้งค่าเป้า/สี</button>
                  <button type="button" data-del-tracker="${tr.id}" class="px-2.5 py-1.5 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40">ลบ</button>
                </div>
              </div>

              <!-- Proportional Heatmap Grid -->
              <div class="overflow-x-auto pb-1">
                <div class="grid grid-rows-7 grid-flow-col gap-1.5 w-max">
                  ${cellsHtml}
                </div>
              </div>

              <div class="flex items-center justify-between text-[11px] text-zinc-400 font-mono pt-1 border-t border-zinc-100 dark:border-zinc-800">
                <span>คลิกที่ช่องวันใดก็ได้เพื่อสลับไปแก้ไขข้อมูลของวันนั้น</span>
                <div class="flex items-center gap-1.5">
                  <span>น้อย (0%)</span>
                  ${legendHtml}
                  <span>ถึงเป้า (100%+)</span>
                </div>
              </div>
            </div>
          `;
        }).join('');
      }

      // -----------------------------------------------------------
      // 12. RENDERING: VIEW 3 - HOW WE FEEL EMOTION ATLAS & HEATMAP
      // -----------------------------------------------------------
      function renderMoodAtlasView() {
        const qFilter = state.moodQuadrantFilter || 'all';
        const query = (document.getElementById('inputSearchEmotion').value || '').trim().toLowerCase();
        const grid = document.getElementById('emotionQuadrantsGrid');

        const quadrantsToRender = Object.values(EMOTION_QUADRANTS).filter(q => qFilter === 'all' || q.id === qFilter);

        grid.innerHTML = quadrantsToRender.map(q => {
          const matchingEmotions = q.emotions.filter(e => {
            if (!query) return true;
            return e.th.toLowerCase().includes(query) || e.en.toLowerCase().includes(query);
          });

          const pills = matchingEmotions.map(e => {
            const isSelected = state.selectedEmotionDraft === e.id;
            const ringClass = isSelected ? 'ring-2 ring-zinc-900 dark:ring-white font-bold scale-[1.03]' : '';
            return `
              <button type="button" data-pick-emotion="${e.id}"
                class="emotion-pill px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 ${q.pillClass} ${ringClass}">
                <span class="flex items-center gap-1.5 min-w-0">
                  <span class="text-base">${e.emoji}</span>
                  <span class="text-xs font-semibold truncate">${e.th}</span>
                </span>
                <span class="text-[10px] font-mono opacity-75 shrink-0">${e.en}</span>
              </button>
            `;
          }).join('');

          return `
            <div class="p-4 rounded-2xl border ${q.bgClass} space-y-3 ${qFilter !== 'all' ? 'md:col-span-2' : ''}">
              <div class="flex items-center justify-between">
                <div>
                  <h4 class="text-sm font-bold">${q.title}</h4>
                  <p class="text-xs opacity-75">${q.subtitle}</p>
                </div>
                <span class="text-xs font-mono px-2 py-0.5 rounded-full bg-white/60 dark:bg-zinc-900/60">${matchingEmotions.length} อารมณ์</span>
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                ${pills || '<p class="text-xs text-zinc-400 col-span-4">ไม่พบคำค้นหานี้ในโซนนี้</p>'}
              </div>
            </div>
          `;
        }).join('');

        // Selected draft badge
        const chosen = EMOTION_BY_ID[state.selectedEmotionDraft] || EMOTION_BY_ID.inspired;
        const badge = document.getElementById('selectedEmotionPreviewBadge');
        badge.textContent = `${chosen.emoji} ${chosen.th} (${chosen.en}) · ${chosen.quadrantTitle}`;

        // Highlight active context tags
        document.querySelectorAll('.ctx-tag').forEach(btn => {
          const ctx = btn.getAttribute('data-ctx');
          const active = state.selectedMoodContexts.includes(ctx);
          btn.className = active
            ? 'ctx-tag px-2.5 py-0.5 rounded-md text-xs font-semibold bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
            : 'ctx-tag px-2.5 py-0.5 rounded-md text-xs border border-zinc-300 dark:border-zinc-600 text-zinc-600 dark:text-zinc-300';
        });

        // Render 180-Day Emotion Heatmap
        const hmContainer = document.getElementById('moodYearHeatmapContainer');
        const cells = [];
        for (let i = 179; i >= 0; i--) {
          const d = addDaysISO(TODAY_ISO, -i);
          const mList = state.moods[d] || [];
          const latest = mList[mList.length - 1];
          const emo = latest ? EMOTION_BY_ID[latest.emotionId] : null;
          const hex = emo ? emo.hex : (document.documentElement.classList.contains('dark') ? '#27272A' : '#F4F4F5');
          const isSel = d === state.selectedDate ? 'ring-2 ring-zinc-900 dark:ring-white' : '';
          cells.push(`<button type="button" data-jumpdate="${d}" style="background-color:${hex}" class="w-4 h-4 rounded-[4px] heatmap-cell ${isSel}" title="${d}: ${emo ? emo.emoji + ' ' + emo.th + ' (' + emo.en + ')' : 'ไม่มีบันทึก'}"></button>`);
        }
        hmContainer.innerHTML = `<div class="grid grid-rows-7 grid-flow-col gap-1.5 w-max">${cells.join('')}</div>`;

        // Render recent mood cards
        const historyEl = document.getElementById('moodHistoryCards');
        const recentDays = [];
        for (let i = 0; i < 14; i++) {
          const d = addDaysISO(state.selectedDate, -i);
          if (state.moods[d] && state.moods[d].length > 0) {
            recentDays.push({ date: d, entry: state.moods[d][state.moods[d].length - 1] });
          }
          if (recentDays.length >= 6) break;
        }
        historyEl.innerHTML = recentDays.map(item => {
          const emo = EMOTION_BY_ID[item.entry.emotionId] || EMOTION_BY_ID.calm;
          return `
            <div data-jumpdate="${item.date}" class="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-400 cursor-pointer transition flex items-start gap-3">
              <span class="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0" style="background-color:${emo.hex}25">${emo.emoji}</span>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="text-xs font-bold">${emo.th} (${emo.en})</span>
                  <span class="text-[10px] font-mono text-zinc-400">${item.date}</span>
                </div>
                <p class="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">${item.entry.note || 'เช็คอินอารมณ์ประจำวัน'}</p>
              </div>
            </div>
          `;
        }).join('');
      }

      // -----------------------------------------------------------
      // 13. RENDERING: VIEW 4 - TODOIST TASKS, WEEKLY & ROUTINES
      // -----------------------------------------------------------
      function renderTodosView() {
        const subTab = state.todoSubTab || 'weekly';
        const catFilter = document.getElementById('filterTodoCategory').value || 'all';
        const prioFilter = document.getElementById('filterTodoPriority').value || 'all';

        document.querySelectorAll('.todotab-btn').forEach(btn => {
          const isMatch = btn.getAttribute('data-todotab') === subTab;
          btn.className = isMatch
            ? 'todotab-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-900 shadow-sm text-zinc-900 dark:text-white'
            : 'todotab-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-400';
        });

        const weeklyEl = document.getElementById('todoSubWeekly');
        const dailyEl = document.getElementById('todoSubDaily');
        const routinesEl = document.getElementById('todoSubRoutines');

        weeklyEl.classList.toggle('hidden', subTab !== 'weekly');
        dailyEl.classList.toggle('hidden', subTab !== 'daily');
        routinesEl.classList.toggle('hidden', subTab !== 'routines');

        function matchesFilters(item) {
          if (catFilter !== 'all' && item.category !== catFilter) return false;
          if (prioFilter !== 'all' && String(item.priority) !== String(prioFilter)) return false;
          return true;
        }

        if (subTab === 'weekly') {
          // 7-day columns starting from selectedDate
          const cols = [];
          for (let i = 0; i < 7; i++) {
            const d = addDaysISO(state.selectedDate, i);
            const tasks = getCombinedTasksForDate(d).filter(matchesFilters);
            const dayMoods = state.moods[d] || [];
            const topMood = dayMoods.length ? EMOTION_BY_ID[dayMoods[dayMoods.length - 1].emotionId] : null;
            const isToday = d === TODAY_ISO;

            const itemsHtml = tasks.map(t => {
              const pMeta = PRIORITY_META[t.priority] || PRIORITY_META[3];
              return `
                <div class="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/70 space-y-1">
                  <div class="flex items-start gap-2">
                    <button type="button" data-toggle-task="${t.id}" data-is-routine="${t.isRoutine}" data-task-date="${d}"
                      class="mt-0.5 w-4 h-4 rounded border-2 ${pMeta.ring} flex items-center justify-center text-[10px] shrink-0 ${t.completed ? 'bg-zinc-900 border-zinc-900 dark:bg-white dark:border-white text-white dark:text-zinc-900' : ''}">
                      ${t.completed ? '✓' : ''}
                    </button>
                    <span class="text-xs font-medium leading-tight ${t.completed ? 'line-through text-zinc-400' : ''}">${t.title}</span>
                  </div>
                  <div class="flex items-center justify-between text-[10px] font-mono text-zinc-400 pl-6">
                    <span>${t.time} ${t.isRoutine ? '🔁' : ''}</span>
                    <span class="px-1.5 rounded border ${pMeta.badge}">${pMeta.label}</span>
                  </div>
                </div>
              `;
            }).join('');

            cols.push(`
              <div class="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border ${isToday ? 'border-indigo-500 ring-1 ring-indigo-500/30' : 'border-zinc-200/80 dark:border-zinc-800'} flex flex-col justify-between space-y-3">
                <div>
                  <div class="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
                    <button type="button" data-jumpdate="${d}" class="text-left hover:underline">
                      <p class="text-xs font-bold">${formatShortDayMonth(d)}</p>
                      <p class="text-[10px] font-mono text-zinc-400">${d}</p>
                    </button>
                    ${topMood ? `<span title="อารมณ์: ${topMood.th}" class="text-base">${topMood.emoji}</span>` : ''}
                  </div>
                  <div class="space-y-2 mt-2.5">
                    ${itemsHtml || '<p class="text-[11px] text-zinc-400 py-4 text-center">ไม่มีงาน</p>'}
                  </div>
                </div>
                <button type="button" data-add-task-date="${d}" class="w-full py-1.5 rounded-lg text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition">
                  + เพิ่มงานวันนี้
                </button>
              </div>
            `);
          }
          weeklyEl.innerHTML = cols.join('');
        } else if (subTab === 'daily') {
          const d = state.selectedDate;
          const tasks = getCombinedTasksForDate(d).filter(matchesFilters);
          dailyEl.innerHTML = `
            <div class="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <div>
                <h4 class="text-base font-bold">รายการสิ่งที่ต้องทำในวันที่ ${formatThaiDateReadable(d)}</h4>
                <p class="text-xs text-zinc-500">รวมงานรายวัน กิจวัตรที่ทำซ้ำ และวันสำคัญประจำปีของวันนี้</p>
              </div>
              <button type="button" data-add-task-date="${d}" class="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900">+ เพิ่มรายการ</button>
            </div>
            <div class="space-y-2">
              ${tasks.map(t => {
                const pMeta = PRIORITY_META[t.priority] || PRIORITY_META[3];
                const cMeta = CATEGORY_META[t.category] || CATEGORY_META.personal;
                return `
                  <div class="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3">
                      <button type="button" data-toggle-task="${t.id}" data-is-routine="${t.isRoutine}" data-task-date="${d}"
                        class="w-5 h-5 rounded-md border-2 ${pMeta.ring} flex items-center justify-center ${t.completed ? 'bg-zinc-900 border-zinc-900 dark:bg-white dark:border-white text-white dark:text-zinc-900' : ''}">
                        ${t.completed ? '✓' : ''}
                      </button>
                      <div>
                        <p class="text-sm font-semibold ${t.completed ? 'line-through text-zinc-400' : ''}">${t.title}</p>
                        <div class="flex items-center gap-2 mt-1 text-xs text-zinc-500">
                          <span class="font-mono">⏰ ${t.time} (${t.duration} นาที)</span>
                          <span>${cMeta.label}</span>
                          ${t.isRoutine ? '<span class="text-indigo-500 font-mono">🔁 กิจวัตรซ้ำ</span>' : ''}
                        </div>
                      </div>
                    </div>
                    <div class="flex items-center gap-2">
                      <span class="text-xs font-mono font-bold px-2 py-0.5 rounded border ${pMeta.badge}">${pMeta.label} · ${pMeta.name}</span>
                      <button type="button" data-del-task="${t.id}" data-is-routine="${t.isRoutine}" class="px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition">ลบ</button>
                    </div>
                  </div>
                `;
              }).join('') || '<p class="text-xs text-zinc-400 py-8 text-center">ไม่มีงานที่ตรงกับตัวกรองในวันนี้</p>'}
            </div>
          `;
        } else {
          // Recurring Routines Manager
          const recLabels = {
            daily: '🔁 ทุกวัน',
            weekdays: '🔁 จันทร์ - ศุกร์',
            weekends: '🔁 เสาร์ - อาทิตย์',
            yearly: '🎂 ทุกปี · วันสำคัญประจำปี'
          };
          routinesEl.innerHTML = `
            <div class="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <div>
                <h4 class="text-base font-bold">จัดการกิจวัตรที่ทำซ้ำ & วันสำคัญประจำปี</h4>
                <p class="text-xs text-zinc-500">รายการเหล่านี้จะไปปรากฏใน To-Do รายวัน, รายสัปดาห์ และ Notion Calendar โดยอัตโนมัติ</p>
              </div>
              <button type="button" id="btnAddRoutineDirect" class="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900">+ เพิ่มกิจวัตรซ้ำ</button>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              ${state.routines.filter(matchesFilters).map(rt => {
                const pMeta = PRIORITY_META[rt.priority] || PRIORITY_META[3];
                const cMeta = CATEGORY_META[rt.category] || CATEGORY_META.personal;
                const totalDone = rt.completedDates ? Object.values(rt.completedDates).filter(Boolean).length : 0;
                return `
                  <div class="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/30 flex items-start justify-between gap-3">
                    <div class="space-y-1">
                      <div class="flex items-center gap-2">
                        <span class="text-xs font-mono font-bold px-2 py-0.5 rounded border ${pMeta.badge}">${pMeta.label}</span>
                        <span class="text-xs font-medium ${rt.recurrence === 'yearly' ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-indigo-600 dark:text-indigo-400'}">${rt.recurrence === 'yearly' ? `🎂 ทุกปีวันที่ ${rt.monthDay || ''}` : (recLabels[rt.recurrence] || rt.recurrence)}</span>
                      </div>
                      <h5 class="text-sm font-bold pt-0.5">${rt.title}</h5>
                      <p class="text-xs text-zinc-500 font-mono">⏰ เวลา ${rt.time} (${rt.duration} นาที) · ${cMeta.label} · เช็คอินแล้ว ${totalDone} ครั้ง</p>
                    </div>
                    <button type="button" data-del-task="${rt.id}" data-is-routine="true" class="px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition">ลบ</button>
                  </div>
                `;
              }).join('')}
            </div>
          `;
        }
      }

      // -----------------------------------------------------------
      // 14. RENDERING: VIEW 5 - NOTION CALENDAR MINIMALIST
      // -----------------------------------------------------------
      function renderCalendarView() {
        const mode = state.calendarMode || 'month';
        const focusStr = state.calendarFocusDate || state.selectedDate;
        const focusDt = parseDateISO(focusStr);
        const showMood = document.getElementById('chkCalLayerMood').checked;
        const showTodos = document.getElementById('chkCalLayerTodos').checked;
        const showRoutines = document.getElementById('chkCalLayerRoutines').checked;
        const showHabits = document.getElementById('chkCalLayerHabits').checked;
        const showPhotos = document.getElementById('chkCalLayerPhotos') ? document.getElementById('chkCalLayerPhotos').checked : true;

        document.querySelectorAll('.calmode-btn').forEach(btn => {
          const isMatch = btn.getAttribute('data-calmode') === mode;
          btn.className = isMatch
            ? 'calmode-btn px-3 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-900 shadow-sm text-zinc-900 dark:text-white'
            : 'calmode-btn px-3 py-1 rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-400';
        });

        const titleEl = document.getElementById('calHeaderTitle');
        titleEl.textContent = focusDt.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });

        const viewport = document.getElementById('calendarViewport');

        if (mode === 'month') {
          const year = focusDt.getFullYear();
          const month = focusDt.getMonth();
          const firstDay = new Date(year, month, 1);
          const startOffset = (firstDay.getDay() + 6) % 7; // Monday start
          const gridStart = new Date(year, month, 1 - startOffset);

          const dayHeaders = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'].map(d =>
            `<div class="py-2.5 text-center text-[11px] font-mono uppercase tracking-wider text-zinc-400 border-b border-zinc-200/70 dark:border-zinc-800">${d}</div>`
          ).join('');

          const cells = [];
          for (let i = 0; i < 42; i++) {
            const cellDate = new Date(gridStart);
            cellDate.setDate(gridStart.getDate() + i);
            const dStr = formatDateISO(cellDate);
            const inMonth = cellDate.getMonth() === month;
            const isToday = dStr === TODAY_ISO;
            const isSelected = dStr === state.selectedDate;

            const dayMoods = state.moods[dStr] || [];
            const topMood = dayMoods.length ? EMOTION_BY_ID[dayMoods[dayMoods.length - 1].emotionId] : null;
            const tasks = getCombinedTasksForDate(dStr).filter(t => (t.isRoutine && showRoutines) || (!t.isRoutine && showTodos));

            // Compute habit score pill
            let habitBadge = '';
            if (showHabits && state.logs[dStr]) {
              let hits = 0;
              state.trackers.forEach(tr => {
                if ((state.logs[dStr][tr.id] || 0) >= tr.target * 0.8) hits++;
              });
              if (hits > 0) {
                habitBadge = `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">⚡ ${hits}/${state.trackers.length}</span>`;
              }
            }

            const taskPills = tasks.slice(0, 3).map(t => {
              const isYearly = t.recurrence === 'yearly';
              const pDot = isYearly ? 'bg-rose-500' : t.priority === 1 ? 'bg-rose-500' : t.priority === 2 ? 'bg-amber-500' : 'bg-sky-500';
              const pillBg = isYearly ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold border border-rose-500/30' : 'bg-zinc-100 dark:bg-zinc-800/80';
              return `
                <div class="flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded ${pillBg} truncate ${t.completed ? 'opacity-50 line-through' : ''}">
                  <span class="w-1.5 h-1.5 rounded-full ${pDot} shrink-0"></span>
                  <span class="font-mono text-[10px] opacity-75">${isYearly ? '🎂' : t.time}</span>
                  <span class="truncate">${t.title}</span>
                </div>
              `;
            }).join('');

            cells.push(`
              <div data-jumpdate-hub="${dStr}" class="min-h-[112px] p-2 border-b border-r border-zinc-200/60 dark:border-zinc-800/70 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition flex flex-col justify-between ${!inMonth ? 'opacity-40 bg-zinc-50/40 dark:bg-zinc-950/40' : ''} ${isSelected ? 'ring-2 ring-inset ring-indigo-500' : ''}">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-mono ${isToday ? 'w-6 h-6 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 flex items-center justify-center font-bold' : 'text-zinc-600 dark:text-zinc-400'}">${cellDate.getDate()}</span>
                  <div class="flex items-center gap-1">
                    ${showPhotos && state.photos && state.photos[dStr] && state.photos[dStr].length ? `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-600 dark:text-violet-300">📸 ${state.photos[dStr].length}</span>` : ''}
                    ${habitBadge}
                    ${showMood && topMood ? `<span class="text-sm" title="${topMood.th}">${topMood.emoji}</span>` : ''}
                  </div>
                </div>
                ${showPhotos && state.photos && state.photos[dStr] && state.photos[dStr].length ? `
                  <div class="mt-1.5 flex items-center gap-1 overflow-hidden">
                    ${state.photos[dStr].slice(0, 2).map(p => `<img src="${p.dataUrl}" alt="Memory" class="h-9 w-full object-cover rounded-lg border border-zinc-200/60 dark:border-zinc-700" />`).join('')}
                  </div>
                ` : ''}
                <div class="space-y-1 mt-1.5">
                  ${taskPills}
                  ${tasks.length > 3 ? `<div class="text-[10px] font-mono text-zinc-400 pl-1">+ อีก ${tasks.length - 3} รายการ</div>` : ''}
                </div>
              </div>
            `);
          }

          viewport.innerHTML = `
            <div class="grid grid-cols-7">${dayHeaders}</div>
            <div class="grid grid-cols-7">${cells.join('')}</div>
          `;
        } else if (mode === 'week') {
          // Notion Calendar 7-Day Time-Blocking Grid (06:00 to 22:00)
          const startOfWeek = new Date(focusDt);
          const dayOffset = (startOfWeek.getDay() + 6) % 7;
          startOfWeek.setDate(focusDt.getDate() - dayOffset);

          const weekDates = [];
          for (let i = 0; i < 7; i++) {
            const d = new Date(startOfWeek);
            d.setDate(startOfWeek.getDate() + i);
            weekDates.push(formatDateISO(d));
          }

          const hours = ['07:00', '09:00', '11:00', '13:00', '15:00', '17:00', '19:00', '21:00'];

          const headerCols = weekDates.map(d => {
            const topMood = (state.moods[d] && state.moods[d].length) ? EMOTION_BY_ID[state.moods[d][state.moods[d].length - 1].emotionId] : null;
            const isSel = d === state.selectedDate;
            return `
              <div data-jumpdate-hub="${d}" class="p-3 text-center border-b border-l border-zinc-200/70 dark:border-zinc-800 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${isSel ? 'bg-indigo-50/50 dark:bg-indigo-950/30' : ''}">
                <div class="text-xs font-bold">${formatShortDayMonth(d)}</div>
                ${showMood && topMood ? `<div class="text-[11px] mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800">${topMood.emoji} ${topMood.th}</div>` : ''}
              </div>
            `;
          }).join('');

          const rowsHtml = hours.map(hr => {
            const hrPrefix = Number(hr.slice(0, 2));
            const dayCols = weekDates.map(d => {
              const tasks = getCombinedTasksForDate(d).filter(t => {
                if (t.isRoutine && !showRoutines) return false;
                if (!t.isRoutine && !showTodos) return false;
                const tHour = Number((t.time || '09:00').slice(0, 2));
                return tHour >= hrPrefix && tHour < hrPrefix + 2;
              });

              const blocks = tasks.map(t => {
                const pColor = t.priority === 1 ? 'border-l-4 border-l-rose-500 bg-rose-500/10' : t.priority === 2 ? 'border-l-4 border-l-amber-500 bg-amber-500/10' : 'border-l-4 border-l-indigo-500 bg-indigo-500/10';
                return `
                  <div class="p-1.5 rounded-lg ${pColor} text-[11px] mb-1">
                    <div class="font-mono text-[10px] opacity-75">${t.time} (${t.duration}m)</div>
                    <div class="font-semibold leading-tight ${t.completed ? 'line-through opacity-50' : ''}">${t.title}</div>
                  </div>
                `;
              }).join('');

              return `<div data-jumpdate-hub="${d}" class="p-1.5 min-h-[68px] border-b border-l border-zinc-200/60 dark:border-zinc-800/60 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30 cursor-pointer">${blocks}</div>`;
            }).join('');

            return `
              <div class="grid grid-cols-8">
                <div class="p-2 text-right text-[11px] font-mono text-zinc-400 border-b border-zinc-200/60 dark:border-zinc-800/60">${hr}</div>
                ${dayCols}
              </div>
            `;
          }).join('');

          viewport.innerHTML = `
            <div class="overflow-x-auto">
              <div class="min-w-[820px]">
                <div class="grid grid-cols-8">
                  <div class="p-3 text-center text-[11px] font-mono text-zinc-400 border-b border-zinc-200/70 dark:border-zinc-800">GMT+7</div>
                  ${headerCols}
                </div>
                ${rowsHtml}
              </div>
            </div>
          `;
        } else {
          // Single Day Minimal Schedule View
          const d = state.selectedDate;
          const tasks = getCombinedTasksForDate(d);
          const dayMoods = state.moods[d] || [];
          const topMood = dayMoods.length ? EMOTION_BY_ID[dayMoods[dayMoods.length - 1].emotionId] : null;

          viewport.innerHTML = `
            <div class="p-6 space-y-5">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
                <div>
                  <h4 class="text-lg font-bold">${formatThaiDateReadable(d)}</h4>
                  <p class="text-xs text-zinc-500">ตารางเวลาแบบ Time-Blocking รายวัน พร้อมสรุปอารมณ์และแทร็กเกอร์</p>
                </div>
                ${topMood ? `<div class="px-3.5 py-2 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-2"><span class="text-xl">${topMood.emoji}</span><span class="text-xs font-bold">${topMood.th} (${topMood.en})</span></div>` : ''}
              </div>
              <div class="space-y-2.5">
                ${tasks.map(t => {
                  const pMeta = PRIORITY_META[t.priority] || PRIORITY_META[3];
                  const cMeta = CATEGORY_META[t.category] || CATEGORY_META.personal;
                  return `
                    <div class="flex items-center gap-4 p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800">
                      <div class="w-20 font-mono text-xs font-bold text-zinc-500">${t.time}</div>
                      <div class="flex-1">
                        <p class="text-sm font-bold ${t.completed ? 'line-through text-zinc-400' : ''}">${t.title}</p>
                        <p class="text-xs text-zinc-500">${cMeta.label} · ระยะเวลา ${t.duration} นาที ${t.isRoutine ? '· 🔁 กิจวัตรซ้ำ' : ''}</p>
                      </div>
                      <span class="text-xs font-mono font-bold px-2.5 py-1 rounded-lg border ${pMeta.badge}">${pMeta.label}</span>
                    </div>
                  `;
                }).join('') || '<p class="text-xs text-zinc-400 py-6 text-center">ยังไม่มีตารางเวลาในวันนี้</p>'}
              </div>
            </div>
          `;
        }
      }

      // -----------------------------------------------------------
      // 14B. RENDERING: DAILY REFLECTION & PRESET LIBRARY
      // -----------------------------------------------------------
      let activeLightboxPhotoId = null;

      function compressImageFile(file, maxDim = 960, quality = 0.76) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = ev => {
            const img = new Image();
            img.onload = () => {
              let w = img.width;
              let h = img.height;
              if (w > maxDim || h > maxDim) {
                if (w > h) {
                  h = Math.round((h * maxDim) / w);
                  w = maxDim;
                } else {
                  w = Math.round((w * maxDim) / h);
                  h = maxDim;
                }
              }
              const canvas = document.createElement('canvas');
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0, w, h);
              const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
              resolve(compressedDataUrl);
            };
            img.onerror = reject;
            img.src = ev.target.result;
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }

      async function handleFilesUpload(fileList) {
        if (!fileList || !fileList.length) return;
        const dStr = state.selectedDate;
        if (!state.photos) state.photos = {};
        if (!state.photos[dStr]) state.photos[dStr] = [];

        const captionInput = document.getElementById('inputPhotoCaptionDraft');
        const defaultCaption = captionInput ? captionInput.value.trim() : '';
        const nowTime = new Date().toTimeString().slice(0, 5);

        let addedCount = 0;
        const newlyAddedPhotos = [];
        for (let i = 0; i < fileList.length; i++) {
          const file = fileList[i];
          if (!file.type.startsWith('image/')) continue;
          try {
            const dataUrl = await compressImageFile(file, 960, 0.76);
            const photoEntry = {
              id: 'pho_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
              dateKey: dStr,
              dataUrl,
              caption: defaultCaption || file.name.replace(/\.[^.]+$/, ''),
              time: nowTime
            };
            state.photos[dStr].push(photoEntry);
            newlyAddedPhotos.push({ dateKey: dStr, photo: photoEntry });
            addedCount++;
          } catch (err) {
            console.warn('Image compress error:', err);
          }
        }

        if (addedCount > 0) {
          if (captionInput) captionInput.value = '';
          saveState(false, { changedPhotos: newlyAddedPhotos, photosChanged: true, syncRoot: false });
          renderDailyPhotoMemories();
          showToast(`เพิ่มรูปภาพ ${addedCount} รูปลงในวันที่ ${dStr} เรียบร้อยแล้ว!`);
        }
      }

      function renderDailyPhotoMemories() {
        const dStr = state.selectedDate;
        if (!state.photos) state.photos = {};
        const dayPhotos = state.photos[dStr] || [];

        const countBadge = document.getElementById('badgeDayPhotoCount');
        if (countBadge) countBadge.textContent = `${dayPhotos.length} รูป`;

        const grid = document.getElementById('dailyPhotoGrid');
        if (!grid) return;

        if (dayPhotos.length === 0) {
          grid.innerHTML = `
            <div id="dropzoneEmptyPhoto" class="col-span-2 sm:col-span-3 md:col-span-4 lg:col-span-5 py-8 px-4 rounded-2xl border-2 border-dashed border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/60 dark:hover:border-emerald-500/60 bg-zinc-50/50 dark:bg-zinc-800/20 text-center cursor-pointer transition flex flex-col items-center justify-center gap-1.5">
              <span class="text-2xl">📷</span>
              <p class="text-xs font-semibold text-zinc-700 dark:text-zinc-300">ยังไม่มีรูปภาพในวันที่ ${dStr} · คลิกที่นี่เพื่อเลือกรูป หรือลากรูปมาวางได้เลย</p>
              <p class="text-[11px] text-zinc-400">สามารถกด Ctrl+V เพื่อวางภาพหน้าจอหรือรูปที่คัดลอกมาได้ทันที</p>
            </div>
          `;
          return;
        }

        grid.innerHTML = dayPhotos.map(p => `
          <div class="group relative rounded-2xl overflow-hidden border border-zinc-200/80 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-800 aspect-square shadow-sm cursor-pointer" data-open-lightbox="${p.id}">
            <img src="${p.dataUrl}" alt="${p.caption || 'Memory'}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
            <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-2.5 text-white">
              <p class="text-xs font-semibold truncate">${p.caption || 'ภาพความทรงจำ'}</p>
              <p class="text-[10px] font-mono opacity-75">⏰ ${p.time || ''}</p>
            </div>
            <button type="button" data-del-photo="${p.id}" class="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white text-xs opacity-0 group-hover:opacity-100 hover:bg-rose-600 transition flex items-center justify-center" title="ลบรูปนี้">✕</button>
          </div>
        `).join('') + `
          <button type="button" id="btnAddMorePhotoTile" class="rounded-2xl border-2 border-dashed border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 aspect-square flex flex-col items-center justify-center gap-1 text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition">
            <span class="text-2xl">＋</span>
            <span class="text-xs font-semibold">เพิ่มรูปอีก</span>
          </button>
        `;
      }

      function renderDailyReflectionCard() {
        const dStr = state.selectedDate;
        if (!state.reflections) state.reflections = {};
        const ref = state.reflections[dStr] || { win: '', gratitude: '', factors: [] };

        const winInput = document.getElementById('inputDailyWin');
        const gratInput = document.getElementById('inputDailyGratitude');
        if (winInput) winInput.value = ref.win || '';
        if (gratInput) gratInput.value = ref.gratitude || '';

        document.querySelectorAll('.biofactor-btn').forEach(btn => {
          const factor = btn.getAttribute('data-biofactor');
          const isActive = Array.isArray(ref.factors) && ref.factors.includes(factor);
          btn.className = isActive
            ? 'biofactor-btn px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 text-white border border-indigo-600 shadow-sm'
            : 'biofactor-btn px-3 py-1.5 rounded-xl text-xs font-medium border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800';
        });
      }

      function renderPresetLibraryModal() {
        const grid = document.getElementById('presetLibraryGrid');
        if (!grid) return;
        grid.innerHTML = CURATED_PRESET_TRACKERS.map(preset => {
          const alreadyExists = state.trackers.some(t => t.id === preset.id || t.name === preset.name);
          return `
            <div class="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-800/40 flex flex-col justify-between gap-3">
              <div class="flex items-start gap-3">
                <span class="w-10 h-10 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200/70 dark:border-zinc-700 flex items-center justify-center text-xl shrink-0">${preset.icon}</span>
                <div>
                  <h4 class="text-sm font-bold">${preset.name}</h4>
                  <p class="text-[11px] font-mono text-zinc-400">เป้าหมายแนะนำ: ${preset.target} ${preset.unit}/วัน</p>
                  <p class="text-xs text-zinc-500 dark:text-zinc-400 mt-1">${preset.desc}</p>
                </div>
              </div>
              <button type="button" data-add-preset="${preset.id}" ${alreadyExists ? 'disabled' : ''}
                class="w-full py-2 rounded-xl text-xs font-semibold ${alreadyExists ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed' : 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 hover:opacity-90'}">
                ${alreadyExists ? '✓ มีในตารางของคุณแล้ว' : '+ เพิ่มหัวข้อนี้เข้าตาราง'}
              </button>
            </div>
          `;
        }).join('');
      }

      // -----------------------------------------------------------
      // 15. RENDERING: VIEW 6 - ANALYTICS, SPIDER GRAPH & CHARTS
      // -----------------------------------------------------------
      let chartSpider = null;
      let chartTrends = null;
      let chartMoodDist = null;
      let chartHabitRates = null;
      let chartTodoCats = null;

      function getDatesBetweenISO(startStr, endStr) {
        let s = startStr <= endStr ? startStr : endStr;
        let e = startStr <= endStr ? endStr : startStr;
        const result = [];
        let curr = s;
        let guard = 0;
        while (curr <= e && guard < 366) {
          result.push(curr);
          curr = addDaysISO(curr, 1);
          guard++;
        }
        return result.length ? result : [TODAY_ISO];
      }

      function renderAnalyticsCharts() {
        const isDark = document.documentElement.classList.contains('dark');
        const textColor = isDark ? '#A1A1AA' : '#71717A';
        const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(24, 24, 27, 0.08)';
        const angleLineColor = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(24, 24, 27, 0.14)';

        // Sync Custom Date Inputs
        if (!state.analyticsStartDate) state.analyticsStartDate = addDaysISO(TODAY_ISO, -13);
        if (!state.analyticsEndDate) state.analyticsEndDate = TODAY_ISO;

        const startInput = document.getElementById('inputAnalyticsStartDate');
        const endInput = document.getElementById('inputAnalyticsEndDate');
        if (startInput) startInput.value = state.analyticsStartDate;
        if (endInput) endInput.value = state.analyticsEndDate;

        // Highlight active preset button
        document.querySelectorAll('.analytics-preset-btn').forEach(btn => {
          const isMatch = btn.getAttribute('data-analytics-preset') === String(state.analyticsPreset || '');
          btn.className = isMatch
            ? 'analytics-preset-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-sm'
            : 'analytics-preset-btn px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-500 dark:text-zinc-400';
        });

        const rangeDates = getDatesBetweenISO(state.analyticsStartDate, state.analyticsEndDate);
        const numDays = rangeDates.length;

        const subEl = document.getElementById('trendRangeSubtitle');
        if (subEl) {
          subEl.textContent = `ช่วงวันที่ ${rangeDates[0]} ถึง ${rangeDates[rangeDates.length - 1]} (รวม ${numDays} วัน)`;
        }

        // Populate dynamic tracker metric options in selectChartMetric
        const metricSelect = document.getElementById('selectChartMetric');
        if (metricSelect) {
          const prevVal = metricSelect.value || 'all';
          metricSelect.innerHTML = `<option value="all">แสดงภาพรวมทุกหัวข้อหลัก</option>` +
            state.trackers.map(t => `<option value="${t.id}">${t.icon} ${t.name} (${t.unit})</option>`).join('');
          if ([...metricSelect.options].some(o => o.value === prevVal)) {
            metricSelect.value = prevVal;
          }
        }

        // Compute KPIs over selected custom range
        let totalSleep = 0;
        let sleepLoggedDays = 0;
        let totalHitRatio = 0;
        let anyLoggedDaysCount = 0;
        let moodLoggedDays = 0;

        rangeDates.forEach(d => {
          const dayLog = state.logs[d] || {};
          const hasAnyTrackerVal = Object.values(dayLog).some(v => Number(v) > 0);
          if (hasAnyTrackerVal) anyLoggedDaysCount++;

          if (Number(dayLog.sleep || 0) > 0) {
            totalSleep += Number(dayLog.sleep);
            sleepLoggedDays++;
          }
          if (state.moods[d] && state.moods[d].length > 0) {
            moodLoggedDays++;
          }

          let dayRatio = 0;
          state.trackers.forEach(tr => {
            const v = Number(dayLog[tr.id] || 0);
            dayRatio += Math.min(1, v / (tr.target || 1));
          });
          totalHitRatio += state.trackers.length ? dayRatio / state.trackers.length : 0;
        });

        const avgSleep = sleepLoggedDays > 0 ? (totalSleep / sleepLoggedDays).toFixed(1) : '0.0';
        const avgConsistency = Math.round((totalHitRatio / numDays) * 100);
        const todayTasks = getCombinedTasksForDate(state.selectedDate);
        const todayDone = todayTasks.filter(t => t.completed).length;

        const loggedBadge = document.getElementById('trendLoggedDaysBadge');
        if (loggedBadge) loggedBadge.textContent = `มีข้อมูลบันทึกจริง ${anyLoggedDaysCount}/${numDays} วันในช่วงนี้`;

        const kpiContainer = document.getElementById('statsKpiGrid');
        if (kpiContainer) {
          // Compute Real Correlation & Behavioral Insights over rangeDates
          const insightsEl = document.getElementById('correlationInsightsGrid');
          if (insightsEl) {
            let goodSleepMoodSum = 0, goodSleepMoodCnt = 0;
            let lowSleepMoodSum = 0, lowSleepMoodCnt = 0;
            let bestDayStr = '', bestDayScore = -1;
            const factorFreq = {};

            rangeDates.forEach(d => {
              const dl = state.logs[d] || {};
              const slp = Number(dl.sleep || 0);
              const mList = state.moods[d] || [];
              const emo = mList.length ? EMOTION_BY_ID[mList[mList.length - 1].emotionId] : null;
              if (slp > 0 && emo) {
                if (slp >= 7) { goodSleepMoodSum += emo.valence * 20; goodSleepMoodCnt++; }
                else { lowSleepMoodSum += emo.valence * 20; lowSleepMoodCnt++; }
              }

              let dScore = 0;
              state.trackers.forEach(tr => {
                dScore += Math.min(1, Number(dl[tr.id] || 0) / (tr.target || 1));
              });
              if (dScore > bestDayScore && dScore > 0) {
                bestDayScore = dScore;
                bestDayStr = d;
              }

              const ref = (state.reflections && state.reflections[d]) || {};
              (ref.factors || []).forEach(f => {
                factorFreq[f] = (factorFreq[f] || 0) + 1;
              });
            });

            const sleepInsightText = (goodSleepMoodCnt > 0 && lowSleepMoodCnt > 0)
              ? `วันที่คุณนอนครบ 7+ ชม. มีคะแนนอารมณ์บวกเฉลี่ย ${Math.round(goodSleepMoodSum / goodSleepMoodCnt)}% เทียบกับวันนอนน้อย (${Math.round(lowSleepMoodSum / lowSleepMoodCnt)}%)`
              : (sleepLoggedDays > 0 ? `คุณบันทึกการนอนแล้ว ${sleepLoggedDays} วัน เฉลี่ย ${avgSleep} ชม./วัน ลองเช็คอินอารมณ์คู่กันเพื่อดูความสัมพันธ์` : 'เริ่มบันทึกชั่วโมงการนอนและเช็คอินอารมณ์เพื่อดูว่าเวลานอนส่งผลต่ออารมณ์ของคุณอย่างไร');

            const bestDayText = bestDayStr
              ? `วันที่คุณทำตามเป้าหมายได้สมบูรณ์ที่สุดในช่วงนี้คือวันที่ ${bestDayStr} (${Math.round((bestDayScore / (state.trackers.length || 1)) * 100)}% ของเป้าหมายทั้งหมด)`
              : 'ยังไม่มีข้อมูลแทร็กเกอร์ในช่วงเวลานี้ กดบวกหรือกดปุ่ม "ครบเป้า" ในหน้าแรกเพื่อเริ่มสะสมสถิติ';

            const topFactors = Object.entries(factorFreq).sort((a, b) => b[1] - a[1]);
            const factorText = topFactors.length > 0
              ? `ปัจจัยที่คุณทำบ่อยที่สุดในช่วงนี้คือ "${topFactors[0][0]}" (${topFactors[0][1]} วัน)`
              : 'แตะเลือกปัจจัยแวดล้อมในหน้าแรก (เช่น รับแสงแดดเช้า, งดจอก่อนนอน) เพื่อค้นหาพฤติกรรมที่ส่งเสริมวันดีๆ ของคุณ';

            insightsEl.innerHTML = `
              <div class="p-3.5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-800/60 space-y-1">
                <span class="text-xs font-bold text-indigo-700 dark:text-indigo-300">😴 ความสัมพันธ์การนอน & อารมณ์</span>
                <p class="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">${sleepInsightText}</p>
              </div>
              <div class="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/60 space-y-1">
                <span class="text-xs font-bold text-emerald-700 dark:text-emerald-300">🏆 วันที่สมดุลสูงสุด</span>
                <p class="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">${bestDayText}</p>
              </div>
              <div class="p-3.5 rounded-2xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/60 space-y-1">
                <span class="text-xs font-bold text-amber-700 dark:text-amber-300">☀️ ปัจจัยแวดล้อมเด่น</span>
                <p class="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">${factorText}</p>
              </div>
            `;
          }

          kpiContainer.innerHTML = `
            <div class="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-sm">
              <span class="text-[11px] font-mono uppercase text-zinc-400">ค่าเฉลี่ยการนอน</span>
              <p class="text-2xl font-bold font-mono mt-1">${avgSleep} ชม./วัน</p>
              <p class="text-xs text-indigo-600 dark:text-indigo-400 mt-1">บันทึกการนอนแล้ว ${sleepLoggedDays}/${numDays} วัน</p>
            </div>
            <div class="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-sm">
              <span class="text-[11px] font-mono uppercase text-zinc-400">คะแนนสมดุลชีวิตเฉลี่ย (${numDays} วัน)</span>
              <p class="text-2xl font-bold font-mono mt-1">${avgConsistency}%</p>
              <p class="text-xs text-emerald-600 dark:text-emerald-400 mt-1">คำนวณจาก ${state.trackers.length} มิติบน Spider Graph</p>
            </div>
            <div class="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-sm">
              <span class="text-[11px] font-mono uppercase text-zinc-400">เช็คอินอารมณ์ในช่วงเวลา</span>
              <p class="text-2xl font-bold font-mono mt-1">${moodLoggedDays}/${numDays} วัน</p>
              <p class="text-xs text-amber-600 dark:text-amber-400 mt-1">ระบบ 4 โซน How We Feel</p>
            </div>
            <div class="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-sm">
              <span class="text-[11px] font-mono uppercase text-zinc-400">To-Do ของวันที่เลือก (${state.selectedDate})</span>
              <p class="text-2xl font-bold font-mono mt-1">${todayDone}/${todayTasks.length} เสร็จ</p>
              <p class="text-xs text-rose-600 dark:text-rose-400 mt-1">รวมงานรายวันและกิจวัตรซ้ำ</p>
            </div>
          `;
        }

        if (!Chart) return;

        // ---------------------------------------------------------
        // CHART 1: SPIDER GRAPH (WHEEL OF LIFE RADAR CHART)
        // Inspired by user's multi-polygon purple/blue Spider Graph reference
        // ---------------------------------------------------------
        const ctxSpider = document.getElementById('chartSpiderCanvas');
        if (ctxSpider) {
          if (chartSpider) chartSpider.destroy();
          const spiderType = (document.getElementById('selectSpiderChartType') || {}).value || 'radar';
          const spiderLabels = state.trackers.map(t => `${t.icon} ${t.name.split(' (')[0]}`);

          // Polygon 1: Selected Day % score (0-100%)
          const selectedDayScores = state.trackers.map(tr => {
            const val = state.logs[state.selectedDate] ? Number(state.logs[state.selectedDate][tr.id] || 0) : 0;
            return Math.min(100, Math.round((val / (tr.target || 1)) * 100));
          });

          // Polygon 2: Custom Date Range Average % score (0-100%)
          const rangeAvgScores = state.trackers.map(tr => {
            let sumPct = 0;
            rangeDates.forEach(d => {
              const val = state.logs[d] ? Number(state.logs[d][tr.id] || 0) : 0;
              sumPct += Math.min(100, (val / (tr.target || 1)) * 100);
            });
            return Math.round(sumPct / numDays);
          });

          // Polygon 3: Target Baseline (100%)
          const targetBaseline = state.trackers.map(() => 100);

          chartSpider = new Chart(ctxSpider, {
            type: spiderType,
            data: {
              labels: spiderLabels,
              datasets: [
                {
                  label: `วันที่เลือก (${state.selectedDate})`,
                  data: selectedDayScores,
                  borderColor: '#7C3AED',
                  backgroundColor: 'rgba(124, 58, 237, 0.28)',
                  pointBackgroundColor: '#7C3AED',
                  pointBorderColor: '#FFFFFF',
                  pointRadius: 4,
                  borderWidth: 2.5
                },
                {
                  label: `ค่าเฉลี่ยช่วง ${numDays} วัน`,
                  data: rangeAvgScores,
                  borderColor: '#38BDF8',
                  backgroundColor: 'rgba(56, 189, 248, 0.20)',
                  pointBackgroundColor: '#38BDF8',
                  pointBorderColor: '#FFFFFF',
                  pointRadius: 3.5,
                  borderWidth: 2
                },
                ...(spiderType === 'radar' ? [{
                  label: 'เป้าหมายสมดุล (100%)',
                  data: targetBaseline,
                  borderColor: isDark ? 'rgba(161, 161, 170, 0.25)' : 'rgba(113, 113, 122, 0.25)',
                  backgroundColor: 'transparent',
                  borderDash: [4, 4],
                  pointRadius: 0,
                  borderWidth: 1
                }] : [])
              ]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { position: 'bottom', labels: { color: textColor, font: { size: 11 }, usePointStyle: true } }
              },
              scales: spiderType === 'bar'
                ? {
                    x: { ticks: { color: textColor }, grid: { color: gridColor } },
                    y: { beginAtZero: true, max: 100, ticks: { color: textColor }, grid: { color: gridColor } }
                  }
                : {
                    r: {
                      min: 0,
                      max: 100,
                      beginAtZero: true,
                      angleLines: { color: angleLineColor },
                      grid: { color: gridColor },
                      pointLabels: { color: isDark ? '#E4E4E7' : '#27272A', font: { size: 11, weight: '600' } },
                      ticks: { stepSize: 25, backdropColor: 'transparent', color: textColor, font: { size: 9 } }
                    }
                  }
            }
          });
        }

        // ---------------------------------------------------------
        // CHART 2: DYNAMIC TREND & BEHAVIOR CHART (Line / Bar / Radar)
        // ---------------------------------------------------------
        const ctxTrends = document.getElementById('chartTrendsCanvas');
        if (ctxTrends) {
          if (chartTrends) chartTrends.destroy();
          const selectedMetric = (document.getElementById('selectChartMetric') || {}).value || 'all';
          const trendChartType = (document.getElementById('selectTrendChartType') || {}).value || 'line';
          const labelsRange = rangeDates.map(d => d.slice(5));

          let datasets = [];
          if (selectedMetric === 'all') {
            const sleepSeries = rangeDates.map(d => state.logs[d] ? Number(state.logs[d].sleep || 0) : 0);
            const waterSeries = rangeDates.map(d => state.logs[d] ? Number(state.logs[d].water || 0) : 0);
            const moodSeries = rangeDates.map(d => {
              const mList = state.moods[d] || [];
              if (!mList.length) return 0;
              const emo = EMOTION_BY_ID[mList[mList.length - 1].emotionId];
              return emo ? emo.valence * 2 : 0;
            });

            datasets = [
              {
                label: 'การนอน (ชม.)',
                data: sleepSeries,
                borderColor: '#818CF8',
                backgroundColor: trendChartType === 'bar' ? 'rgba(129, 140, 248, 0.75)' : 'rgba(129, 140, 248, 0.18)',
                fill: trendChartType === 'line',
                tension: 0.35,
                borderRadius: 6
              },
              {
                label: 'การดื่มน้ำ (แก้ว)',
                data: waterSeries,
                borderColor: '#22D3EE',
                backgroundColor: trendChartType === 'bar' ? 'rgba(34, 211, 238, 0.75)' : 'rgba(34, 211, 238, 0.12)',
                fill: false,
                tension: 0.35,
                borderRadius: 6
              },
              {
                label: 'ระดับอารมณ์บวก (เต็ม 10)',
                data: moodSeries,
                borderColor: '#FBBF24',
                backgroundColor: trendChartType === 'bar' ? 'rgba(251, 191, 36, 0.75)' : 'rgba(251, 191, 36, 0.15)',
                borderDash: trendChartType === 'line' ? [4, 4] : [],
                tension: 0.35,
                borderRadius: 6
              }
            ];
          } else {
            const tr = state.trackers.find(t => t.id === selectedMetric) || state.trackers[0];
            const metricSeries = rangeDates.map(d => state.logs[d] ? Number(state.logs[d][tr.id] || 0) : 0);
            const targetLine = rangeDates.map(() => tr.target);
            datasets = [
              {
                label: `${tr.name} (${tr.unit})`,
                data: metricSeries,
                borderColor: '#10B981',
                backgroundColor: trendChartType === 'bar' ? 'rgba(16, 185, 129, 0.75)' : 'rgba(16, 185, 129, 0.22)',
                fill: trendChartType === 'line',
                tension: 0.35,
                borderRadius: 6
              },
              ...(trendChartType !== 'radar' ? [{
                label: `เป้าหมาย (${tr.target} ${tr.unit})`,
                data: targetLine,
                borderColor: '#F43F5E',
                borderDash: [5, 5],
                pointRadius: 0,
                type: 'line',
                fill: false
              }] : [])
            ];
          }

          chartTrends = new Chart(ctxTrends, {
            type: trendChartType,
            data: { labels: labelsRange, datasets },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { position: 'top', labels: { color: textColor, font: { size: 11 }, usePointStyle: true } } },
              scales: trendChartType === 'radar'
                ? { r: { beginAtZero: true, grid: { color: gridColor }, angleLines: { color: angleLineColor }, pointLabels: { color: textColor } } }
                : {
                    x: { ticks: { color: textColor }, grid: { color: gridColor } },
                    y: { beginAtZero: true, suggestedMax: 10, ticks: { color: textColor }, grid: { color: gridColor } }
                  }
            }
          });
        }

        // ---------------------------------------------------------
        // CHART 3: HABIT COMPLETION RATES (Selectable Chart Type)
        // ---------------------------------------------------------
        const ctxHabitRates = document.getElementById('chartHabitRatesCanvas');
        if (ctxHabitRates) {
          if (chartHabitRates) chartHabitRates.destroy();
          const habitSelectVal = (document.getElementById('selectHabitChartType') || {}).value || 'bar';
          const isHoriz = habitSelectVal === 'horizontalBar';
          const actualHabitType = isHoriz ? 'bar' : habitSelectVal;

          const trNames = state.trackers.map(t => `${t.icon} ${t.name.split(' (')[0]}`);
          const trPcts = state.trackers.map(tr => {
            let sumRatio = 0;
            rangeDates.forEach(d => {
              const v = state.logs[d] ? Number(state.logs[d][tr.id] || 0) : 0;
              sumRatio += Math.min(1.2, v / (tr.target || 1));
            });
            return Math.round((sumRatio / numDays) * 100);
          });

          const palette = ['#6366F1', '#10B981', '#8B5CF6', '#06B6D4', '#F59E0B', '#F43F5E', '#EC4899', '#14B8A6'];

          chartHabitRates = new Chart(ctxHabitRates, {
            type: actualHabitType,
            data: {
              labels: trNames,
              datasets: [{
                label: `% สำเร็จเฉลี่ย (${numDays} วัน)`,
                data: trPcts,
                backgroundColor: actualHabitType === 'radar' ? 'rgba(99, 102, 241, 0.25)' : palette.slice(0, trNames.length),
                borderColor: actualHabitType === 'radar' ? '#6366F1' : palette.slice(0, trNames.length),
                borderWidth: 2,
                borderRadius: actualHabitType === 'bar' ? 8 : 0
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              indexAxis: isHoriz ? 'y' : 'x',
              plugins: { legend: { display: actualHabitType !== 'bar', position: 'bottom', labels: { color: textColor, font: { size: 10 } } } },
              scales: (actualHabitType === 'radar' || actualHabitType === 'polarArea')
                ? { r: { beginAtZero: true, max: 100, grid: { color: gridColor }, angleLines: { color: angleLineColor }, pointLabels: { color: textColor, font: { size: 10 } }, ticks: { display: false } } }
                : {
                    x: { beginAtZero: true, suggestedMax: 100, ticks: { color: textColor, font: { size: 10 } }, grid: { color: gridColor } },
                    y: { beginAtZero: true, suggestedMax: 100, ticks: { color: textColor, font: { size: 10 } }, grid: { color: gridColor } }
                  }
            }
          });
        }

        // ---------------------------------------------------------
        // CHART 4: EMOTION QUADRANT DISTRIBUTION (Selectable Chart Type)
        // ---------------------------------------------------------
        const ctxMood = document.getElementById('chartMoodDistributionCanvas');
        if (ctxMood) {
          if (chartMoodDist) chartMoodDist.destroy();
          const moodChartType = (document.getElementById('selectMoodChartType') || {}).value || 'doughnut';
          const qCounts = { high_pleasant: 0, low_pleasant: 0, high_unpleasant: 0, low_unpleasant: 0 };

          rangeDates.forEach(d => {
            const list = state.moods[d] || [];
            list.forEach(entry => {
              const emo = EMOTION_BY_ID[entry.emotionId];
              if (emo && qCounts[emo.quadrant] !== undefined) qCounts[emo.quadrant]++;
            });
          });

          const totalMoodEntries = Object.values(qCounts).reduce((a, b) => a + b, 0);

          chartMoodDist = new Chart(ctxMood, {
            type: moodChartType,
            data: {
              labels: ['พลังงานสูง-บวก', 'สงบ-บวก', 'ตึงเครียด', 'เหนื่อยล้า/ซึม'],
              datasets: [{
                label: totalMoodEntries > 0 ? 'จำนวนครั้งที่เช็คอิน' : 'ยังไม่มีข้อมูลอารมณ์ในช่วงนี้',
                data: [qCounts.high_pleasant, qCounts.low_pleasant, qCounts.high_unpleasant, qCounts.low_unpleasant],
                backgroundColor: moodChartType === 'radar'
                  ? 'rgba(245, 158, 11, 0.25)'
                  : ['rgba(245, 158, 11, 0.85)', 'rgba(16, 185, 129, 0.85)', 'rgba(244, 63, 94, 0.85)', 'rgba(99, 102, 241, 0.85)'],
                borderColor: ['#F59E0B', '#10B981', '#F43F5E', '#6366F1'],
                borderWidth: 2,
                borderRadius: moodChartType === 'bar' ? 8 : 0
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { display: moodChartType !== 'bar', position: 'bottom', labels: { color: textColor, font: { size: 10 } } } },
              scales: moodChartType === 'bar'
                ? {
                    x: { ticks: { color: textColor, font: { size: 10 } }, grid: { color: gridColor } },
                    y: { beginAtZero: true, suggestedMax: 5, ticks: { stepSize: 1, color: textColor }, grid: { color: gridColor } }
                  }
                : (moodChartType === 'radar' || moodChartType === 'polarArea')
                ? { r: { beginAtZero: true, suggestedMax: 5, grid: { color: gridColor }, angleLines: { color: angleLineColor }, pointLabels: { color: textColor, font: { size: 10 } }, ticks: { display: false } } }
                : {}
            }
          });
        }

        // ---------------------------------------------------------
        // CHART 5: TODO & ROUTINE CATEGORY BREAKDOWN (Fixed visibility in Dark/Light mode!)
        // ---------------------------------------------------------
        const ctxTodoCats = document.getElementById('chartTodoCategoriesCanvas');
        if (ctxTodoCats) {
          if (chartTodoCats) chartTodoCats.destroy();
          const todoChartType = (document.getElementById('selectTodoChartType') || {}).value || 'bar';
          const cats = ['work', 'exercise', 'rest', 'study', 'personal'];
          const catLabels = ['💼 งานหลัก', '🏋️ ออกกำลังกาย', '☕ ช่วงพัก', '📚 อ่านหนังสือ', '🌱 ส่วนตัว'];

          const totalByCat = cats.map(c => {
            const routineMatches = state.routines.filter(r => r.category === c).length;
            const todoMatches = state.todos.filter(t => t.category === c).length;
            return routineMatches + todoMatches;
          });

          const doneByCat = cats.map(c => {
            const routineDone = state.routines.filter(r => r.category === c && r.completedDates && Object.values(r.completedDates).some(Boolean)).length;
            const todoDone = state.todos.filter(t => t.category === c && t.completed).length;
            return routineDone + todoDone;
          });

          chartTodoCats = new Chart(ctxTodoCats, {
            type: todoChartType,
            data: {
              labels: catLabels,
              datasets: todoChartType === 'doughnut'
                ? [{
                    label: 'งานทั้งหมด',
                    data: totalByCat,
                    backgroundColor: ['#6366F1', '#10B981', '#F59E0B', '#8B5CF6', '#06B6D4'],
                    borderWidth: 0
                  }]
                : [
                    {
                      label: 'งานทั้งหมดที่ตั้งไว้',
                      data: totalByCat,
                      backgroundColor: 'rgba(99, 102, 241, 0.75)',
                      borderColor: '#6366F1',
                      borderWidth: 2,
                      borderRadius: 6
                    },
                    {
                      label: 'เช็คอินเสร็จแล้ว',
                      data: doneByCat,
                      backgroundColor: 'rgba(16, 185, 129, 0.85)',
                      borderColor: '#10B981',
                      borderWidth: 2,
                      borderRadius: 6
                    }
                  ]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              indexAxis: todoChartType === 'bar' ? 'y' : 'x',
              plugins: { legend: { position: 'bottom', labels: { color: textColor, font: { size: 10 } } } },
              scales: todoChartType === 'bar'
                ? {
                    x: { beginAtZero: true, suggestedMax: 5, ticks: { stepSize: 1, color: textColor }, grid: { color: gridColor } },
                    y: { ticks: { color: textColor, font: { size: 11 } }, grid: { color: gridColor } }
                  }
                : todoChartType === 'radar'
                ? { r: { beginAtZero: true, suggestedMax: 5, grid: { color: gridColor }, angleLines: { color: angleLineColor }, pointLabels: { color: textColor, font: { size: 10 } }, ticks: { display: false } } }
                : {}
            }
          });
        }
      }

      // -----------------------------------------------------------
      // 16. MASTER & SCOPED RENDER ORCHESTRATORS
      // -----------------------------------------------------------
      function renderTodayHubFast() {
        renderHeaderAndSidebarBadges();
        renderWelcomeAndDemoBanners();
        applySectionCollapsePrefs();
        renderDailyTrackersHub();
      }

      function renderAll() {
        renderHeaderAndSidebarBadges();
        renderWelcomeAndDemoBanners();
        applySectionCollapsePrefs();
        renderDailyEmotionHero();
        renderDailyTrackersHub();
        renderHubTodos();
        renderDailyPhotoMemories();
        renderDailyReflectionCard();
        renderPresetLibraryModal();
        if (state.activeView === 'habits') renderFullHabitHeatmaps();
        if (state.activeView === 'mood') renderMoodAtlasView();
        if (state.activeView === 'todos') renderTodosView();
        if (state.activeView === 'calendar') renderCalendarView();
        if (state.activeView === 'analytics') renderAnalyticsCharts();
      }

      // -----------------------------------------------------------
      // 17. EVENT LISTENERS & INTERACTIONS
      // -----------------------------------------------------------
      function setupEventListeners() {
        // Navigation clicks
        document.querySelectorAll('[data-nav]').forEach(btn => {
          btn.addEventListener('click', () => {
            switchView(btn.getAttribute('data-nav'));
          });
        });

        // Theme toggles with persistence
        function applySavedTheme() {
          try {
            const savedTheme = localStorage.getItem('vela_theme_mode');
            if (savedTheme === 'dark') {
              document.documentElement.classList.add('dark');
            } else if (savedTheme === 'light') {
              document.documentElement.classList.remove('dark');
            }
          } catch (e) {}
        }
        applySavedTheme();

        function toggleDarkMode() {
          const isDarkNow = document.documentElement.classList.toggle('dark');
          try {
            localStorage.setItem('vela_theme_mode', isDarkNow ? 'dark' : 'light');
          } catch (e) {}
          renderAll();
        }
        document.getElementById('btnThemeDesktop').addEventListener('click', toggleDarkMode);
        document.getElementById('btnThemeMobile').addEventListener('click', toggleDarkMode);

        // Date selectors
        document.getElementById('inputGlobalDate').addEventListener('change', e => {
          if (e.target.value) selectDateAndInspect(e.target.value, false);
        });
        document.getElementById('inputMobileDate').addEventListener('change', e => {
          if (e.target.value) selectDateAndInspect(e.target.value, false);
        });
        document.getElementById('btnPrevDaySidebar').addEventListener('click', () => {
          selectDateAndInspect(addDaysISO(state.selectedDate, -1), false);
        });
        document.getElementById('btnNextDaySidebar').addEventListener('click', () => {
          selectDateAndInspect(addDaysISO(state.selectedDate, 1), false);
        });
        document.getElementById('btnJumpTodaySidebar').addEventListener('click', () => {
          selectDateAndInspect(TODAY_ISO, false);
          showToast('กลับมาที่ข้อมูลของวันนี้แล้ว');
        });

        // Quick Action Header Buttons (optional chaining keeps removed clutter buttons safe)
        document.getElementById('btnQuickCheckinMood')?.addEventListener('click', () => switchView('mood'));
        document.getElementById('btnSidebarLogMood')?.addEventListener('click', () => switchView('mood'));
        document.getElementById('btnHeroChangeMood')?.addEventListener('click', () => switchView('mood'));
        document.getElementById('btnHeroViewMoodHeatmap')?.addEventListener('click', () => {
          switchView('mood');
          document.getElementById('moodYearHeatmapContainer')?.scrollIntoView({ behavior: 'smooth' });
        });
        document.getElementById('btnGoFullHeatmaps')?.addEventListener('click', () => switchView('habits'));

        // Rest Day Toggle (Protects Streaks!)
        function toggleRestDayForSelectedDate() {
          const dStr = state.selectedDate;
          if (!Array.isArray(state.restDays)) state.restDays = [];
          const exists = state.restDays.includes(dStr);
          if (exists) {
            state.restDays = state.restDays.filter((d) => d !== dStr);
            showToast(`ยกเลิกวันพักสำหรับวันที่ ${dStr} แล้ว`);
          } else {
            state.restDays = [...state.restDays, dStr].sort();
            showToast(`🛌 ตั้งวันที่ ${dStr} เป็นวันพัก (Rest Day) — สถิติ Streak ของคุณปลอดภัย!`);
          }
          saveState(false, { syncRoot: true });
          renderTodayHubFast();
        }
        document.getElementById('btnToggleRestDay')?.addEventListener('click', toggleRestDayForSelectedDate);

        // Weekly Review Modal
        const modalWeeklyReview = document.getElementById('modalWeeklyReview');
        let lastWeeklyReviewShareText = '';
        function openWeeklyReviewModal() {
          const review = buildWeeklyReview({
            trackers: state.trackers,
            logs: state.logs,
            moods: state.moods,
            reflections: state.reflections || {},
            restDays: state.restDays || [],
            referenceDate: state.selectedDate || TODAY_ISO,
            positiveEmoIds: POSITIVE_EMO_IDS
          });
          lastWeeklyReviewShareText = review.shareText;
          const rangeEl = document.getElementById('weeklyReviewRangeText');
          if (rangeEl) rangeEl.textContent = `${review.weekStart} ถึง ${review.weekEnd}`;
          const bodyEl = document.getElementById('weeklyReviewModalBody');
          const deltaLabel = review.scoreDelta > 0
            ? `+${review.scoreDelta}% ดีขึ้นกว่าสัปดาห์ก่อน`
            : review.scoreDelta < 0
              ? `${review.scoreDelta}% เทียบสัปดาห์ก่อน`
              : 'เท่ากับสัปดาห์ก่อน';
          if (bodyEl) {
            bodyEl.innerHTML = `
              <div class="grid grid-cols-2 gap-3">
                <div class="p-4 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/60">
                  <p class="text-[11px] text-zinc-500 dark:text-zinc-400">คะแนนสมดุลเฉลี่ย 7 วัน</p>
                  <p class="text-2xl font-mono font-bold text-indigo-700 dark:text-indigo-300 mt-0.5">${review.avgScore}%</p>
                  <p class="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 mt-0.5">${deltaLabel}</p>
                </div>
                <div class="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60">
                  <p class="text-[11px] text-zinc-500 dark:text-zinc-400">ความสม่ำเสมอ & อารมณ์</p>
                  <p class="text-2xl font-mono font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">${review.activeDays}/7 วัน</p>
                  <p class="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">เชิงบวก ${review.positiveMoodRate}%${review.restDaysCount > 0 ? ` · พัก ${review.restDaysCount} วัน` : ''}</p>
                </div>
              </div>
              ${review.topHabit ? `
                <div class="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-between gap-3">
                  <div>
                    <p class="text-[11px] font-mono uppercase text-zinc-400">TOP HABIT · นิสัยเด่นประจำสัปดาห์</p>
                    <p class="text-sm font-bold mt-0.5">${review.topHabit.icon} ${review.topHabit.name} (${review.topHabit.ratePct}%)</p>
                    <p class="text-xs text-amber-600 dark:text-amber-400 mt-0.5">${review.topHabit.streakText}</p>
                  </div>
                  ${review.highlightDay ? `<div class="text-right shrink-0"><p class="text-[10px] text-zinc-400">วันที่ดีที่สุด</p><p class="text-xs font-mono font-bold">${review.highlightDay.date}</p><p class="text-xs font-mono text-emerald-600 dark:text-emerald-400">${review.highlightDay.scorePct}%</p></div>` : ''}
                </div>
              ` : ''}
              <div class="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/60 space-y-1">
                <p class="text-[11px] font-mono uppercase text-amber-700 dark:text-amber-300 font-semibold">MOOD CORRELATION INSIGHT</p>
                <p class="text-xs sm:text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed">💡 ${review.moodCorrelationInsight}</p>
              </div>
            `;
          }
          modalWeeklyReview?.classList.remove('hidden');
          modalWeeklyReview?.classList.add('flex');
        }
        function closeWeeklyReviewModal() {
          modalWeeklyReview?.classList.add('hidden');
          modalWeeklyReview?.classList.remove('flex');
        }
        document.getElementById('btnOpenWeeklyReview')?.addEventListener('click', openWeeklyReviewModal);
        document.getElementById('btnCloseWeeklyReview')?.addEventListener('click', closeWeeklyReviewModal);
        document.getElementById('btnCloseWeeklyReviewBottom')?.addEventListener('click', closeWeeklyReviewModal);
        document.getElementById('btnCopyWeeklyReview')?.addEventListener('click', async () => {
          try {
            if (navigator.clipboard && lastWeeklyReviewShareText) {
              await navigator.clipboard.writeText(lastWeeklyReviewShareText);
            }
            showToast('📋 คัดลอกสรุปประจำสัปดาห์เรียบร้อยแล้ว พร้อมส่งต่อหรือแปะในโน้ต!', 'success');
          } catch (err) {
            showToast('คัดลอกสรุปประจำสัปดาห์แล้ว', 'info');
          }
        });

        // Demo Mode Sandbox (1-Click Enter & Safe Exit)
        function enterDemoMode() {
          if (!isDemoMode) {
            realStateSnapshot = JSON.stringify(state);
          }
          isDemoMode = true;
          const demo = buildDemoDataset(TODAY_ISO);
          state = {
            ...buildDefaultState(),
            ...demo,
            selectedDate: TODAY_ISO,
            activeView: state.activeView || 'today',
            analyticsStartDate: addDaysISO(TODAY_ISO, -13),
            analyticsEndDate: TODAY_ISO,
            analyticsPreset: '14'
          };
          renderAll();
          showToast('✨ เปิดโหมดตัวอย่าง 14 วันแล้ว (ข้อมูลจริงของคุณปลอดภัย)', 'success');
        }
        function exitDemoMode() {
          if (!isDemoMode) return;
          isDemoMode = false;
          if (realStateSnapshot) {
            try {
              state = JSON.parse(realStateSnapshot);
            } catch (e) {
              state = loadLocalState();
            }
            realStateSnapshot = null;
          }
          // Drop `?demo=1` so a reload stays on real data
          try {
            const url = new URL(window.location.href);
            if (url.searchParams.has('demo')) {
              url.searchParams.delete('demo');
              history.replaceState(history.state, '', url.pathname + url.search + url.hash);
            }
          } catch (e) {}
          renderAll();
          showToast('กลับสู่ข้อมูลจริงของคุณเรียบร้อยแล้ว', 'info');
        }
        document.getElementById('btnTryDemoMode')?.addEventListener('click', enterDemoMode);
        document.getElementById('btnExitDemoMode')?.addEventListener('click', exitDemoMode);
        // `/?demo=1` opens Demo Mode before init() does its first render (no sign-in, real data untouched)
        if (new URLSearchParams(window.location.search).get('demo') === '1') {
          enterDemoMode();
        }
        document.getElementById('btnDismissOnboardingBanner')?.addEventListener('click', () => {
          try { sessionStorage.setItem('vela_welcome_dismissed', '1'); } catch (e) {}
          document.getElementById('welcomeOnboardingBanner')?.classList.add('hidden');
        });

        // 3-Step Quick Onboarding Wizard
        const modalOnboarding = document.getElementById('modalOnboarding');
        let onboardingStep = 1;
        let onboardingDraftTrackers = [];
        const ONBOARDING_CATALOG = [
          ...buildDefaultState().trackers,
          ...CURATED_PRESET_TRACKERS.filter((p) => !['energy'].includes(p.id)).map((p) => ({
            id: p.id, name: p.name, icon: p.icon, unit: p.unit, target: p.target, step: p.step, color: p.color, weeklyGoal: 5
          }))
        ];

        function renderOnboardingStep() {
          const stepLabel = document.getElementById('onboardingStepLabel');
          const stepTitle = document.getElementById('onboardingStepTitle');
          const s1 = document.getElementById('onboardingStep1');
          const s2 = document.getElementById('onboardingStep2');
          const s3 = document.getElementById('onboardingStep3');
          const prevBtn = document.getElementById('btnOnboardingPrev');
          const nextBtn = document.getElementById('btnOnboardingNext');
          const finBtn = document.getElementById('btnOnboardingFinish');

          if (stepLabel) stepLabel.textContent = `ขั้นตอนที่ ${onboardingStep} / 3`;
          s1?.classList.toggle('hidden', onboardingStep !== 1);
          s2?.classList.toggle('hidden', onboardingStep !== 2);
          s3?.classList.toggle('hidden', onboardingStep !== 3);
          prevBtn?.classList.toggle('hidden', onboardingStep === 1);
          nextBtn?.classList.toggle('hidden', onboardingStep === 3);
          finBtn?.classList.toggle('hidden', onboardingStep !== 3);

          if (onboardingStep === 1) {
            if (stepTitle) stepTitle.textContent = 'เลือก 3–6 เรื่องที่คุณอยากดูแล';
            const picker = document.getElementById('onboardingHabitPicker');
            if (picker) {
              picker.innerHTML = ONBOARDING_CATALOG.map((item) => {
                const selected = onboardingDraftTrackers.some((t) => t.id === item.id);
                return `
                  <button type="button" data-onboard-toggle="${item.id}" class="p-3 rounded-2xl border text-left transition flex items-center justify-between gap-2 ${selected ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40' : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'}">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="text-xl">${item.icon}</span>
                      <div class="min-w-0">
                        <p class="text-xs font-bold truncate">${item.name}</p>
                        <p class="text-[10px] font-mono text-zinc-500">${item.target} ${item.unit}/วัน</p>
                      </div>
                    </div>
                    <span class="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${selected ? 'bg-indigo-600 text-white' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-500'}">${selected ? '✓' : '+'}</span>
                  </button>
                `;
              }).join('');
            }
          } else if (onboardingStep === 2) {
            if (stepTitle) stepTitle.textContent = 'ปรับเป้าหมายต่อวัน & ความถี่ต่อสัปดาห์';
            const list = document.getElementById('onboardingTargetsList');
            if (list) {
              list.innerHTML = onboardingDraftTrackers.map((tr) => `
                <div class="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-700/80 flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-[130px]">
                    <span class="text-lg">${tr.icon}</span>
                    <span class="text-xs font-bold">${tr.name}</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <input type="number" data-onboard-target="${tr.id}" value="${tr.target}" min="1" step="${tr.step || 1}" class="w-16 text-xs font-mono text-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1" />
                    <span class="text-[11px] text-zinc-500">${tr.unit}</span>
                    <select data-onboard-weekly="${tr.id}" class="text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1">
                      ${[7, 6, 5, 4, 3, 2, 1].map((d) => `<option value="${d}" ${clampWeeklyGoal(tr.weeklyGoal ?? 7) === d ? 'selected' : ''}>${d === 7 ? 'ทุกวัน (7)' : `${d} วัน/สัปดาห์`}</option>`).join('')}
                    </select>
                  </div>
                </div>
              `).join('');
            }
          } else {
            if (stepTitle) stepTitle.textContent = 'พร้อมเริ่มต้นใช้งานแล้ว';
            const summary = document.getElementById('onboardingSummaryText');
            if (summary) {
              summary.textContent = `คุณเลือก ${onboardingDraftTrackers.length} หัวข้อหลัก (${onboardingDraftTrackers.map((t) => t.icon + ' ' + t.name).join(' · ')})`;
            }
          }
        }

        function openOnboardingModal() {
          onboardingStep = 1;
          onboardingDraftTrackers = state.trackers.map((t) => ({ ...t, weeklyGoal: clampWeeklyGoal(t.weeklyGoal ?? 7) }));
          renderOnboardingStep();
          modalOnboarding?.classList.remove('hidden');
          modalOnboarding?.classList.add('flex');
        }
        function closeOnboardingModal() {
          modalOnboarding?.classList.add('hidden');
          modalOnboarding?.classList.remove('flex');
        }
        document.getElementById('btnStartOnboarding')?.addEventListener('click', openOnboardingModal);
        document.getElementById('btnCloseOnboardingModal')?.addEventListener('click', closeOnboardingModal);
        document.getElementById('btnOnboardingPrev')?.addEventListener('click', () => {
          if (onboardingStep > 1) {
            onboardingStep--;
            renderOnboardingStep();
          }
        });
        document.getElementById('btnOnboardingNext')?.addEventListener('click', () => {
          if (onboardingStep === 1 && onboardingDraftTrackers.length === 0) {
            showToast('กรุณาเลือกอย่างน้อย 1 หัวข้อที่ต้องการติดตาม', 'error');
            return;
          }
          if (onboardingStep < 3) {
            onboardingStep++;
            renderOnboardingStep();
          }
        });
        document.getElementById('btnOnboardingFinish')?.addEventListener('click', () => {
          if (onboardingDraftTrackers.length > 0) {
            state.trackers = onboardingDraftTrackers.map((t) => ({
              ...t,
              target: Math.max(0.5, Number(t.target) || 1),
              weeklyGoal: clampWeeklyGoal(t.weeklyGoal ?? 7)
            }));
          }
          state.onboardingDone = true;
          saveState(false, { syncRoot: true });
          closeOnboardingModal();
          renderAll();
          showToast('🎯 ตั้งค่าเป้าหมายเรียบร้อย! เริ่มเช็คอินวันแรกได้เลย', 'success');
        });

        // Mobile Quick-Add Floating Action Button (FAB)
        const fabMenu = document.getElementById('mobileFabMenu');
        const fabMainBtn = document.getElementById('btnMobileFabMain');
        function setFabOpen(open) {
          if (!fabMenu || !fabMainBtn) return;
          fabMenu.classList.toggle('hidden', !open);
          fabMenu.classList.toggle('flex', open);
          fabMainBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
          fabMainBtn.textContent = open ? '✕' : '＋';
        }
        fabMainBtn?.addEventListener('click', () => {
          const isOpen = fabMainBtn.getAttribute('aria-expanded') === 'true';
          setFabOpen(!isOpen);
        });
        document.getElementById('btnFabMood')?.addEventListener('click', () => {
          setFabOpen(false);
          switchView('mood');
        });
        document.getElementById('btnFabTask')?.addEventListener('click', () => {
          setFabOpen(false);
          openTaskModal(state.selectedDate, 'once');
        });
        document.getElementById('btnFabPhoto')?.addEventListener('click', () => {
          setFabOpen(false);
          switchView('today');
          if (state.sectionPrefs?.hubPhotosCollapsed) {
            state.sectionPrefs.hubPhotosCollapsed = false;
            applySectionCollapsePrefs();
          }
          document.getElementById('dailyPhotoSection')?.scrollIntoView({ behavior: 'smooth' });
          setTimeout(() => document.getElementById('inputPhotoUpload')?.click(), 200);
        });
        document.getElementById('btnFabRestDay')?.addEventListener('click', () => {
          setFabOpen(false);
          toggleRestDayForSelectedDate();
        });

        // Modal 1: Custom Tracker Builder
        const modalTracker = document.getElementById('modalTrackerBuilder');
        function openTrackerModal(editTrackerId = '') {
          const editInput = document.getElementById('inputTrackerEditId');
          const titleEl = document.getElementById('modalTrackerTitle');
          const weeklySelect = document.getElementById('selectTrackerWeeklyGoal');
          if (editTrackerId) {
            const tr = state.trackers.find(t => t.id === editTrackerId);
            if (tr) {
              editInput.value = tr.id;
              titleEl.textContent = `แก้ไขหัวข้อ: ${tr.name}`;
              document.getElementById('inputTrackerName').value = tr.name;
              document.getElementById('inputTrackerIcon').value = tr.icon;
              document.getElementById('inputTrackerUnit').value = tr.unit;
              document.getElementById('inputTrackerTarget').value = tr.target;
              document.getElementById('inputTrackerStep').value = tr.step || 1;
              if (weeklySelect) weeklySelect.value = String(clampWeeklyGoal(tr.weeklyGoal ?? 7));
              state.selectedColorModal = tr.color || 'emerald';
            }
          } else {
            editInput.value = '';
            titleEl.textContent = 'สร้างหัวข้อแทร็กชีวิตใหม่';
            document.getElementById('formCustomTracker').reset();
            if (weeklySelect) weeklySelect.value = '7';
            state.selectedColorModal = 'emerald';
          }
          modalTracker.classList.remove('hidden');
          modalTracker.classList.add('flex');
        }
        function closeTrackerModal() {
          modalTracker.classList.add('hidden');
          modalTracker.classList.remove('flex');
        }
        document.getElementById('btnQuickNewTracker')?.addEventListener('click', () => openTrackerModal(''));
        document.getElementById('btnAddTrackerFromHub')?.addEventListener('click', () => openTrackerModal(''));
        document.getElementById('btnCreateTrackerModalOpen')?.addEventListener('click', () => openTrackerModal(''));
        document.getElementById('btnCloseTrackerModal')?.addEventListener('click', closeTrackerModal);
        document.getElementById('btnCancelTrackerModal')?.addEventListener('click', closeTrackerModal);

        // Color picker inside Tracker Modal
        document.querySelectorAll('#trackerColorPicker .color-choice').forEach(btn => {
          btn.addEventListener('click', () => {
            state.selectedColorModal = btn.getAttribute('data-color');
            document.querySelectorAll('#trackerColorPicker .color-choice').forEach(b => {
              b.classList.remove('ring-2', 'ring-offset-2', 'ring-zinc-900', 'dark:ring-white');
            });
            btn.classList.add('ring-2', 'ring-offset-2', 'ring-zinc-900', 'dark:ring-white');
          });
        });

        document.getElementById('formCustomTracker').addEventListener('submit', e => {
          e.preventDefault();
          const editId = document.getElementById('inputTrackerEditId').value;
          const name = document.getElementById('inputTrackerName').value.trim();
          const icon = document.getElementById('inputTrackerIcon').value.trim() || '🌱';
          const unit = document.getElementById('inputTrackerUnit').value.trim() || 'ครั้ง';
          const target = Number(document.getElementById('inputTrackerTarget').value) || 1;
          const step = Number(document.getElementById('inputTrackerStep').value) || 1;
          const weeklyGoal = clampWeeklyGoal(document.getElementById('selectTrackerWeeklyGoal')?.value ?? 7);
          const color = state.selectedColorModal || 'emerald';

          if (editId) {
            const tr = state.trackers.find(t => t.id === editId);
            if (tr) {
              tr.name = name;
              tr.icon = icon;
              tr.unit = unit;
              tr.target = target;
              tr.step = step;
              tr.weeklyGoal = weeklyGoal;
              tr.color = color;
            }
            showToast(`อัปเดตหัวข้อ "${name}" เรียบร้อยแล้ว`);
          } else {
            const newId = 'trk_' + Date.now();
            state.trackers.push({ id: newId, name, icon, unit, target, step, weeklyGoal, color });
            showToast(`เพิ่มหัวข้อ "${name}" พร้อมสร้างตาราง Heatmap แล้ว`);
          }
          saveState(false, { syncRoot: true });
          closeTrackerModal();
          renderAll();
        });

        // Quick Add Todo in Daily Hub
        document.getElementById('formQuickTodoHub').addEventListener('submit', e => {
          e.preventDefault();
          const title = document.getElementById('inputQuickTodoTitle').value.trim();
          if (!title) return;
          const priority = Number(document.getElementById('selectQuickTodoPriority').value) || 3;
          const time = document.getElementById('inputQuickTodoTime').value || '09:00';
          const category = document.getElementById('selectQuickTodoCategory').value || 'personal';
          const recurrence = document.getElementById('selectQuickTodoRecurrence').value || 'once';

          if (recurrence === 'once') {
            state.todos.push({
              id: 'td_' + Date.now(),
              title,
              priority,
              category,
              time,
              duration: 30,
              date: state.selectedDate,
              completed: false
            });
            showToast(`เพิ่มงาน "${title}" (P${priority}) แล้ว`);
          } else {
            state.routines.push({
              id: 'rt_' + Date.now(),
              title,
              priority: recurrence === 'yearly' ? 1 : priority,
              category: recurrence === 'yearly' ? 'anniversary' : category,
              time,
              duration: 30,
              recurrence,
              anchorDate: state.selectedDate,
              monthDay: state.selectedDate.slice(5, 10),
              completedDates: {}
            });
            showToast(recurrence === 'yearly' ? `บันทึกวันสำคัญประจำปี "${title}" (${formatShortDayMonth(state.selectedDate)} ของทุกปี) แล้ว!` : `เพิ่มกิจวัตรซ้ำ "${title}" เรียบร้อยแล้ว`);
          }
          document.getElementById('inputQuickTodoTitle').value = '';
          saveState();
          renderAll();
        });

        // Day Todo Filters (All vs Pending)
        document.getElementById('btnFilterDayTodosAll').addEventListener('click', () => {
          state.dayTodoFilter = 'all';
          document.getElementById('btnFilterDayTodosAll').className = 'px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-900 text-white dark:bg-white dark:text-zinc-900';
          document.getElementById('btnFilterDayTodosPending').className = 'px-2.5 py-1 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-400';
          renderHubTodos();
        });
        document.getElementById('btnFilterDayTodosPending').addEventListener('click', () => {
          state.dayTodoFilter = 'pending';
          document.getElementById('btnFilterDayTodosPending').className = 'px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-900 text-white dark:bg-white dark:text-zinc-900';
          document.getElementById('btnFilterDayTodosAll').className = 'px-2.5 py-1 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-400';
          renderHubTodos();
        });

        // Modal 2: Task / Routine Builder Modal (Supports Create & Edit)
        const modalTask = document.getElementById('modalTaskBuilder');
        function openTaskModal(defaultDate = state.selectedDate, defaultRecurrence = 'once', editTaskObj = null) {
          const editIdInput = document.getElementById('inputModalTaskEditId');
          const editIsRoutineInput = document.getElementById('inputModalTaskEditIsRoutine');
          if (editTaskObj) {
            editIdInput.value = editTaskObj.id;
            editIsRoutineInput.value = editTaskObj.isRoutine ? 'true' : 'false';
            document.getElementById('inputModalTaskTitle').value = editTaskObj.title || '';
            document.getElementById('selectModalTaskPriority').value = String(editTaskObj.priority || 3);
            document.getElementById('selectModalTaskCategory').value = editTaskObj.category || 'work';
            document.getElementById('inputModalTaskTime').value = editTaskObj.time || '10:00';
            document.getElementById('inputModalTaskDuration').value = editTaskObj.duration || 45;
            document.getElementById('selectModalTaskRecurrence').value = editTaskObj.isRoutine ? (editTaskObj.recurrence || 'daily') : 'once';
            document.getElementById('inputModalTaskDate').value = editTaskObj.date || editTaskObj.anchorDate || state.selectedDate;
          } else {
            editIdInput.value = '';
            editIsRoutineInput.value = 'false';
            document.getElementById('formModalTask').reset();
            document.getElementById('inputModalTaskDate').value = defaultDate;
            document.getElementById('selectModalTaskRecurrence').value = defaultRecurrence;
          }
          modalTask.classList.remove('hidden');
          modalTask.classList.add('flex');
        }
        function closeTaskModal() {
          modalTask.classList.add('hidden');
          modalTask.classList.remove('flex');
        }
        document.getElementById('btnQuickAddTask')?.addEventListener('click', () => openTaskModal(state.selectedDate, 'once'));
        document.getElementById('btnOpenNewTaskModal')?.addEventListener('click', () => openTaskModal(state.selectedDate, 'once'));
        document.getElementById('btnCloseTaskModal')?.addEventListener('click', closeTaskModal);
        document.getElementById('btnCancelTaskModal')?.addEventListener('click', closeTaskModal);

        document.getElementById('formModalTask').addEventListener('submit', e => {
          e.preventDefault();
          const editId = document.getElementById('inputModalTaskEditId').value;
          const wasRoutine = document.getElementById('inputModalTaskEditIsRoutine').value === 'true';
          const title = document.getElementById('inputModalTaskTitle').value.trim();
          if (!title) return;
          const priority = Number(document.getElementById('selectModalTaskPriority').value) || 3;
          const category = document.getElementById('selectModalTaskCategory').value || 'work';
          const time = document.getElementById('inputModalTaskTime').value || '10:00';
          const duration = Number(document.getElementById('inputModalTaskDuration').value) || 45;
          const recurrence = document.getElementById('selectModalTaskRecurrence').value || 'once';
          const date = document.getElementById('inputModalTaskDate').value || state.selectedDate;

          // If editing an existing item, remove old entry first
          if (editId) {
            if (wasRoutine) {
              state.routines = state.routines.filter(r => r.id !== editId);
            } else {
              state.todos = state.todos.filter(t => t.id !== editId);
            }
          }

          if (recurrence === 'once') {
            state.todos.push({
              id: editId || ('td_' + Date.now()),
              title,
              priority,
              category,
              time,
              duration,
              date,
              completed: false
            });
            showToast(editId ? `อัปเดตงาน "${title}" เรียบร้อยแล้ว` : `บันทึกงาน "${title}" ลงวันที่ ${date} แล้ว`);
          } else {
            state.routines.push({
              id: editId || ('rt_' + Date.now()),
              title,
              priority: recurrence === 'yearly' ? 1 : priority,
              category: recurrence === 'yearly' ? 'anniversary' : category,
              time,
              duration,
              recurrence,
              anchorDate: date,
              monthDay: date.slice(5, 10),
              completedDates: {}
            });
            showToast(recurrence === 'yearly' ? `บันทึกวันสำคัญประจำปี "${title}" แล้ว!` : `บันทึกกิจวัตร "${title}" เรียบร้อยแล้ว`);
          }
          document.getElementById('formModalTask').reset();
          saveState();
          closeTaskModal();
          renderAll();
        });

        // Heatmap range change
        document.getElementById('selectHeatmapRange').addEventListener('change', renderFullHabitHeatmaps);

        // Mood Atlas interactions
        document.querySelectorAll('.qfilter-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            state.moodQuadrantFilter = btn.getAttribute('data-qfilter');
            renderMoodAtlasView();
          });
        });
        document.getElementById('inputSearchEmotion').addEventListener('input', renderMoodAtlasView);

        document.querySelectorAll('.ctx-tag').forEach(btn => {
          btn.addEventListener('click', () => {
            const ctx = btn.getAttribute('data-ctx');
            if (state.selectedMoodContexts.includes(ctx)) {
              state.selectedMoodContexts = state.selectedMoodContexts.filter(c => c !== ctx);
            } else {
              state.selectedMoodContexts.push(ctx);
            }
            renderMoodAtlasView();
          });
        });

        document.getElementById('btnCommitMoodLog').addEventListener('click', () => {
          const dStr = state.selectedDate;
          if (!state.moods[dStr]) state.moods[dStr] = [];
          const note = document.getElementById('inputMoodNote').value.trim();
          const nowTime = new Date().toTimeString().slice(0, 5);
          const emoId = state.selectedEmotionDraft || 'inspired';
          const emo = EMOTION_BY_ID[emoId] || EMOTION_BY_ID.inspired;
          state.moods[dStr].push({
            id: 'md_' + Date.now(),
            emotionId: emoId,
            emoId,
            quadrant: emo.quadrant,
            note: note || 'เช็คอินความรู้สึกประจำวัน',
            contexts: [...state.selectedMoodContexts],
            time: nowTime
          });
          document.getElementById('inputMoodNote').value = '';
          saveState(false, { dirtyDate: dStr, syncRoot: false });
          renderAll();
          showToast(`บันทึกอารมณ์ "${emo.emoji} ${emo.th}" ลงวันที่ ${dStr} แล้ว!`);
        });

        // Todo view sub-tabs & filters
        document.querySelectorAll('.todotab-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            state.todoSubTab = btn.getAttribute('data-todotab');
            renderTodosView();
          });
        });
        document.getElementById('filterTodoCategory').addEventListener('change', renderTodosView);
        document.getElementById('filterTodoPriority').addEventListener('change', renderTodosView);

        // Calendar mode & navigation
        document.querySelectorAll('.calmode-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            state.calendarMode = btn.getAttribute('data-calmode');
            renderCalendarView();
          });
        });
        ['chkCalLayerMood', 'chkCalLayerTodos', 'chkCalLayerRoutines', 'chkCalLayerHabits', 'chkCalLayerPhotos'].forEach(id => {
          document.getElementById(id).addEventListener('change', renderCalendarView);
        });
        document.getElementById('btnCalPrev').addEventListener('click', () => {
          const step = state.calendarMode === 'month' ? -30 : state.calendarMode === 'week' ? -7 : -1;
          state.calendarFocusDate = addDaysISO(state.calendarFocusDate || state.selectedDate, step);
          if (state.calendarMode === 'day') state.selectedDate = state.calendarFocusDate;
          renderAll();
        });
        document.getElementById('btnCalNext').addEventListener('click', () => {
          const step = state.calendarMode === 'month' ? 30 : state.calendarMode === 'week' ? 7 : 1;
          state.calendarFocusDate = addDaysISO(state.calendarFocusDate || state.selectedDate, step);
          if (state.calendarMode === 'day') state.selectedDate = state.calendarFocusDate;
          renderAll();
        });
        document.getElementById('btnCalToday').addEventListener('click', () => {
          state.calendarFocusDate = TODAY_ISO;
          state.selectedDate = TODAY_ISO;
          renderAll();
        });

        // Analytics metric & chart type selectors
        document.getElementById('selectChartMetric').addEventListener('change', renderAnalyticsCharts);
        document.getElementById('selectSpiderChartType').addEventListener('change', renderAnalyticsCharts);
        document.getElementById('selectTrendChartType').addEventListener('change', renderAnalyticsCharts);
        document.getElementById('selectHabitChartType').addEventListener('change', renderAnalyticsCharts);
        document.getElementById('selectMoodChartType').addEventListener('change', renderAnalyticsCharts);
        document.getElementById('selectTodoChartType').addEventListener('change', renderAnalyticsCharts);

        // Analytics Custom Date Range Presets & Custom Picker
        document.querySelectorAll('.analytics-preset-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const preset = btn.getAttribute('data-analytics-preset');
            state.analyticsPreset = preset;
            if (preset === 'this_month') {
              const dt = parseDateISO(state.selectedDate || TODAY_ISO);
              const firstOfMonth = new Date(dt.getFullYear(), dt.getMonth(), 1);
              state.analyticsStartDate = formatDateISO(firstOfMonth);
              state.analyticsEndDate = TODAY_ISO;
            } else {
              const daysCount = Number(preset) || 14;
              state.analyticsEndDate = state.selectedDate || TODAY_ISO;
              state.analyticsStartDate = addDaysISO(state.analyticsEndDate, -(daysCount - 1));
            }
            saveState(true);
            renderAnalyticsCharts();
          });
        });

        document.getElementById('btnApplyCustomRange').addEventListener('click', () => {
          const sVal = document.getElementById('inputAnalyticsStartDate').value;
          const eVal = document.getElementById('inputAnalyticsEndDate').value;
          if (sVal && eVal) {
            state.analyticsStartDate = sVal <= eVal ? sVal : eVal;
            state.analyticsEndDate = sVal <= eVal ? eVal : sVal;
            state.analyticsPreset = 'custom';
            saveState(true);
            renderAnalyticsCharts();
            showToast(`อัปเดตกราฟเป็นช่วง ${state.analyticsStartDate} ถึง ${state.analyticsEndDate}`);
          }
        });

        // Quick Day Jump Pills (วันนี้, เมื่อวาน, 2 วันก่อน)
        document.querySelectorAll('[data-quickday]').forEach(btn => {
          btn.addEventListener('click', () => {
            const offset = Number(btn.getAttribute('data-quickday') || 0);
            const targetDate = addDaysISO(TODAY_ISO, offset);
            selectDateAndInspect(targetDate, false);
            showToast(`สลับไปยังวันที่ ${targetDate}`);
          });
        });

        // Daily Reflection & Bio-Factors Save
        document.querySelectorAll('.biofactor-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const factor = btn.getAttribute('data-biofactor');
            const dStr = state.selectedDate;
            if (!state.reflections) state.reflections = {};
            if (!state.reflections[dStr]) state.reflections[dStr] = { win: '', gratitude: '', factors: [] };
            const list = state.reflections[dStr].factors || [];
            if (list.includes(factor)) {
              state.reflections[dStr].factors = list.filter(f => f !== factor);
            } else {
              state.reflections[dStr].factors = [...list, factor];
            }
            saveState(false, { dirtyDate: dStr, syncRoot: false });
            renderDailyReflectionCard();
          });
        });

        document.getElementById('btnSaveDailyReflection').addEventListener('click', () => {
          const dStr = state.selectedDate;
          if (!state.reflections) state.reflections = {};
          const existingFactors = (state.reflections[dStr] && state.reflections[dStr].factors) ? state.reflections[dStr].factors : [];
          state.reflections[dStr] = {
            win: document.getElementById('inputDailyWin').value.trim(),
            gratitude: document.getElementById('inputDailyGratitude').value.trim(),
            factors: existingFactors,
            tags: existingFactors
          };
          saveState(false, { dirtyDate: dStr, syncRoot: false });
          showToast(`บันทึกปัจจัยแวดล้อม & บันทึกของวันที่ ${dStr} เรียบร้อยแล้ว`);
        });

        // Preset Tracker Library Modal
        const modalPreset = document.getElementById('modalPresetLibrary');
        function openPresetModal() {
          renderPresetLibraryModal();
          modalPreset.classList.remove('hidden');
          modalPreset.classList.add('flex');
        }
        function closePresetModal() {
          modalPreset.classList.add('hidden');
          modalPreset.classList.remove('flex');
        }
        document.getElementById('btnOpenPresetLibrary')?.addEventListener('click', openPresetModal);
        document.getElementById('btnClosePresetLibrary')?.addEventListener('click', closePresetModal);
        document.getElementById('btnClosePresetLibraryBottom')?.addEventListener('click', closePresetModal);

        // Photo Memories Upload, Paste, Drag-and-Drop & Lightbox
        const photoInput = document.getElementById('inputPhotoUpload');
        document.getElementById('btnTriggerPhotoUpload')?.addEventListener('click', () => photoInput.click());
        document.getElementById('btnQuickAddPhoto')?.addEventListener('click', () => {
          switchView('today');
          document.getElementById('dailyPhotoSection')?.scrollIntoView({ behavior: 'smooth' });
          setTimeout(() => photoInput.click(), 250);
        });

        photoInput.addEventListener('change', e => {
          if (e.target.files && e.target.files.length) {
            handleFilesUpload(e.target.files);
            e.target.value = '';
          }
        });

        // Drag and drop on dailyPhotoSection
        const photoSection = document.getElementById('dailyPhotoSection');
        photoSection.addEventListener('dragover', e => {
          e.preventDefault();
          photoSection.classList.add('ring-2', 'ring-emerald-500');
        });
        photoSection.addEventListener('dragleave', () => {
          photoSection.classList.remove('ring-2', 'ring-emerald-500');
        });
        photoSection.addEventListener('drop', e => {
          e.preventDefault();
          photoSection.classList.remove('ring-2', 'ring-emerald-500');
          if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
            handleFilesUpload(e.dataTransfer.files);
          }
        });

        // Clipboard Paste Image (Ctrl+V anywhere when not typing text)
        window.addEventListener('paste', e => {
          if (e.clipboardData && e.clipboardData.files && e.clipboardData.files.length > 0) {
            handleFilesUpload(e.clipboardData.files);
          }
        });

        // Lightbox Modal Controls
        const lightboxModal = document.getElementById('modalPhotoLightbox');
        function closePhotoLightbox() {
          lightboxModal.classList.add('hidden');
          lightboxModal.classList.remove('flex');
          activeLightboxPhotoId = null;
        }
        document.getElementById('btnClosePhotoLightbox').addEventListener('click', closePhotoLightbox);

        document.getElementById('btnSaveLightboxCaption').addEventListener('click', () => {
          const dStr = state.selectedDate;
          const list = (state.photos && state.photos[dStr]) || [];
          const found = list.find(p => p.id === activeLightboxPhotoId);
          if (found) {
            found.caption = document.getElementById('inputLightboxCaption').value.trim();
            saveState(false, { changedPhotos: [{ dateKey: dStr, photo: found }], photosChanged: true, syncRoot: false });
            renderDailyPhotoMemories();
            closePhotoLightbox();
            showToast('บันทึกคำบรรยายภาพเรียบร้อยแล้ว');
          }
        });

        // Safety Confirmation Modal Buttons
        document.getElementById('btnCancelConfirmModal').addEventListener('click', closeSafetyConfirm);
        document.getElementById('chkConfirmWipeUnderstand').addEventListener('change', e => {
          document.getElementById('btnExecuteConfirmModal').disabled = !e.target.checked;
        });
        document.getElementById('btnExecuteConfirmModal').addEventListener('click', () => {
          if (typeof pendingConfirmCallback === 'function') {
            const fn = pendingConfirmCallback;
            closeSafetyConfirm();
            fn();
          } else {
            closeSafetyConfirm();
          }
        });

        // Close any open modal when pressing Escape
        window.addEventListener('keydown', e => {
          if (e.key === 'Escape') {
            closeSafetyConfirm();
            closeWeeklyReviewModal();
            closeOnboardingModal();
          }
        });

        document.getElementById('btnDeleteLightboxPhoto').addEventListener('click', () => {
          const dStr = state.selectedDate;
          if (state.photos && state.photos[dStr] && activeLightboxPhotoId) {
            const targetId = activeLightboxPhotoId;
            openSafetyConfirm({
              title: 'ยืนยันการลบรูปภาพนี้?',
              message: `รูปภาพนี้จะถูกลบออกจากอัลบั้มของวันที่ ${dStr}`,
              confirmText: 'ลบรูปภาพ',
              requireCheckbox: false,
              onConfirm: () => {
                saveUndoSnapshot();
                state.photos[dStr] = state.photos[dStr].filter(p => p.id !== targetId);
                saveState(false, { deletedPhotoId: targetId, photosChanged: true, syncRoot: false });
                renderDailyPhotoMemories();
                closePhotoLightbox();
                showToast('ลบรูปภาพเรียบร้อยแล้ว', 'info', true);
              }
            });
          }
        });

        // Clear All Data to Zero Button (Safely inside Account/Settings Danger Zone + 2-step checkbox confirmation + Undo)
        document.getElementById('btnClearAllData')?.addEventListener('click', () => {
          closeAuthModal();
          openSafetyConfirm({
            title: 'ต้องการล้างข้อมูลทั้งหมดเป็นศูนย์ใช่หรือไม่?',
            message: 'ข้อมูลแทร็กเกอร์ อารมณ์ รายการสิ่งที่ต้องทำ และรูปภาพทั้งหมดจะถูกรีเซ็ตใหม่เพื่อเริ่มต้นจากศูนย์ ป้องกันการเผลอกดโดนโดยไม่ตั้งใจ กรุณาติ๊กยืนยันด้านล่างก่อนกดล้างข้อมูลครับ',
            confirmText: 'ยืนยันล้างข้อมูลทั้งหมด',
            requireCheckbox: true,
            onConfirm: () => {
              saveUndoSnapshot();
              if (isDemoMode) {
                isDemoMode = false;
                realStateSnapshot = null;
              }
              state = buildDefaultState();
              saveState(false, { fullSync: true, photosChanged: true });
              renderAll();
              showToast('รีเซ็ตข้อมูลทั้งหมดเป็นศูนย์เรียบร้อยแล้ว', 'info', true);
            }
          });
        });

        // Delegated Clicks for Dynamic Elements (Trackers, Heatmaps, Emotions, Tasks, Collapsible Sections, Onboarding)
        document.body.addEventListener('click', e => {
          const toggleSecBtn = e.target.closest('[data-toggle-section]');
          if (toggleSecBtn) {
            const key = toggleSecBtn.getAttribute('data-toggle-section');
            if (!state.sectionPrefs) state.sectionPrefs = {};
            state.sectionPrefs[key] = !state.sectionPrefs[key];
            applySectionCollapsePrefs();
            saveState(false, { syncRoot: true });
            return;
          }

          if (e.target.closest('[data-open-weekly-review]')) {
            openWeeklyReviewModal();
            return;
          }

          const onboardToggle = e.target.closest('[data-onboard-toggle]');
          if (onboardToggle) {
            const tid = onboardToggle.getAttribute('data-onboard-toggle');
            const exists = onboardingDraftTrackers.some((t) => t.id === tid);
            if (exists) {
              onboardingDraftTrackers = onboardingDraftTrackers.filter((t) => t.id !== tid);
            } else {
              const found = ONBOARDING_CATALOG.find((item) => item.id === tid);
              if (found) onboardingDraftTrackers.push({ ...found });
            }
            renderOnboardingStep();
            return;
          }

          const jumpBtn = e.target.closest('[data-jumpdate]');
          if (jumpBtn) {
            const targetDate = jumpBtn.getAttribute('data-jumpdate');
            selectDateAndInspect(targetDate, false);
            showToast(`เลือกดูข้อมูลวันที่ ${targetDate}`);
            return;
          }

          const jumpHubBtn = e.target.closest('[data-jumpdate-hub]');
          if (jumpHubBtn) {
            const targetDate = jumpHubBtn.getAttribute('data-jumpdate-hub');
            selectDateAndInspect(targetDate, true);
            showToast(`เปิดดูรายละเอียดของวันที่ ${targetDate}`);
            return;
          }

          const hitBtn = e.target.closest('[data-trk-hit]');
          if (hitBtn) {
            const trId = hitBtn.getAttribute('data-trk-hit');
            const tr = state.trackers.find(t => t.id === trId);
            if (tr) {
              if (!state.logs[state.selectedDate]) state.logs[state.selectedDate] = {};
              const cur = Number(state.logs[state.selectedDate][trId] || 0);
              state.logs[state.selectedDate][trId] = cur >= tr.target ? 0 : tr.target;
              saveState(false, { dirtyDate: state.selectedDate, syncRoot: false });
              renderTodayHubFast();
              if (state.logs[state.selectedDate][trId] >= tr.target) {
                showToast(`🎉 ทำเป้าหมาย "${tr.name}" ครบ ${tr.target} ${tr.unit} แล้ว!`);
              }
            }
            return;
          }

          const editTaskBtn = e.target.closest('[data-edit-task]');
          if (editTaskBtn) {
            const tId = editTaskBtn.getAttribute('data-edit-task');
            const isRt = editTaskBtn.getAttribute('data-is-routine') === 'true';
            const found = isRt
              ? state.routines.find(r => r.id === tId)
              : state.todos.find(t => t.id === tId);
            if (found) {
              openTaskModal(state.selectedDate, isRt ? found.recurrence : 'once', { ...found, isRoutine: isRt });
            }
            return;
          }

          const incBtn = e.target.closest('[data-trk-inc]');
          if (incBtn) {
            const trId = incBtn.getAttribute('data-trk-inc');
            const tr = state.trackers.find(t => t.id === trId);
            if (tr) {
              if (!state.logs[state.selectedDate]) state.logs[state.selectedDate] = {};
              const cur = Number(state.logs[state.selectedDate][trId] || 0);
              state.logs[state.selectedDate][trId] = +(cur + (tr.step || 1)).toFixed(1);
              saveState(false, { dirtyDate: state.selectedDate, syncRoot: false });
              renderTodayHubFast();
            }
            return;
          }

          const decBtn = e.target.closest('[data-trk-dec]');
          if (decBtn) {
            const trId = decBtn.getAttribute('data-trk-dec');
            const tr = state.trackers.find(t => t.id === trId);
            if (tr) {
              if (!state.logs[state.selectedDate]) state.logs[state.selectedDate] = {};
              const cur = Number(state.logs[state.selectedDate][trId] || 0);
              state.logs[state.selectedDate][trId] = Math.max(0, +(cur - (tr.step || 1)).toFixed(1));
              saveState(false, { dirtyDate: state.selectedDate, syncRoot: false });
              renderTodayHubFast();
            }
            return;
          }

          const editTrkBtn = e.target.closest('[data-edit-tracker]');
          if (editTrkBtn) {
            openTrackerModal(editTrkBtn.getAttribute('data-edit-tracker'));
            return;
          }

          const delTrkBtn = e.target.closest('[data-del-tracker]');
          if (delTrkBtn) {
            const trId = delTrkBtn.getAttribute('data-del-tracker');
            if (state.trackers.length <= 1) {
              showToast('ต้องมีหัวข้อแทร็กอย่างน้อย 1 หัวข้อ', 'error');
              return;
            }
            const trObj = state.trackers.find(t => t.id === trId);
            const trName = trObj ? trObj.name : 'หัวข้อนี้';
            openSafetyConfirm({
              title: `ยืนยันการลบหัวข้อ "${trName}"?`,
              message: 'เมื่อลบแล้ว ตาราง Heatmap ของหัวข้อนี้จะถูกนำออกจากหน้าแสดงผล (สามารถกดเรียกคืนได้ทันทีหากกดผิด)',
              confirmText: 'ลบหัวข้อแทร็ก',
              requireCheckbox: false,
              onConfirm: () => {
                saveUndoSnapshot();
                state.trackers = state.trackers.filter(t => t.id !== trId);
                saveState();
                renderAll();
                showToast(`ลบหัวข้อ "${trName}" แล้ว`, 'info', true);
              }
            });
            return;
          }

          const pickEmotionBtn = e.target.closest('[data-pick-emotion]');
          if (pickEmotionBtn) {
            state.selectedEmotionDraft = pickEmotionBtn.getAttribute('data-pick-emotion');
            renderMoodAtlasView();
            return;
          }

          const toggleTaskBtn = e.target.closest('[data-toggle-task]');
          if (toggleTaskBtn) {
            const taskId = toggleTaskBtn.getAttribute('data-toggle-task');
            const isRoutine = toggleTaskBtn.getAttribute('data-is-routine') === 'true';
            const taskDate = toggleTaskBtn.getAttribute('data-task-date') || state.selectedDate;
            toggleTaskCompletion(taskId, isRoutine, taskDate);
            return;
          }

          const delTaskBtn = e.target.closest('[data-del-task]');
          if (delTaskBtn) {
            const taskId = delTaskBtn.getAttribute('data-del-task');
            const isRoutine = delTaskBtn.getAttribute('data-is-routine') === 'true';
            deleteTaskItem(taskId, isRoutine);
            return;
          }

          const addTaskDateBtn = e.target.closest('[data-add-task-date]');
          if (addTaskDateBtn) {
            openTaskModal(addTaskDateBtn.getAttribute('data-add-task-date'), 'once');
            return;
          }

          if (e.target.id === 'btnAddRoutineDirect') {
            openTaskModal(state.selectedDate, 'daily');
            return;
          }

          if (e.target.closest('#dropzoneEmptyPhoto') || e.target.closest('#btnAddMorePhotoTile')) {
            document.getElementById('inputPhotoUpload').click();
            return;
          }

          const delMoodBtn = e.target.closest('[data-del-mood-idx]');
          if (delMoodBtn) {
            e.stopPropagation();
            const mIdx = Number(delMoodBtn.getAttribute('data-del-mood-idx'));
            const mDate = delMoodBtn.getAttribute('data-del-mood-date') || state.selectedDate;
            if (state.moods && state.moods[mDate] && state.moods[mDate][mIdx] !== undefined) {
              saveUndoSnapshot();
              state.moods[mDate].splice(mIdx, 1);
              saveState();
              renderAll();
              showToast('ลบบันทึกอารมณ์รายการนี้แล้ว', 'info', true);
            }
            return;
          }

          const delPhotoBtn = e.target.closest('[data-del-photo]');
          if (delPhotoBtn) {
            e.stopPropagation();
            const pId = delPhotoBtn.getAttribute('data-del-photo');
            const dStr = state.selectedDate;
            openSafetyConfirm({
              title: 'ยืนยันการลบรูปภาพนี้?',
              message: `รูปภาพนี้จะถูกลบออกจากอัลบั้มของวันที่ ${dStr}`,
              confirmText: 'ลบรูปภาพ',
              requireCheckbox: false,
              onConfirm: () => {
                saveUndoSnapshot();
                if (state.photos && state.photos[dStr]) {
                  state.photos[dStr] = state.photos[dStr].filter(p => p.id !== pId);
                  saveState(false, { deletedPhotoId: pId, photosChanged: true, syncRoot: false });
                  renderDailyPhotoMemories();
                  showToast('ลบรูปภาพแล้ว', 'info', true);
                }
              }
            });
            return;
          }

          const openLbBtn = e.target.closest('[data-open-lightbox]');
          if (openLbBtn) {
            const pId = openLbBtn.getAttribute('data-open-lightbox');
            const dStr = state.selectedDate;
            const list = (state.photos && state.photos[dStr]) || [];
            const found = list.find(p => p.id === pId);
            if (found) {
              activeLightboxPhotoId = found.id;
              document.getElementById('lightboxDateBadge').textContent = `${dStr} · เวลา ${found.time || ''}`;
              document.getElementById('lightboxTitle').textContent = found.caption || 'ภาพความทรงจำประจำวัน';
              document.getElementById('lightboxImageEl').src = found.dataUrl;
              document.getElementById('inputLightboxCaption').value = found.caption || '';
              const lb = document.getElementById('modalPhotoLightbox');
              lb.classList.remove('hidden');
              lb.classList.add('flex');
            }
            return;
          }

          const presetBtn = e.target.closest('[data-add-preset]');
          if (presetBtn) {
            const presetId = presetBtn.getAttribute('data-add-preset');
            const found = CURATED_PRESET_TRACKERS.find(p => p.id === presetId);
            if (found && !state.trackers.some(t => t.id === found.id)) {
              state.trackers.push({
                id: found.id,
                name: found.name,
                icon: found.icon,
                unit: found.unit,
                target: found.target,
                step: found.step,
                weeklyGoal: 5,
                color: found.color
              });
              saveState(false, { syncRoot: true });
              renderAll();
              showToast(`เพิ่มหัวข้อ "${found.name}" เข้าตารางและ Spider Graph แล้ว!`);
            }
          }
        });

        // Direct numeric input change for trackers & onboarding step 2 controls
        document.body.addEventListener('change', e => {
          const onboardTarget = e.target.closest('[data-onboard-target]');
          if (onboardTarget) {
            const tid = onboardTarget.getAttribute('data-onboard-target');
            const tr = onboardingDraftTrackers.find((t) => t.id === tid);
            if (tr) tr.target = Math.max(0.5, Number(onboardTarget.value) || 1);
            return;
          }
          const onboardWeekly = e.target.closest('[data-onboard-weekly]');
          if (onboardWeekly) {
            const tid = onboardWeekly.getAttribute('data-onboard-weekly');
            const tr = onboardingDraftTrackers.find((t) => t.id === tid);
            if (tr) tr.weeklyGoal = clampWeeklyGoal(onboardWeekly.value);
            return;
          }
          const trkInput = e.target.closest('[data-trk-input]');
          if (trkInput) {
            const trId = trkInput.getAttribute('data-trk-input');
            const val = Math.max(0, Number(trkInput.value) || 0);
            if (!state.logs[state.selectedDate]) state.logs[state.selectedDate] = {};
            state.logs[state.selectedDate][trId] = val;
            saveState(false, { dirtyDate: state.selectedDate, syncRoot: false });
            renderTodayHubFast();
          }
        });

        // Modal 3: Firebase Auth & Settings Modal
        const modalAuth = document.getElementById('modalAuth');
        function openAuthModal() {
          modalAuth.classList.remove('hidden');
          modalAuth.classList.add('flex');
          updateAuthUI();
        }
        function closeAuthModal() {
          modalAuth.classList.add('hidden');
          modalAuth.classList.remove('flex');
        }
        document.getElementById('btnOpenAuthModal')?.addEventListener('click', openAuthModal);
        document.getElementById('btnOpenAuthMobile')?.addEventListener('click', openAuthModal);
        document.getElementById('btnCloseAuthModal')?.addEventListener('click', closeAuthModal);
        document.getElementById('btnForceSync')?.addEventListener('click', () => pullStateFromCloud(false));
        document.getElementById('btnCloudPullNow')?.addEventListener('click', () => pullStateFromCloud(false));
        document.getElementById('btnTryDemoFromAuth')?.addEventListener('click', () => {
          closeAuthModal();
          enterDemoMode();
        });

        // Google OAuth Sign-In Handler (Firebase Auth)
        document.getElementById('btnGoogleOAuth')?.addEventListener('click', async () => {
          const feedback = document.getElementById('authFeedbackMsg');
          if (feedback) {
            feedback.classList.remove('hidden');
            feedback.className = 'text-xs font-medium p-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300';
            feedback.textContent = 'กำลังเข้าสู่ระบบด้วยบัญชี Google...';
          }
          if (!cloudSync.isConfigured()) {
            if (feedback) {
              feedback.className = 'text-xs font-medium p-3 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300';
              feedback.textContent = 'ระบบกำลังรอการตั้งค่า Firebase Cloud (ระหว่างนี้ข้อมูลจะบันทึกไว้ในเครื่องอัตโนมัติ)';
            }
            return;
          }
          try {
            const user = await cloudSync.signInWithGoogle();
            currentUser = user;
            updateAuthUI();
            if (feedback) {
              feedback.className = 'text-xs font-medium p-3 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
              feedback.textContent = 'เข้าสู่ระบบสำเร็จ! กำลังซิงค์ข้อมูลจาก Firebase Cloud...';
            }
            await pullStateFromCloud(false);
            setTimeout(closeAuthModal, 700);
          } catch (err) {
            if (feedback) {
              feedback.className = 'text-xs font-medium p-3 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400';
              feedback.textContent = `ไม่สามารถเข้าสู่ระบบได้: ${err?.message || err}`;
            }
          }
        });

        document.getElementById('btnSignOut')?.addEventListener('click', async () => {
          if (unsubscribeCloudState) {
            unsubscribeCloudState();
            unsubscribeCloudState = null;
          }
          await cloudSync.signOutUser();
          currentUser = null;
          updateAuthUI();
          showToast('ออกจากระบบเรียบร้อยแล้ว', 'info');
        });

        // Backup button listener below

        // Built-in Focus / Pomodoro Timer Logic
        let focusTimerSeconds = 25 * 60;
        let focusTimerInitialMinutes = 25;
        let focusTimerInterval = null;

        function updateFocusTimerDisplay() {
          const mins = String(Math.floor(focusTimerSeconds / 60)).padStart(2, '0');
          const secs = String(focusTimerSeconds % 60).padStart(2, '0');
          const el = document.getElementById('focusTimerDisplay');
          if (el) el.textContent = `${mins}:${secs}`;
        }

        document.querySelectorAll('.timer-preset-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            if (focusTimerInterval) {
              clearInterval(focusTimerInterval);
              focusTimerInterval = null;
              document.getElementById('btnToggleFocusTimer').textContent = 'เริ่ม';
            }
            focusTimerInitialMinutes = Number(btn.getAttribute('data-timer-preset') || 25);
            focusTimerSeconds = focusTimerInitialMinutes * 60;
            document.querySelectorAll('.timer-preset-btn').forEach(b => {
              b.className = b === btn
                ? 'timer-preset-btn px-1.5 py-0.5 rounded text-[10px] font-mono bg-zinc-200 dark:bg-zinc-700 font-bold'
                : 'timer-preset-btn px-1.5 py-0.5 rounded text-[10px] font-mono text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800';
            });
            updateFocusTimerDisplay();
          });
        });

        document.getElementById('btnToggleFocusTimer').addEventListener('click', () => {
          const btn = document.getElementById('btnToggleFocusTimer');
          if (focusTimerInterval) {
            clearInterval(focusTimerInterval);
            focusTimerInterval = null;
            btn.textContent = 'ทำต่อ';
          } else {
            btn.textContent = 'หยุดพัก';
            focusTimerInterval = setInterval(() => {
              if (focusTimerSeconds > 0) {
                focusTimerSeconds--;
                updateFocusTimerDisplay();
              } else {
                clearInterval(focusTimerInterval);
                focusTimerInterval = null;
                btn.textContent = 'เริ่ม';
                // Automatically log completed focus minutes
                if (!state.logs[state.selectedDate]) state.logs[state.selectedDate] = {};
                const curFocus = Number(state.logs[state.selectedDate].mindfulness || 0);
                state.logs[state.selectedDate].mindfulness = curFocus + focusTimerInitialMinutes;
                saveState();
                renderAll();
                showToast(`🎉 โฟกัสครบ ${focusTimerInitialMinutes} นาที! บันทึกเข้าตารางวันนี้แล้ว`);
                focusTimerSeconds = focusTimerInitialMinutes * 60;
                updateFocusTimerDisplay();
              }
            }, 1000);
          }
        });

        document.getElementById('btnResetFocusTimer').addEventListener('click', () => {
          if (focusTimerInterval) {
            clearInterval(focusTimerInterval);
            focusTimerInterval = null;
          }
          document.getElementById('btnToggleFocusTimer').textContent = 'เริ่ม';
          focusTimerSeconds = focusTimerInitialMinutes * 60;
          updateFocusTimerDisplay();
        });

        document.getElementById('btnLogFocusMinutesNow').addEventListener('click', () => {
          const elapsedMins = Math.max(5, Math.round((focusTimerInitialMinutes * 60 - focusTimerSeconds) / 60) || focusTimerInitialMinutes);
          if (!state.logs[state.selectedDate]) state.logs[state.selectedDate] = {};
          const curFocus = Number(state.logs[state.selectedDate].mindfulness || 0);
          state.logs[state.selectedDate].mindfulness = curFocus + elapsedMins;
          saveState();
          renderAll();
          showToast(`+ บันทึกเวลาโฟกัส ${elapsedMins} นาทีเข้าตารางวันนี้แล้ว`);
        });

        // Import JSON Backup
        const importInput = document.getElementById('inputImportJsonBackup');
        document.getElementById('btnImportJsonBackup').addEventListener('click', () => importInput.click());
        importInput.addEventListener('change', e => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = ev => {
            try {
              const imported = JSON.parse(ev.target.result);
              if (imported && Array.isArray(imported.trackers)) {
                saveUndoSnapshot();
                state = { ...buildDefaultState(), ...imported };
                saveState();
                renderAll();
                showToast('นำเข้าไฟล์สำรองข้อมูลสำเร็จแล้ว!', 'success', true);
              } else {
                showToast('รูปแบบไฟล์สำรองไม่ถูกต้อง', 'error');
              }
            } catch (err) {
              showToast('ไม่สามารถอ่านไฟล์ JSON นี้ได้', 'error');
            }
          };
          reader.readAsText(file);
          e.target.value = '';
        });

        // Command Palette & Global Search (Ctrl+K / Cmd+K)
        const modalCmd = document.getElementById('modalCommandPalette');
        const inputCmd = document.getElementById('inputCommandSearch');
        const resultsCmd = document.getElementById('commandPaletteResults');

        function renderCommandPaletteResults(query = '') {
          const q = query.trim().toLowerCase();
          const items = [
            { icon: '📅', title: 'ไปที่หน้า ภาพรวมรายวัน', sub: 'ทางลัดเมนู', action: () => switchView('today') },
            { icon: '🟩', title: 'ไปที่หน้า แทร็กเกอร์ & Heatmap', sub: 'ทางลัดเมนู', action: () => switchView('habits') },
            { icon: '🎭', title: 'ไปที่หน้า บันทึกอารมณ์', sub: 'ทางลัดเมนู', action: () => switchView('mood') },
            { icon: '✅', title: 'ไปที่หน้า งาน & กิจวัตร', sub: 'ทางลัดเมนู', action: () => switchView('todos') },
            { icon: '🗓️', title: 'ไปที่หน้า ปฏิทิน', sub: 'ทางลัดเมนู', action: () => switchView('calendar') },
            { icon: '🕸️', title: 'ไปที่หน้า สถิติ & กราฟใยแมงมุม', sub: 'ทางลัดเมนู', action: () => switchView('analytics') },
            { icon: '🌗', title: 'สลับโหมดสี สว่าง / มืด', sub: 'การแสดงผล', action: toggleDarkMode },
            { icon: '📊', title: 'ส่งออกรายงานตาราง CSV', sub: 'ส่งออกข้อมูล', action: exportCsvReport }
          ];

          // Search user's tasks, routines, reflections, and photo captions
          state.todos.forEach(td => {
            items.push({
              icon: td.completed ? '☑️' : '📌',
              title: td.title,
              sub: `งานวันที่ ${td.date} · เวลา ${td.time}`,
              action: () => selectDateAndInspect(td.date, true)
            });
          });
          state.routines.forEach(rt => {
            items.push({
              icon: rt.recurrence === 'yearly' ? '🎂' : '🔁',
              title: rt.title,
              sub: rt.recurrence === 'yearly' ? `วันสำคัญประจำปี (${rt.monthDay})` : `กิจวัตรซ้ำ · เวลา ${rt.time}`,
              action: () => { switchView('todos'); state.todoSubTab = 'routines'; renderTodosView(); }
            });
          });
          Object.entries(state.reflections || {}).forEach(([dStr, ref]) => {
            if (ref.win || ref.gratitude) {
              items.push({
                icon: '📝',
                title: `${ref.win || ''} ${ref.gratitude || ''}`.trim(),
                sub: `บันทึกประจำวันที่ ${dStr}`,
                action: () => selectDateAndInspect(dStr, true)
              });
            }
          });

          const filtered = items.filter(it => !q || it.title.toLowerCase().includes(q) || it.sub.toLowerCase().includes(q)).slice(0, 12);
          resultsCmd.innerHTML = filtered.map((it, idx) => `
            <button type="button" data-cmd-idx="${idx}" class="w-full p-2.5 rounded-2xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-3 text-left transition">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-8 h-8 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-sm shrink-0">${it.icon}</span>
                <span class="text-xs font-semibold truncate">${it.title}</span>
              </div>
              <span class="text-[10px] font-mono text-zinc-400 shrink-0">${it.sub}</span>
            </button>
          `).join('') || '<p class="text-xs text-zinc-400 py-6 text-center">ไม่พบรายการที่ค้นหา</p>';

          resultsCmd.querySelectorAll('[data-cmd-idx]').forEach(btn => {
            btn.addEventListener('click', () => {
              const item = filtered[Number(btn.getAttribute('data-cmd-idx'))];
              closeCommandPalette();
              if (item && item.action) item.action();
            });
          });
        }

        function openCommandPalette() {
          modalCmd.classList.remove('hidden');
          modalCmd.classList.add('flex');
          inputCmd.value = '';
          renderCommandPaletteResults('');
          setTimeout(() => inputCmd.focus(), 50);
        }

        function closeCommandPalette() {
          modalCmd.classList.add('hidden');
          modalCmd.classList.remove('flex');
        }

        document.getElementById('btnOpenCommandPalette').addEventListener('click', openCommandPalette);
        const btnCmdMob = document.getElementById('btnOpenCommandMobile');
        if (btnCmdMob) btnCmdMob.addEventListener('click', openCommandPalette);

        // Backdrop click-to-close on all modals
        ['modalTrackerBuilder', 'modalTaskBuilder', 'modalAuth', 'modalPresetLibrary', 'modalPhotoLightbox', 'modalConfirmAction', 'modalInstallApp', 'modalCommandPalette'].forEach(mId => {
          const mEl = document.getElementById(mId);
          if (mEl) {
            mEl.addEventListener('click', ev => {
              if (ev.target === mEl) {
                mEl.classList.add('hidden');
                mEl.classList.remove('flex');
              }
            });
          }
        });
        document.getElementById('btnCloseCommandPalette').addEventListener('click', closeCommandPalette);
        inputCmd.addEventListener('input', e => renderCommandPaletteResults(e.target.value));

        window.addEventListener('keydown', e => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            openCommandPalette();
          } else if (e.key === 'Escape') {
            closeCommandPalette();
          }
        });

        // Interactive Box Breathing Exercise (How We Feel Regulation Station)
        let breathingInterval = null;
        let breathingSecondsLeft = 60;

        function stopBreathingSession(completed = false) {
          if (breathingInterval) {
            clearInterval(breathingInterval);
            breathingInterval = null;
          }
          document.getElementById('breathingVisualizerBox').classList.add('hidden');
          document.getElementById('breathingVisualizerBox').classList.remove('flex');
          document.getElementById('btnStartBreathing').classList.remove('hidden');
          document.getElementById('btnStopBreathing').classList.add('hidden');
          if (completed) {
            if (!state.logs[state.selectedDate]) state.logs[state.selectedDate] = {};
            state.logs[state.selectedDate].mindfulness = Number(state.logs[state.selectedDate].mindfulness || 0) + 1;
            saveState();
            renderAll();
            showToast('🌿 ฝึกหายใจครบ 1 นาทีแล้ว! บันทึกเวลาสมาธิเพิ่มให้เรียบร้อย');
          }
        }

        document.getElementById('btnStartBreathing').addEventListener('click', () => {
          breathingSecondsLeft = 60;
          const box = document.getElementById('breathingVisualizerBox');
          const circle = document.getElementById('breathingCircle');
          const label = document.getElementById('breathingInstructionLabel');
          const timerEl = document.getElementById('breathingTimerRemaining');

          box.classList.remove('hidden');
          box.classList.add('flex');
          document.getElementById('btnStartBreathing').classList.add('hidden');
          document.getElementById('btnStopBreathing').classList.remove('hidden');

          function runBreathStep() {
            const cycleSec = (60 - breathingSecondsLeft) % 12;
            if (cycleSec < 4) {
              circle.textContent = 'หายใจเข้า';
              circle.style.transform = 'scale(1.25)';
              label.textContent = 'สูดลมหายใจเข้าลึกๆ ช้าๆ (4 วินาที)...';
            } else if (cycleSec < 8) {
              circle.textContent = 'กลั้นไว้';
              circle.style.transform = 'scale(1.25)';
              label.textContent = 'ค้างลมหายใจไว้เบาๆ (4 วินาที)...';
            } else {
              circle.textContent = 'ผ่อนออก';
              circle.style.transform = 'scale(0.92)';
              label.textContent = 'ผ่อนลมหายใจออกทางปากช้าๆ (4 วินาที)...';
            }
            timerEl.textContent = `เหลือเวลา ${breathingSecondsLeft} วินาที`;
          }

          runBreathStep();
          breathingInterval = setInterval(() => {
            breathingSecondsLeft--;
            if (breathingSecondsLeft <= 0) {
              stopBreathingSession(true);
            } else {
              runBreathStep();
            }
          }, 1000);
        });

        document.getElementById('btnStopBreathing').addEventListener('click', () => stopBreathingSession(false));

        // CSV Spreadsheet Export Function
        function exportCsvReport() {
          const allDatesSet = new Set([
            ...Object.keys(state.logs || {}),
            ...Object.keys(state.moods || {}),
            ...Object.keys(state.reflections || {})
          ]);
          const sortedDates = [...allDatesSet].sort();
          if (sortedDates.length === 0) {
            sortedDates.push(state.selectedDate || TODAY_ISO);
          }

          const headers = ['Date', 'Emotion_TH', 'Emotion_EN', ...state.trackers.map(t => `${t.name} (${t.unit})`), 'Daily_Win', 'Gratitude', 'Factors'];
          const rows = [headers.join(',')];

          sortedDates.forEach(d => {
            const mList = state.moods[d] || [];
            const latestMood = mList.length ? EMOTION_BY_ID[mList[mList.length - 1].emotionId] : null;
            const dLog = state.logs[d] || {};
            const ref = (state.reflections && state.reflections[d]) || {};
            const cols = [
              d,
              `"${latestMood ? latestMood.th : ''}"`,
              `"${latestMood ? latestMood.en : ''}"`,
              ...state.trackers.map(t => Number(dLog[t.id] || 0)),
              `"${(ref.win || '').replace(/"/g, '""')}"`,
              `"${(ref.gratitude || '').replace(/"/g, '""')}"`,
              `"${(ref.factors || []).join('; ')}"`
            ];
            rows.push(cols.join(','));
          });

          const csvContent = '\uFEFF' + rows.join('\n');
          const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `vela-life-report-${TODAY_ISO}.csv`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          showToast('ส่งออกไฟล์ตาราง CSV สำหรับ Excel / Google Sheets สำเร็จ!');
        }

        document.getElementById('btnExportCsvReport').addEventListener('click', exportCsvReport);

        document.getElementById('btnExportJsonBackup').addEventListener('click', () => {
          const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `vela-backup-${TODAY_ISO}.json`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          showToast('ดาวน์โหลดไฟล์ Backup สำเร็จ');
        });
      }

      // -----------------------------------------------------------
      // 17B. PWA INSTALL PROMPT & DISMISSIBLE BANNER
      // -----------------------------------------------------------
      let deferredInstallPrompt = null;

      function isRunningStandalonePwa() {
        return window.matchMedia?.('(display-mode: standalone)')?.matches || Boolean((window.navigator as any).standalone);
      }

      window.addEventListener('beforeinstallprompt', e => {
        e.preventDefault();
        deferredInstallPrompt = e;
        const nativeBox = document.getElementById('installNativePromptBox');
        if (nativeBox) nativeBox.classList.remove('hidden');
        let dismissed = false;
        try { dismissed = sessionStorage.getItem('vela_install_banner_dismissed') === '1'; } catch (err) {}
        if (!isRunningStandalonePwa() && !dismissed) {
          document.getElementById('pwaInstallBanner')?.classList.remove('hidden');
        }
      });

      window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        document.getElementById('installNativePromptBox')?.classList.add('hidden');
        document.getElementById('pwaInstallBanner')?.classList.add('hidden');
        showToast('🎉 ติดตั้งแอป VELA ลงเครื่องเรียบร้อยแล้ว!');
      });

      function setupPwaInstallListeners() {
        const modalInstall = document.getElementById('modalInstallApp');
        function openInstallModal() {
          if (deferredInstallPrompt) {
            document.getElementById('installNativePromptBox')?.classList.remove('hidden');
          }
          modalInstall?.classList.remove('hidden');
          modalInstall?.classList.add('flex');
        }
        function closeInstallModal() {
          modalInstall?.classList.add('hidden');
          modalInstall?.classList.remove('flex');
        }

        // Hide install triggers if already installed in standalone mode
        if (isRunningStandalonePwa()) {
          document.getElementById('btnInstallAppDesktop')?.classList.add('hidden');
          document.getElementById('pwaInstallBanner')?.classList.add('hidden');
        }

        document.getElementById('btnInstallAppDesktop')?.addEventListener('click', openInstallModal);
        document.getElementById('btnInstallAppMobile')?.addEventListener('click', openInstallModal);
        document.getElementById('btnInstallAppFromAuth')?.addEventListener('click', () => {
          document.getElementById('modalAuth')?.classList.add('hidden');
          document.getElementById('modalAuth')?.classList.remove('flex');
          openInstallModal();
        });
        document.getElementById('btnCloseInstallModal')?.addEventListener('click', closeInstallModal);
        document.getElementById('btnCloseInstallModalBottom')?.addEventListener('click', closeInstallModal);

        document.getElementById('btnDismissInstallBanner')?.addEventListener('click', () => {
          try { sessionStorage.setItem('vela_install_banner_dismissed', '1'); } catch (e) {}
          document.getElementById('pwaInstallBanner')?.classList.add('hidden');
        });

        async function triggerNativeInstall() {
          if (!deferredInstallPrompt) {
            openInstallModal();
            return;
          }
          deferredInstallPrompt.prompt();
          const { outcome } = await deferredInstallPrompt.userChoice;
          if (outcome === 'accepted') {
            closeInstallModal();
            document.getElementById('pwaInstallBanner')?.classList.add('hidden');
          }
          deferredInstallPrompt = null;
        }

        document.getElementById('btnTriggerNativeInstall')?.addEventListener('click', triggerNativeInstall);
        document.getElementById('btnInstallFromBanner')?.addEventListener('click', triggerNativeInstall);
      }

      // -----------------------------------------------------------
      // 18. INITIALIZE APP, INDEXEDDB HYDRATION & FIREBASE AUTH
      // -----------------------------------------------------------
      async function init() {
        setupEventListeners();
        setupPwaInstallListeners();
        switchView(state.activeView || 'today');
        renderAll();
        updateAuthUI();

        // Hydrate local photos from IndexedDB (never bloats localStorage 5MB quota)
        loadAllLocalPhotos()
          .then((idbPhotos) => {
            if (!isDemoMode && idbPhotos && Object.keys(idbPhotos).length > 0) {
              const mergedPhotos = { ...(state.photos || {}) };
              for (const [dateKey, list] of Object.entries(idbPhotos)) {
                const byId = new Map();
                for (const p of mergedPhotos[dateKey] || []) byId.set(p.id, p);
                for (const p of list || []) byId.set(p.id, p);
                mergedPhotos[dateKey] = Array.from(byId.values());
              }
              state.photos = mergedPhotos;
              renderDailyPhotoMemories();
            }
          })
          .catch(() => {});

        cloudSync.onAuthChange(async (user) => {
          if (unsubscribeCloudState) {
            unsubscribeCloudState();
            unsubscribeCloudState = null;
          }
          currentUser = user;
          updateAuthUI();
          if (user && cloudSync.isConfigured()) {
            await pullStateFromCloud(true);
            if (cloudSync.subscribeState) {
              unsubscribeCloudState = cloudSync.subscribeState(user, (remotePayload) => {
                applyRemotePayload(remotePayload);
              });
            }
          }
        });
      }

      
  init();
}
