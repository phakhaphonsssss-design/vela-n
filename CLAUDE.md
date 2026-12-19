# VELA: กฎโปรเจกต์สำหรับ Claude Code

VELA คือ PWA แทร็กชีวิตส่วนตัว ("จังหวะชีวิตแบบไม่หมดไฟ") ใช้เองทุกวันบนมือถือและคอม และเป็นผลงานพอร์ต

## Stack
- Vite 6 + vanilla TypeScript + Tailwind CSS v4 + Chart.js, PWA ผ่าน `vite-plugin-pwa`
- Firebase แผนฟรี Spark: Auth (Google Sign-In) + Cloud Firestore
- Deploy: Vercel Hobby (`vercel.json`)
- Package manager: **npm** (`package-lock.json`) ใช้ `npm ci` เสมอ ห้ามใช้ bun/yarn/pnpm

## คำสั่ง
| คำสั่ง | ทำอะไร |
|---|---|
| `npm ci` | ติดตั้งตาม lockfile |
| `npm run dev` | dev server ที่ http://localhost:3000 |
| `npm test` | unit test (`tsx --test`) หา `src/**/*.test.ts` อัตโนมัติ + `firestore.rules.test.ts` |
| `npm run lint` | `tsc --noEmit` + `tsc -p tsconfig.sw.json` (ตรวจเฉพาะ `src/` แบบ non-strict และ **ไม่ตรวจ `src/app.ts`** เพราะมี `// @ts-nocheck`) + `eslint .` (ตอนนี้ ESLint ตรวจแค่ `firestore.rules`) |
| `npm run build` | build ลง `dist/` |
| `npm run test:e2e` | E2E (Playwright, `e2e/*.spec.ts`) กับ build จริงที่พอร์ต 4173 มือถือ 390px + คอม 1440px **ต้อง `npm run build` ก่อน** · spec ใหม่ให้ import `test`/`expect` จาก `./fixtures` (ตัด request ที่ออกนอกเครื่อง: ฟอนต์/Firebase) · ส่วนใหญ่ใช้ `/?demo=1` เข้าโหมดตัวอย่างโดยไม่ล็อกอิน (`saveState()` ไม่ทำงานในโหมดนี้) ส่วน `e2e/persistence.spec.ts` รันแบบข้อมูลจริงไม่ล็อกอิน ครอบการบันทึก/โหลดในเครื่อง · ครั้งแรกในเครื่อง: `npx playwright install chromium` |

ด่านก่อนส่งงานทุกครั้ง: `npm test`, `npm run lint`, `npm run build`, `npm run test:e2e` ต้องผ่าน (CI รันชุดเดียวกันใน `.github/workflows/ci.yml`)

