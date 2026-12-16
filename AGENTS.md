# VELA: กฎโปรเจกต์สำหรับ Antigravity (agy)

VELA คือ PWA แทร็กชีวิตส่วนตัว ("สมุดจังหวะชีวิตแบบไม่หมดไฟ") ใช้เองทุกวันบนมือถือและคอม และเป็นผลงานพอร์ต
- **Stack:** Vite 6 + vanilla TypeScript + Tailwind CSS v4 + Chart.js, PWA (`vite-plugin-pwa`)
- **Backend & Deploy:** Firebase แผนฟรี Spark (Auth Google Sign-In + Cloud Firestore) · Vercel Hobby (`vercel.json`)
- **Package manager:** ใช้ **npm** (`npm ci`) เท่านั้น ห้ามใช้ bun / yarn / pnpm

---

## 1. โหมดการทำงาน (แยกตามวิธีเรียกใช้)

### โหมด A: Interactive IDE (เจ้าของสั่งงานในแชท Antigravity โดยตรง)
- **ขอบเขตไฟล์:** แก้ไขไฟล์ได้ตามขอบเขต Sprint / งานที่เจ้าของสั่งในแชท
- **งานความเสี่ยงสูง (ต้องขออนุมัติทีละ commit):** การแก้ไฟล์ต่อไปนี้ต้องรันด่านตรวจให้ผ่านครบ แสดง `git diff` และ **หยุดรอเจ้าของพิมพ์อนุมัติก่อนสั่ง `git commit` ทุกครั้ง**:
  - `firestore.rules`, `firestore.rules.test.ts`, `firebase-blueprint.json`, `security_spec.md`
  - `src/firebase.ts`, `src/services/cloudSync.ts`, `src/utils/syncMerge.ts`, `src/utils/itemStamps.ts`
  - `src/sw.ts`, `scripts/send-reminders.mjs`, `.github/workflows/*`, `vercel.json`
- **กติกาแก้ Firestore Rules:** เมื่อต้องสร้างหรือแก้ `firestore.rules` **ต้อง delegate ให้ `firestore-rules-author` subagent เขียนเสมอ** และต้องอัปเดต `firebase-blueprint.json` + `firestore.rules.test.ts` ให้สอดคล้องกันทุกครั้ง
- **กติกาตรวจไขว้ในตัว (Blind Cross-Review):** สำหรับงานความเสี่ยงกลาง–สูง หลังรันเทสต์ผ่านแล้ว ให้เรียก `research` subagent (Read-only context ใหม่) เข้ามาตรวจโดยส่งให้ดูเฉพาะ **Spec/โจทย์ + `git diff` + ผลเทสต์** (ห้ามส่งเหตุผลของคนเขียน) ให้รายงานตามตาราง `ระดับ | ไฟล์:บรรทัด | ปัญหา | สถานการณ์ที่พังจริง` ก่อนนำ diff มาขออนุมัติ commit
- **ข้อห้ามเด็ดขาด (แม้ในโหมด Interactive):**
  - ห้าม `git push`, ห้าม deploy (`firebase deploy` / `vercel`), ห้ามลบ branch หรือไฟล์นอกขอบเขตงาน จนกว่าเจ้าของสั่งชัดเจน
  - ห้ามอ่าน แก้ไข หรือสร้างไฟล์ `.env` / `.env.*` / ไฟล์กุญแจลับใดๆ ใน repo (`firebase-applet-config.json` เป็น public config ของฝั่งเว็บ ความปลอดภัยอยู่ที่ `firestore.rules`)

### โหมด B: Headless CLI (เมื่อถูกเรียกผ่านใบงาน `.agy/tasks/*.md` / `agy_task.py`)
- ห้าม `git commit`, `git push`, deploy, ลบไฟล์, อ่านหรือสร้าง `.env`
- แก้ได้เฉพาะไฟล์ที่ใบงานระบุในหัวข้อ **"ไฟล์ที่แก้ได้"** เท่านั้น
- ห้ามแตะไฟล์ความเสี่ยงสูงเว้นแต่ใบงานระบุใน "ไฟล์ที่แก้ได้" อย่างชัดเจน
- **งานตรวจ (`--review`):** อ่านอย่างเดียว ห้ามแก้ไฟล์ใดๆ และ **ห้ามรันคำสั่ง shell** (อ่านผลจากไฟล์ evidence ที่ระบุใน prompt เท่านั้น)
- **งานเขียน:** รันได้เฉพาะคำสั่งที่ใบงานอนุญาต **ทีละคำสั่ง** ห้ามต่อด้วย `;` `&&` `|` redirect หรือ script block
- เขียนรายงานที่ `.agy/runs/<ชื่องาน>-REPORT.md` ตามรูปแบบที่ใบงานกำหนด

---

