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
- [ ] เอา `// @ts-nocheck` ออกจาก `src/app.ts` ทีละโมดูลตอนแยกไฟล์ใน P1 และพิจารณาเปิด `strict` (จาก agy Neon review P0) · **ความคืบหน้า 2026-12-10:** ย้ายออกมาแล้ว 7 หน้าใน `src/views/` + 7 โมดูลใน `src/ui/` + 3 ไฟล์ใน `src/data/` ทั้งหมดผ่าน tsc โดยไม่มี `@ts-nocheck` · app.ts เหลือ ~1,570 บรรทัด (state/sync/auth, onboarding, demo, lightbox, delegated click handler) ยัง `@ts-nocheck`
- [ ] **(ความเสี่ยงสูง, sync)** กด "ล้างข้อมูลทั้งหมด" ขณะอยู่ในโหมดตัวอย่าง: `src/app.ts` ตั้ง `isDemoMode=false` แล้ว `saveState(false, { fullSync: true })` ด้วย state ว่าง → ข้อมูลจริงในเครื่องและบน cloud ถูกล้าง ทั้งที่ผู้ใช้คิดว่ากำลังเล่นแค่ข้อมูลตัวอย่าง ควรล้างแค่ข้อมูลตัวอย่าง หรือซ่อนปุ่มนี้ในโหมดตัวอย่าง (ต้องให้เจ้าของอนุมัติ) (เจอตอนทำ `?demo=1` ใน P1)
- [ ] มือถือไม่มีทางกด "สำรองข้อมูล (.json)" (`#btnExportJsonBackup` อยู่ใน sidebar คอมที่ซ่อนบนจอเล็ก) เพิ่มทางเข้าบนมือถือ เช่นในหน้าต่างบัญชี/ตั้งค่า แล้วเอา `test.skip` มือถือออกจาก `e2e/smoke-nav.spec.ts` (เจอตอนเขียน E2E P1)
- [ ] กันข้อมูลในเครื่องหาย: Safari ลบ localStorage/IndexedDB ของเว็บที่ไม่ได้เปิด 7 วัน (ถ้าไม่ได้ติดตั้งลงหน้าจอหลัก) → เรียก `navigator.storage.persist()` ตอนเริ่ม + ชวนติดตั้ง/ล็อกอินแบบนุ่มๆ หลังใช้ครบ 3 วันถ้ายังไม่ได้ล็อกอิน (จาก research 2026-12-10)
- [ ] P6 กติกาแจ้งเตือน: สูงสุดวันละ 1, ผู้ใช้เลือกเปิดเอง (ขอสิทธิ์ตอนกดปุ่มเท่านั้น), ห้ามแจ้งว่า streak ขาด, ห้ามข้อความเรียกร้องความสนใจ/ทำให้รู้สึกผิด · iPhone ได้เฉพาะเมื่อติดตั้งลงหน้าจอหลัก (iOS 16.4+, declarative push iOS 18.4+) (จาก research 2026-12-10)
- [ ] **(ความเสี่ยงสูง, sync)** `syncMerge.ts` ใช้ `trackers` / `todos` / `routines` ทั้งก้อนจาก cloud (remote-wins ไม่ merge รายชิ้น): เพิ่มงานในเครื่อง A ตอนออฟไลน์ แล้วเครื่อง B แก้ todo อื่นแล้ว sync ก่อน งานจากเครื่อง A อาจหาย · `restDays` merge แบบ union จึงยกเลิกวันพักข้ามเครื่องไม่ได้ (ต้องแก้ก่อนทำ "ซ่อมย้อนหลัง"/"ปิดวัน") (จาก agy Neon review 2026-12-10, Claude ยืนยันที่ `src/utils/syncMerge.ts:147-154`)
- [ ] `TODAY_ISO` (`src/utils/dates.ts`) คำนวณครั้งเดียวตอนโหลด เปิด PWA ค้างข้ามคืนแล้ว "วันนี้" ยังเป็นเมื่อวาน → เปลี่ยนเป็น `getTodayISO()` + เช็คตอน `visibilitychange` (ต้องทำก่อน P3 Daily Enough) (จาก agy Neon review 2026-12-10)
- [ ] GitHub Actions เตือนว่า `actions/checkout@v4` และ `actions/setup-node@v4` ใช้ Node 20 ซึ่งเลิกสนับสนุนแล้ว (ตอนนี้ถูกบังคับรันบน Node 24) อัปเป็นเวอร์ชันที่รองรับ Node 24 (แตะ CI ต้องให้เจ้าของอนุมัติ) (เจอตอน CI รันแรกบน GitHub 2026-12-10)
- [ ] `src/appContext.ts`: `state: any` และ `getCombinedTasksForDate(): any[]` → สร้าง type `AppState` / `Task` จริง ให้โมดูลที่แยกแล้วได้ประโยชน์จาก tsc เต็มที่ (จาก agy Neon review P1 split)
- [ ] โมดูลใน `src/views/` `src/ui/` ใช้ `document.getElementById(...)` โดยไม่เช็ก null (ผ่านได้เพราะไม่ได้เปิด `strictNullChecks`) ถ้าจะเปิด strict ให้ทำ helper กลางสำหรับหา element (จาก agy Neon review P1 split)
- [ ] E2E ทุกตัวรันใน `?demo=1` ซึ่ง `saveState()` ออกก่อนทำงาน → ยังไม่มี E2E ที่ครอบการบันทึก/โหลด localStorage จริง เพิ่มเทสต์แบบไม่ใช้ demo (ไม่ล็อกอิน): เพิ่ม to-do → reload → ยังอยู่ (ต้องมีก่อนแยกส่วน state/sync ของ app.ts) · cloud push ยังทดสอบไม่ได้ถ้าไม่มี Firebase emulator
- [ ] E2E `smoke-actions` "บันทึกอารมณ์ 1 อัน" (desktop) เคย timeout 30s หนึ่งครั้งตอนเครื่องช้า (ทั้งชุดใช้ 1.6 นาที ปกติ ~55 วินาที) รันซ้ำ 5 รอบ + ทั้งชุด 2 รอบผ่าน ถ้าเจออีกใน CI ให้ดู trace