## โครงสร้าง
- `index.html` (markup หลักทั้งหมด) + `src/main.ts` → `src/app.ts` (~575 บรรทัด, ยัง `// @ts-nocheck`): ตัวแปร `state`, `saveState` + sync กับ cloud, auth (modal/sign-in/out/`onAuthChange`), demo mode, นำเข้า JSON, ล้างข้อมูล, สร้าง `ctx` + `setupEventListeners` (เรียก `bindX()` ตามลำดับเดิม) + `init` · ส่วนที่เหลือนี้แตะ sync **ย้ายต้องให้เจ้าของอนุมัติ**
- `src/appContext.ts`: `AppCtx` ที่ app.ts ส่งให้ทุกโมดูล (`get state()` / `get isDemoMode()` แบบสด + `replaceState`, `saveState`, `renderAll`, `showToast`, `switchView`, `selectDateAndInspect`, `getCombinedTasksForDate`) **อ่าน `ctx.state` ทุกครั้ง ห้ามเก็บสำเนา** เพราะ app.ts กำหนด `state = ...` ใหม่ (undo, demo, import, reset) โมดูลห้ามกำหนด state เอง ให้ใช้ `ctx.replaceState(next)`
- `src/views/`: แต่ละหน้า (`today`, `journal`, `habits`, `mood`, `todos`, `calendar`, `analytics`) มี `initXView(ctx)` + `renderX()` + `bindXEvents()` ที่ app.ts เรียก ณ ตำแหน่งเดิมใน `setupEventListeners` (ลำดับ listener สำคัญ)
- เมนูมือถือ 5 ปุ่ม (วันนี้/นิสัย/อารมณ์/งาน/สรุป) + ปุ่ม ＋ ลอย · ปฏิทินเป็นแท็บในหน้างาน (`#taskViewTabs`, แสดงโดย `switchView`) คอมยังมีปฏิทินใน sidebar
- `e2e/a11y.spec.ts`: axe ทุกหน้า/หน้าต่าง สว่าง+มืด ต้องไม่มี serious/critical + ห้ามเลื่อนแนวนอน + เก็บภาพลง `screenshots/` (CI แนบเป็น artifact)
- `src/ui/`: `toast` (+ undo), `confirmModal`, `modals` (Escape/คลิกฉากหลัง), `navigation` (`switchView`, เลือกวัน, ปุ่มลัด), `taskActions`, `onboarding`, `lightbox`, `quickActions` (วันพัก + FAB มือถือ), `presetLibrary`, `delegatedActions` (click/change บน `document.body` ลำดับ if-chain สำคัญ), `pwaInstall`, `appUpdate` (แถบ "มีเวอร์ชันใหม่" รีโหลดเฉพาะแท็บที่กด), `dayRollover` (ข้ามเที่ยงคืน), `theme`, `weeklyReview`, `wellbeing` (focus timer + หายใจ), `dataExport`, `commandPalette`, `trackerModal`, `taskModal`, `heatmapColors`, `haptics` (`buzz()` สั่นตอนบันทึก), `eveningCard` (การ์ดหลัง 20:00), `modalFocus` (กัก/คืน focus ให้ทุก `[aria-modal]` อัตโนมัติ หน้าต่างใหม่แค่สลับ class `hidden`)
- `src/ui/chartLib.ts`: Chart.js เฉพาะส่วนที่ใช้ โหลดด้วย dynamic import ตอนเข้าหน้าสรุป **ห้าม import `chart.js` ที่อื่น** ชนิดกราฟใหม่ต้อง register ที่นี่
- ช่องกรอกบนมือถือเป็น 16px จาก `styles.css` (กัน iPhone ซูมเอง) `text-xs` บน input มีผลเฉพาะจอคอม
- `src/sw.ts`: service worker ที่เขียนเอง (injectManifest, ตรวจ type ด้วย `tsconfig.sw.json`) ห้ามใส่ `clientsClaim` หรือ `skipWaiting` ตอน install เพราะแถบ "มีเวอร์ชันใหม่" จะพัง · รับรูปจากปุ่มแชร์ของ Android ที่ `/share-target` (ชื่อนี้อยู่ 3 ที่: `utils/shareInbox.ts`, `vite.config.ts`, `vercel.json`)
- `/?action=mood|task|habit|photo`: ทางลัดจากไอคอนแอป อ่านใน `ui/launchActions.ts` → `ui/quickMood`, `ui/taskModal`, `ui/sharedPhotos`
- เทสต์ที่ใช้ service worker จริงให้ import จาก `e2e/pwaSite.ts` ห้ามใช้ `context.route()` เพราะ SW ใหม่จะค้าง
- `src/styles.css`: design tokens: token ความหมาย `bg-paper` `bg-surface` `text-ink` `text-ink-2` `border-line` `text-core`/`bg-core` `text-focus`/`bg-focus` `bg-recharge`+`text-recharge-ink` `text-danger` (สลับโหมดมืดเอง ไม่ต้องใส่ `dark:`) **ใช้ทุกหน้าแล้ว งานใหม่ใช้ token เท่านั้น** · class เดิม `zinc/indigo/emerald/amber/rose-*` ที่ยังเหลือถูกย้อมเป็นโทน design system ใน `@theme` · สี tracker ที่เก็บไว้ (violet/cyan/...) แปลงเป็น 3 กองตอนแสดงผลด้วย `displayColor()` ใน `ui/heatmapColors.ts` **ห้ามแก้ค่าที่เก็บ** · ฟอนต์ IBM Plex Sans + Plex Sans Thai Looped (400/500/600 เท่านั้น, `font-bold` = 600, `font-mono` = Plex + tabular-nums)
- `src/render.ts`: `renderAll` / `renderTodayHubFast` · `src/state/localState.ts`: state เริ่มต้น + โหลดจาก localStorage
- `src/data/`: ข้อมูลล้วน (`emotions`, `taskMeta`, `presets`)
- โมดูลใน `views/` `ui/` `data/` `state/` และ `render.ts` **ถูก tsc ตรวจ** (ห้ามใส่ `// @ts-nocheck`) ย้ายโค้ดจาก app.ts ให้แก้ได้แค่ type cast ห้ามเปลี่ยนนิพจน์ runtime
- `src/firebase.ts`: เชื่อม Firebase + Auth
- `src/services/cloudSync.ts`: sync กับ Firestore · `src/services/localMediaDb.ts`: รูปในเครื่อง (IndexedDB)
- `src/insights/`: engine สถิติ (`computeInsights(state, days, today)` → `Insight[]`, `topInsights`, ข้อความไทยใน `text.ts`) เป็น pure function ตาม `docs/specs/insights.md` **ห้ามลดเกณฑ์ขั้นต่ำหรือด่านกันผลบังเอิญ** · ชื่อหัวข้อในประโยคมาจากผู้ใช้ ต้อง `escapeHtml()` (`src/utils/escapeHtml.ts`) ก่อนใส่ `innerHTML` · `summary.ts` = ตัวเลขหน้าสรุป + ข้อมูลการ์ดเดือน (วาดใน `ui/monthCard.ts` **ห้ามใส่ข้อความที่ผู้ใช้เขียน** เช่น โน้ต ชื่องาน คำบรรยายรูป) · กราฟใช้สี focus สีเดียว + เทา เพราะ core กับ focus แยกกันยากในโหมดมืด
- `src/utils/`: logic ที่ทดสอบได้ (`lifeMetrics`, `streaksAndReview`, `syncMerge`, `demoData`, `routines`, `dates`)
- `firestore.rules` + `firestore.rules.test.ts` + `firebase-blueprint.json` + `security_spec.md`: ความปลอดภัยและ schema