## 2. การตัดสินใจสถาปัตยกรรมที่ห้ามเปลี่ยนเอง
- รูปภาพเก็บใน IndexedDB ในเครื่อง + Firestore subcollection `/photos/{photoId}` แบบบีบอัด JPEG (dataUrl ≤ 245,000 ตัวอักษร) **ห้ามย้ายไป Firebase Storage** และ **ห้ามใช้ Cloud Functions** (เพราะต้องใช้แผน Blaze)
- คง Vite + vanilla TypeScript ไม่เปลี่ยนเป็น framework อื่น
- โมดูลใน `src/views/`, `src/ui/`, `src/data/`, `src/state/`, `src/insights/` และ `src/render.ts` ถูกตรวจด้วย `tsc` แล้ว (**ห้ามใส่ `// @ts-nocheck`**) และต้องอ่าน state ผ่าน `ctx.state` เสมอ ห้ามเก็บสำเนาไว้ในตัวแปรโมดูล (เพราะ `app.ts` แทนค่า `state` ใหม่ตอน undo / demo / import / reset)

---

## 3. คำสั่งและด่านตรวจอัตโนมัติ (รันในโฟลเดอร์ `D:\Vela\Vela-main`)
| คำสั่ง | หน้าที่ |
|---|---|
| `npm ci` | ติดตั้งแพ็กเกจตาม lockfile |
| `npm run dev` | เปิด dev server ที่ `http://localhost:3000` |
| `npm test` | รัน unit tests (`src/**/*.test.ts`) + `firestore.rules.test.ts` |
| `npm run lint` | รัน `tsc --noEmit` + `eslint .` |
| `npm run build` | สร้าง production build ลง `dist/` |
| `npm run test:e2e` | รัน Playwright E2E (`e2e/*.spec.ts`) มือถือ 390px + คอม 1440px กับ build จริงที่พอร์ต 4173 (**ต้อง `npm run build` ก่อนเสมอ**) · spec ใหม่ให้ import `test`/`expect` จาก `./fixtures` |

- **ก่อนจบงาน/ก่อนขออนุมัติ commit สำคัญ:** ทั้ง 4 ด่าน (`npm test`, `npm run lint`, `npm run build`, `npm run test:e2e`) ต้องเขียวครบ (ชุดเดียวกับ `.github/workflows/ci.yml`)
- **กฎ Rules-First Deployment:** CI/Vercel ไม่ได้ deploy `firestore.rules` อัตโนมัติ ทุกครั้งที่มีการเพิ่ม field/subcollection ใน rules เจ้าของต้อง deploy `firestore.rules` ขึ้น Firebase จริงก่อนทดสอบบน Vercel Preview หรือ merge เข้า `main`

---

## 4. Design System ฉบับย่อ ("สมุดจังหวะ")
- **อารมณ์ภาพรวม:** สงบ เรียบ อ่านง่าย **ห้ามใช้ gradient, glow, neon, glassmorphism** และไม่ใช้เงากับเนื้อหาทั่วไป (เงาใช้เฉพาะ sheet/modal ที่ลอยจริง)
- **Semantic Tokens (`src/styles.css` — สลับโหมดมืดเองอัตโนมัติ งานใหม่ใช้ token เท่านั้น):**
  - พื้น/หมึก/เส้น: `bg-paper` (`#F6F7F5` / `#151B1E`), `bg-surface` (`#FFFFFF` / `#1D2529`), `text-ink` (`#1E2B2F` / `#E7ECEA`), `text-ink-2` (`#5B686C` / `#9AA6A9`), `border-line` (`#DCE1DE` / `#2C3639`)
  - 3 สีหลัก: ฐานชีวิต `text-core`/`bg-core` (`#2F6E5B` / `#5FAE93`), อนาคต & ปุ่มหลัก `text-focus`/`bg-focus` (`#3557A6` / `#7C9BE0`), เติมพลัง `bg-recharge` + `text-recharge-ink` (`#C98A1C` & `#8A5D0E` / `#E0B04F`)
  - ข้อผิดพลาด/ลบจริงเท่านั้น: `text-danger`/`bg-danger` (`#B4463C`)
- **กติกาสำคัญ:**
  - **ห้ามใช้สีแดงกับ "สิ่งที่ยังไม่ทำ"** (ใช้เส้นขอบสีกลางบางๆ แทน ไม่ทำให้รู้สึกผิด)
  - ฟอนต์: `IBM Plex Sans Thai Looped` (ไทย) + `IBM Plex Sans` พร้อม `tabular-nums` (ตัวเลข/อังกฤษ) น้ำหนัก 400 / 500 / 600 เท่านั้น · ไม่มี emoji ตกแต่งหน้าหัวข้อ
  - รูปทรง & ระยะ: ปุ่ม/ช่องกรอก `rounded-lg` (8px), sheet/modal `rounded-2xl` (16px), chip `rounded-full` · ระยะสเกล 4/8/12/16/24/32/48 · จุดกดขั้นต่ำ `44×44px`
  - คุณภาพหน้าจอ: ผ่าน contrast AA (`4.5:1`) ทั้งสว่างและมืด, เคารพ `prefers-reduced-motion`, ไม่เลื่อนแนวนอนบนจอ 390px, ข้อความภาษาง่าย ไม่ตำหนิ ปุ่มบอกผลลัพธ์ตรงไปตรงมา
