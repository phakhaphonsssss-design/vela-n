# VELA: กฎสำหรับ agent (agy)

PWA แทร็กชีวิตส่วนตัว · Vite 6 + vanilla TypeScript + Tailwind v4 + Chart.js · Firebase Auth + Firestore (แผนฟรี) · deploy บน Vercel
รายละเอียดเต็มอยู่ใน `CLAUDE.md`

## ข้อห้ามเด็ดขาด
- ห้าม `git commit`, `git push`, deploy, ลบไฟล์, อ่านหรือสร้าง `.env`
- แก้ได้เฉพาะไฟล์ที่ใบงานระบุใน "ไฟล์ที่แก้ได้"
- ห้ามแตะ: `firestore.rules`, `firestore.rules.test.ts`, `firebase-blueprint.json`, `src/firebase.ts`, `src/services/cloudSync.ts`, `src/utils/syncMerge.ts` (เว้นแต่ใบงานระบุชัด)
- ห้ามย้ายรูปไป Firebase Storage, ห้ามใช้ Cloud Functions, ห้ามเปลี่ยน framework
- งานตรวจ (review) = **อ่านอย่างเดียว** ห้ามแก้ไฟล์ใดๆ และ **ห้ามรันคำสั่ง shell** ผลคำสั่งที่ต้องใช้อยู่ในไฟล์ evidence ที่ prompt ระบุ
- งานเขียน: รันได้เฉพาะคำสั่งที่ใบงานอนุญาต ทีละคำสั่ง ห้ามต่อด้วย `;` `&&` `|` redirect หรือ script block (จะโดนปฏิเสธและงานจบทันที)

## คำสั่ง (ใช้ npm เท่านั้น ไม่ใช้ bun)
- `npm ci` ติดตั้ง · `npm run dev` (http://localhost:3000)
- `npm test` unit test · `npm run lint` (`tsc --noEmit` + eslint) · `npm run build`
- `npm run test:e2e` E2E (Playwright) ในโฟลเดอร์ `e2e/` รันกับ build จริงที่พอร์ต 4173 ต้อง `npm run build` ก่อน ใช้ `/?demo=1` เพื่อไม่ต้องล็อกอิน · spec ใหม่ import `test`/`expect` จาก `./fixtures` (ตัด request ออกนอกเครื่อง)
- ก่อนส่งงาน: `npm test`, `npm run lint`, `npm run build` และ `npm run test:e2e` ต้องผ่าน (ชุดเดียวกับ CI)
- `npm run lint` ไม่ตรวจ type ใน `src/app.ts` (`// @ts-nocheck`) แก้ไฟล์นั้นต้องระวังเป็นพิเศษ · โมดูลใน `src/views/`, `src/ui/`, `src/data/` ถูกตรวจ type แล้ว (ห้ามใส่ `@ts-nocheck`) และอ่าน state ผ่าน `ctx.state` เสมอ ห้ามเก็บสำเนา
- unit test ใหม่ใช้ชื่อ `*.test.ts` ใน `src/` `npm test` จะหาเจอเอง

## Design ฉบับย่อ
- เรียบ สงบ: ห้าม gradient / glow / neon / glassmorphism, ไม่ใช้เงากับเนื้อหาทั่วไป
- สีกอง: ฐานชีวิต `#2F6E5B`, อนาคต `#3557A6`, เติมพลัง `#C98A1C` (ตัวอักษร `#8A5D0E`) · หมึก `#1E2B2F` · พื้น `#F6F7F5`
- ห้ามสีแดงกับ "ยังไม่ทำ" · contrast AA · จุดกด ≥ 44×44px · เคารพ `prefers-reduced-motion`
- ฟอนต์ IBM Plex Sans Thai Looped / IBM Plex Sans · ข้อความภาษาง่าย ไม่ตำหนิ

## ส่งงานกลับ
- เขียน REPORT ที่ `.agy/runs/<ชื่องาน>-REPORT.md`: ไฟล์ที่เปลี่ยน, ผลเทสต์ (output จริง), ปัญหา/คำถาม
- งานตรวจ: ตอบตาม REVIEW template ทุกข้อต้องมี ระดับ + ไฟล์:บรรทัด + สถานการณ์ที่พังจริง ถ้าไม่เจอให้ตอบ "ไม่พบข้อบกพร่อง"
