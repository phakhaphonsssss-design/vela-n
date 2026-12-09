# VELA: กฎโปรเจกต์สำหรับ Claude Code

VELA คือ PWA แทร็กชีวิตส่วนตัว ("จังหวะชีวิตแบบไม่หมดไฟ") ใช้เองทุกวันบนมือถือและคอม และเป็นผลงานพอร์ต

## Stack
- Vite 6 + vanilla TypeScript + Tailwind CSS v4 + Chart.js, PWA ผ่าน `vite-plugin-pwa`
- Firebase แผนฟรี Spark: Auth (Google Sign-In) + Cloud Firestore
- Deploy: Vercel Hobby (`vercel.json`)
- Package manager: **npm** (`package-lock.json`) ใช้ `npm ci` เสมอ (`bun.lock` เป็นของเก่า ยังไม่ได้ลบ อย่าใช้)

## คำสั่ง
| คำสั่ง | ทำอะไร |
|---|---|
| `npm ci` | ติดตั้งตาม lockfile |
| `npm run dev` | dev server ที่ http://localhost:3000 |
| `npm test` | unit test (`tsx --test`) ไฟล์ที่ระบุชื่อใน `scripts.test` ของ `package.json` (ตอนนี้ 3 ไฟล์ใน `src/utils/` + `firestore.rules.test.ts`) **เพิ่มไฟล์เทสต์ใหม่ต้องเพิ่มชื่อใน `package.json` ด้วย ไม่งั้นจะไม่ถูกรัน** |
| `npm run lint` | `tsc --noEmit` (ตรวจเฉพาะ `src/` แบบ non-strict และ **ไม่ตรวจ `src/app.ts`** เพราะมี `// @ts-nocheck`) + `eslint .` (ตอนนี้ ESLint ตรวจแค่ `firestore.rules`) |
| `npm run build` | build ลง `dist/` |

ด่านก่อนส่งงานทุกครั้ง: `npm test`, `npm run lint`, `npm run build` ต้องผ่าน (CI รันชุดเดียวกันใน `.github/workflows/ci.yml`)
ยังไม่มี E2E test (จะเพิ่มใน P1)

## โครงสร้าง
- `index.html` (markup หลักทั้งหมด) + `src/main.ts` → `src/app.ts` (ไฟล์ใหญ่ ~4,200 บรรทัด จะแยกใน P1 หลังมี E2E)
- `src/firebase.ts`: เชื่อม Firebase + Auth
- `src/services/cloudSync.ts`: sync กับ Firestore · `src/services/localMediaDb.ts`: รูปในเครื่อง (IndexedDB)
- `src/utils/`: logic ที่ทดสอบได้ (`lifeMetrics`, `streaksAndReview`, `syncMerge`, `demoData`)
- `firestore.rules` + `firestore.rules.test.ts` + `firebase-blueprint.json` + `security_spec.md`: ความปลอดภัยและ schema

## ห้ามแตะโดยไม่ได้รับอนุมัติจากเจ้าของ (ความเสี่ยงสูง)
- `firestore.rules`, `firestore.rules.test.ts`, `firebase-blueprint.json`
- `src/firebase.ts` (auth), `src/services/cloudSync.ts`, `src/utils/syncMerge.ts` (sync)
- schema/migration ของข้อมูล, secrets, การตั้งค่า deploy
งานกลุ่มนี้: เจ้าของอนุมัติทีละ commit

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
- ส่งงานให้ agy ผ่าน CLI `agy -p` (`--model gemini-4-neon-medium` / `gemini-4-hydrogen-medium`) ตัวตรวจต้องอ่านอย่างเดียว
- กติกาการตรวจ: ทุกข้อต้องมีระดับ + ไฟล์:บรรทัด + สถานการณ์ที่พังจริง, เช็คกับโค้ดจริงก่อนแก้, ตรวจไม่เกิน 2 รอบ, ไอเดียปรับปรุงลง `BACKLOG.md`
- ความลึกการตรวจ: ต่ำ (CSS/ข้อความ) = ด่านอัตโนมัติ · กลาง (UI) = + ตรวจไขว้ + ภาพหน้าจอ · สูง (rules/sync/auth/push/secrets) = + เจ้าของอนุมัติ
- commit ทีละเรื่องเล็ก: `feat:` `fix:` `refactor:` `test:` `docs:` `chore:` งานที่ผ่านตรวจไขว้ใส่ `Reviewed-by: agy (Neon)` ท้าย
