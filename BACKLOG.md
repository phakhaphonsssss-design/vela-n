# BACKLOG

ไอเดียที่ดีแต่ยังไม่ทำตอนนี้ จอดไว้ก่อน

## ฟีเจอร์
- [ ] Google Calendar ผ่าน OAuth (อ่านตารางเรียน): token หมดทุกชั่วโมง ต้องขอ scope เพิ่ม
- [ ] แอป native ด้วย Capacitor (Health Connect, Screen Time, widget)
- [ ] สรุปรายปีแบบ Wrapped
- [ ] ส่งออกข้อมูลเป็น CSV

## วิศวกรรม
- [ ] ESLint ตอนนี้ตรวจแค่ `firestore.rules` (`eslint.config.mjs` ignore `*.ts` ทั้งหมด) เพิ่ม typescript-eslint ให้ตรวจ `src/`
- [ ] bundle หลัก ~960 kB (Vite เตือนเกิน 500 kB) ลองแยก chunk (Chart.js, Firebase) ด้วย dynamic import
- [ ] `@firebase/eslint-plugin-security-rules` ใช้เวอร์ชัน `latest` ควร pin เวอร์ชัน
- [ ] `scripts.test` ระบุชื่อไฟล์ตายตัว เปลี่ยนเป็นหา `*.test.ts` อัตโนมัติ กันเทสต์ใหม่ถูกข้ามเงียบๆ (จาก agy Neon review P0)
- [ ] `.gitignore` กันไฟล์ลับเพิ่ม: `.env.*` (ยกเว้น `!.env.example`), `*.pem`, `*service-account*.json` (จาก agy Neon pre-push P0)
- [ ] เปิด GitHub Secret Scanning + Push Protection หลังสร้าง repo public (จาก agy Neon pre-push P0)
- [ ] จำกัด HTTP referrer ของ Firebase Web API key ใน Google Cloud Console ให้เหลือแค่โดเมน Vercel + localhost (จาก agy Neon pre-push P0)
- [ ] เอา `// @ts-nocheck` ออกจาก `src/app.ts` ทีละโมดูลตอนแยกไฟล์ใน P1 และพิจารณาเปิด `strict` (จาก agy Neon review P0)
- [ ] **(ความเสี่ยงสูง, sync)** กด "ล้างข้อมูลทั้งหมด" ขณะอยู่ในโหมดตัวอย่าง: `src/app.ts` ตั้ง `isDemoMode=false` แล้ว `saveState(false, { fullSync: true })` ด้วย state ว่าง → ข้อมูลจริงในเครื่องและบน cloud ถูกล้าง ทั้งที่ผู้ใช้คิดว่ากำลังเล่นแค่ข้อมูลตัวอย่าง ควรล้างแค่ข้อมูลตัวอย่าง หรือซ่อนปุ่มนี้ในโหมดตัวอย่าง (ต้องให้เจ้าของอนุมัติ) (เจอตอนทำ `?demo=1` ใน P1)
- [ ] มือถือไม่มีทางกด "สำรองข้อมูล (.json)" (`#btnExportJsonBackup` อยู่ใน sidebar คอมที่ซ่อนบนจอเล็ก) เพิ่มทางเข้าบนมือถือ เช่นในหน้าต่างบัญชี/ตั้งค่า แล้วเอา `test.skip` มือถือออกจาก `e2e/smoke-nav.spec.ts` (เจอตอนเขียน E2E P1)