## ห้ามแตะโดยไม่ได้รับอนุมัติจากเจ้าของ (ความเสี่ยงสูง)
- `firestore.rules`, `firestore.rules.test.ts`, `firebase-blueprint.json`
- `src/firebase.ts` (auth), `src/services/cloudSync.ts`, `src/utils/syncMerge.ts` (sync)
- schema/migration ของข้อมูล, secrets, การตั้งค่า deploy
งานกลุ่มนี้: เจ้าของอนุมัติทีละ commit

**แก้ `firestore.rules` แล้ว เจ้าของต้องรัน `npm run deploy:rules` ก่อนทดสอบบน preview หรือ merge** (CI/Vercel ไม่ได้ส่ง rules ให้) · **ห้าม Claude รัน `deploy:rules` หรือ `firebase deploy` เอง** ให้บอกเจ้าของรัน · แอปใช้ database ที่มีชื่อ ไม่ใช่ `(default)`: `database` ใน `firebase.json` ต้องตรงกับ `firestoreDatabaseId` ใน `firebase-applet-config.json` เสมอ ไม่งั้น rules จะขึ้นผิด database

## การตัดสินใจที่ห้ามเปลี่ยนเอง
- รูปภาพเก็บใน Firestore แบบเดิม **ห้ามย้ายไป Firebase Storage** และห้ามใช้ Cloud Functions (ต้องใช้แผน Blaze)
- คง Vite + vanilla TS ไม่เปลี่ยน framework
- ห้ามมีความลับใน repo (`firebase-applet-config.json` เปิดเผยได้ ความปลอดภัยอยู่ที่ rules)
- ห้าม `git push` หรือสร้าง repo/deploy จนกว่าเจ้าของสั่ง

## Design System ฉบับย่อ ("สมุดจังหวะ")
- สงบ เรียบ อ่านง่าย **ห้าม gradient, glow, neon, glassmorphism**
- สีจริงมีแค่ 3 สีของ 3 กอง: ฐานชีวิต `#2F6E5B`, อนาคต `#3557A6` (ปุ่มหลักด้วย), เติมพลัง `#C98A1C` (พื้น) / `#8A5D0E` (ตัวอักษร)
  พื้น `#F6F7F5`, พื้นผิว `#FFFFFF`, หมึก `#1E2B2F`, หมึกรอง `#5B686C`, เส้น `#DCE1DE`, error `#B4463C`
  โหมดมืด: พื้น `#151B1E`, พื้นผิว `#1D2529`, หมึก `#E7ECEA`, หมึกรอง `#9AA6A9`, เส้น `#2C3639`, กอง `#5FAE93` / `#7C9BE0` / `#E0B04F`
- **ห้ามใช้สีแดงกับ "ยังไม่ทำ"** ใช้ช่องว่างสีเส้นบางๆ แทน
- ฟอนต์: IBM Plex Sans Thai Looped (ไทย), IBM Plex Sans + `tabular-nums` (ตัวเลข/อังกฤษ) ไม่ใช้ Inter / JetBrains Mono
- ไม่ใช้เงากับเนื้อหาทั่วไป (เฉพาะ sheet/modal), radius ปุ่ม 8px / sheet 16px / chip 999px, ระยะสเกล 4/8/12/16/24/32/48, จุดกดขั้นต่ำ 44×44px
- contrast AA (4.5:1) ทั้งสองโหมด, เคารพ `prefers-reduced-motion`, ไม่มี emoji หน้าหัวข้อ
- ข้อความ: ภาษาง่าย ไม่ตำหนิ ปุ่มบอกสิ่งที่จะเกิด error บอกวิธีแก้
- งาน UI ปิดได้เมื่อมีภาพหน้าจอ มือถือ 390px + คอม 1440px × สว่าง/มืด

## Workflow
- ทำงานตามใบงานใน `.agy/tasks/` (ไม่ commit) ผลของ agy อยู่ที่ `.agy/runs/`
- **ไม่ใช้ agy เป็นค่าเริ่มต้น** ทำงานเองและตรวจเองด้วยด่านอัตโนมัติ + ตรวจ diff ตัวเองกับเกณฑ์ผ่าน ใช้ agy (เขียนหรือตรวจ) **เฉพาะงานที่เจ้าของสั่งว่า "ให้ใช้ agy"** ห้ามส่งงานให้ agy เองโดยไม่ได้สั่ง
- เมื่อถูกสั่งให้ใช้ agy: ส่งผ่าน skill `agy-delegate` (`agy_task.py`) เท่านั้น ไม่เรียก `agy -p` ตรงๆ โมเดล: `gemini-4-neon-medium` / `gemini-4-hydrogen-medium`
  - งานเขียน: `--allow "<คำสั่ง>"` ให้ครบทุกคำสั่งในใบงาน (ทีละคำสั่ง ไม่ต่อกัน)
  - งานตรวจ: `--review` + `--evidence "<คำสั่ง>"` ตัวตรวจห้ามใช้ shell อ่านผลจากไฟล์ evidence เท่านั้น
  - headless agy ขออนุญาตไม่ได้: โดนปฏิเสธครั้งเดียวงานจบ, คำสั่งต่อกัน (`;` `&&` `|` script block) โดนตรวจทีละส่วน, กฎ `X*` ไม่ครอบคลุม `X` เปล่า
  - ถ้าขึ้น `DENIED` ห้ามลองเลี่ยงด้วยคำสั่งอื่น ให้ส่งใหม่ด้วย `--allow`/`--evidence` ที่ถูกต้อง ถ้าขึ้น `REVIEW VIOLATION` ให้ `git restore` และไม่นับผลตรวจรอบนั้น
  - จดเวลา/รอบของ agy ใน `.agy/runs/<เฟส>-log.md` (agy ไม่รายงาน quota)
- กติกาการตรวจ: ทุกข้อต้องมีระดับ + ไฟล์:บรรทัด + สถานการณ์ที่พังจริง, เช็คกับโค้ดจริงก่อนแก้, ตรวจไม่เกิน 2 รอบ, ไอเดียปรับปรุงลง `BACKLOG.md`
- ความลึกการตรวจ: ต่ำ (CSS/ข้อความ) = ด่านอัตโนมัติ · กลาง (UI) = + ตรวจ diff ตัวเอง + ภาพหน้าจอ · สูง (rules/sync/auth/push/secrets) = + เจ้าของอนุมัติ (ตรวจไขว้กับ agy เมื่อเจ้าของสั่ง)
- commit ทีละเรื่องเล็ก: `feat:` `fix:` `refactor:` `test:` `docs:` `chore:` งานที่ผ่านตรวจไขว้ใส่ `Reviewed-by: agy (Neon)` ท้าย
