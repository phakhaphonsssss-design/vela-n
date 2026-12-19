# BACKLOG

ไอเดียที่ดีแต่ยังไม่ทำตอนนี้ จอดไว้ก่อน

## ฟีเจอร์
- [ ] Google Calendar ผ่าน OAuth (อ่านตารางเรียน): token หมดทุกชั่วโมง ต้องขอ scope เพิ่ม
- [ ] แอป native ด้วย Capacitor (Health Connect, Screen Time, widget)
- [ ] สรุปรายปีแบบ Wrapped
- [ ] ส่งออกข้อมูลเป็น CSV

## วิศวกรรม
- [ ] ESLint ตอนนี้ตรวจแค่ `firestore.rules` (`eslint.config.mjs` ignore `*.ts` ทั้งหมด) เพิ่ม typescript-eslint ให้ตรวจ `src/`
- [x] bundle หลัก ~960 kB (Vite เตือนเกิน 500 kB) ลองแยก chunk (Chart.js, Firebase) ด้วย dynamic import (S2-B: ตอนเปิดหน้าวันนี้ 270 → 193 kB gzip)
- [ ] โหลด Firebase (134 kB gzip) หลังหน้าวันนี้ขึ้นแล้ว: ต้องแก้ auth/sync ใน `app.ts` + `cloudSync.ts` **เจ้าของต้องอนุมัติ**
- [x] `@firebase/eslint-plugin-security-rules` ใช้เวอร์ชัน `latest` ควร pin เวอร์ชัน · ทำแล้ว 2026-12-13 (0.0.2)
- [x] `scripts.test` ระบุชื่อไฟล์ตายตัว เปลี่ยนเป็นหา `*.test.ts` อัตโนมัติ กันเทสต์ใหม่ถูกข้ามเงียบๆ (จาก agy Neon review P0) · ทำแล้ว 2026-12-13 (`chore/s0-cleanup`)
- [x] `.gitignore` กันไฟล์ลับเพิ่ม: `.env.*` (ยกเว้น `!.env.example`), `*.pem`, `*service-account*.json` (จาก agy Neon pre-push P0) · ทำแล้ว 2026-12-13
- [x] เปิด GitHub Secret Scanning + Push Protection หลังสร้าง repo public (จาก agy Neon pre-push P0) · เปิดแล้ว (ยืนยันผ่าน GitHub API 2026-12-13)
- [ ] จำกัด HTTP referrer ของ Firebase Web API key ใน Google Cloud Console ให้เหลือแค่โดเมน Vercel + localhost (จาก agy Neon pre-push P0)
- [ ] เอา `// @ts-nocheck` ออกจาก `src/app.ts` ทีละโมดูลตอนแยกไฟล์ใน P1 และพิจารณาเปิด `strict` (จาก agy Neon review P0) · **ความคืบหน้า 2026-12-10:** ย้ายออกมาแล้ว 7 หน้าใน `src/views/` + 7 โมดูลใน `src/ui/` + 3 ไฟล์ใน `src/data/` ทั้งหมดผ่าน tsc โดยไม่มี `@ts-nocheck` · **2026-12-10 รอบ 3:** app.ts เหลือ 575 บรรทัด (เหลือแค่ state + saveState + sync/auth + demo + นำเข้า JSON + ล้างข้อมูล + ประกอบชิ้นส่วน) ยัง `@ts-nocheck` · ย้ายส่วนที่เหลือออกต้องให้เจ้าของอนุมัติ (แตะ sync)
- [x] ~~ล้างข้อมูลในโหมดตัวอย่าง = ล้างข้อมูลจริง~~ แก้แล้ว 2026-12-11 (`fix/data-safety`)
- [ ] **(ความเสี่ยงสูง)** เข้าโหมดตัวอย่างก่อน `hydrateLocalPhotos()` โหลดรูปจาก IndexedDB เสร็จ → `realStateSnapshot` ไม่มีรูป → ออกมาเพิ่ม/ลบรูป `saveAllLocalPhotos()` เรียก `store.clear()` แล้วรูปเดิมในเครื่องหาย → เรียก `hydrateLocalPhotos()` ซ้ำตอนออกจากโหมดตัวอย่าง (เจอตอนแก้ข้อข้างบน)
- [ ] มือถือไม่มีทางกด "สำรองข้อมูล (.json)" (`#btnExportJsonBackup` อยู่ใน sidebar คอมที่ซ่อนบนจอเล็ก) เพิ่มทางเข้าบนมือถือ เช่นในหน้าต่างบัญชี/ตั้งค่า แล้วเอา `test.skip` มือถือออกจาก `e2e/smoke-nav.spec.ts` (เจอตอนเขียน E2E P1)
- [ ] กันข้อมูลในเครื่องหาย: Safari ลบ localStorage/IndexedDB ของเว็บที่ไม่ได้เปิด 7 วัน (ถ้าไม่ได้ติดตั้งลงหน้าจอหลัก) → เรียก `navigator.storage.persist()` ตอนเริ่ม + ชวนติดตั้ง/ล็อกอินแบบนุ่มๆ หลังใช้ครบ 3 วันถ้ายังไม่ได้ล็อกอิน (จาก research 2026-12-10)
- [ ] P6 กติกาแจ้งเตือน: สูงสุดวันละ 1, ผู้ใช้เลือกเปิดเอง (ขอสิทธิ์ตอนกดปุ่มเท่านั้น), ห้ามแจ้งว่า streak ขาด, ห้ามข้อความเรียกร้องความสนใจ/ทำให้รู้สึกผิด · iPhone ได้เฉพาะเมื่อติดตั้งลงหน้าจอหลัก (iOS 16.4+, declarative push iOS 18.4+) (จาก research 2026-12-10)
- [x] ~~**(ความเสี่ยงสูง, sync)** `syncMerge.ts` ใช้ `trackers` / `todos` / `routines` ทั้งก้อนจาก cloud (remote-wins ไม่ merge รายชิ้น): เพิ่มงานในเครื่อง A ตอนออฟไลน์ แล้วเครื่อง B แก้ todo อื่นแล้ว sync ก่อน งานจากเครื่อง A อาจหาย · `restDays` merge แบบ union จึงยกเลิกวันพักข้ามเครื่องไม่ได้ (ต้องแก้ก่อนทำ "ซ่อมย้อนหลัง"/"ปิดวัน") (จาก agy Neon review 2026-12-10, Claude ยืนยันที่ `src/utils/syncMerge.ts:147-154`)~~ แก้แล้ว 2026-12-16 (sync-v2, `fix/s1-data-safety`)
- [x] ~~`TODAY_ISO` ค้างข้ามเที่ยงคืน~~ แก้แล้ว 2026-12-11 (`getTodayISO()` + `src/ui/dayRollover.ts`)
- [x] GitHub Actions เตือนว่า `actions/checkout@v4` และ `actions/setup-node@v4` ใช้ Node 20 ซึ่งเลิกสนับสนุนแล้ว (ตอนนี้ถูกบังคับรันบน Node 24) อัปเป็นเวอร์ชันที่รองรับ Node 24 (แตะ CI ต้องให้เจ้าของอนุมัติ) (เจอตอน CI รันแรกบน GitHub 2026-12-10) · ทำแล้ว 2026-12-11 (`fix/data-safety`: actions v7 + Node 26)
- [ ] `src/appContext.ts`: `state: any` และ `getCombinedTasksForDate(): any[]` → สร้าง type `AppState` / `Task` จริง ให้โมดูลที่แยกแล้วได้ประโยชน์จาก tsc เต็มที่ (จาก agy Neon review P1 split)
- [ ] โมดูลใน `src/views/` `src/ui/` ใช้ `document.getElementById(...)` โดยไม่เช็ก null (ผ่านได้เพราะไม่ได้เปิด `strictNullChecks`) ถ้าจะเปิด strict ให้ทำ helper กลางสำหรับหา element (จาก agy Neon review P1 split)
- [x] ~~E2E แบบไม่ใช้ demo~~ ทำแล้ว 2026-12-10: `e2e/persistence.spec.ts` (บันทึก+reload, undo, onboarding, รูป/lightbox/IndexedDB, นำเข้า JSON, ล้างข้อมูล+undo, เข้า/ออก demo จากแบนเนอร์) · ที่ยังขาด: cloud push/pull ทดสอบไม่ได้ถ้าไม่มี Firebase emulator (Auth + Firestore emulator ต้องติดตั้ง `firebase-tools` + Java, แตะ CI → ต้องให้เจ้าของอนุมัติ)
- [ ] E2E `smoke-actions` "บันทึกอารมณ์ 1 อัน" (desktop) เคย timeout 30s หนึ่งครั้งตอนเครื่องช้า (ทั้งชุดใช้ 1.6 นาที ปกติ ~55 วินาที) รันซ้ำ 5 รอบ + ทั้งชุด 2 รอบผ่าน ถ้าเจออีกใน CI ให้ดู trace
- [x] E2E รูปใน `persistence.spec.ts` รอ IndexedDB ด้วย `waitForTimeout(300)` ก่อน reload ถ้า CI ช้าแล้วล้ม ให้เปลี่ยนเป็น `expect.poll` อ่าน IndexedDB จนเจอคำบรรยาย · ทำแล้ว 2026-12-13 (`e2e/fixtures.ts`, `expect.poll`)
- [x] E2E ล้มได้เพราะเน็ตเครื่องสะดุด: ทุกเทสต์ถือว่า console error = ล้ม และหน้าเว็บโหลดของจากนอกเครื่อง (ฟอนต์/Firebase) พอเน็ตสะดุดจะได้ `net::ERR_NETWORK_CHANGED` / `ERR_CONNECTION_RESET` แล้วล้ม 5 ตัว (เจอ 1 ครั้ง 2026-12-10 รันซ้ำผ่าน) → ใน E2E บล็อก request ที่ออกนอก `localhost` ด้วย `page.route`, หรือกรองเฉพาะ `Failed to load resource` ของโดเมนภายนอก · ทำแล้ว 2026-12-13 (`e2e/fixtures.ts`, `expect.poll`)
- [ ] type ที่ยังหลวม: `setFabOpen(open)` (`src/ui/quickActions.ts`), `deferredInstallPrompt` ควรเป็น `BeforeInstallPromptEvent` (`src/ui/pwaInstall.ts`), พารามิเตอร์ของ `taskActions.ts` (จาก agy Neon review P1 split รอบ 3)
- [ ] `ui/toast.ts`: รีเซ็ต `lastUndoSnapshot` ใน `initToast()` ถ้าวันหนึ่ง `startApp()` ถูกเรียกซ้ำ (HMR/เทสต์) (จาก agy Neon review P1 split รอบ 3)
- [x] ~~PWA รีโหลดเองทุกแท็บตอน deploy ใหม่~~ แก้แล้ว 2026-12-11 (`registerType: 'prompt'` + `src/ui/appUpdate.ts` + `e2e/pwa-update.spec.ts`)
- [ ] ข้อความของผู้ใช้ถูกใส่ใน `innerHTML` โดยไม่ escape หลายที่ (เช่น คำบรรยายรูปใน `renderDailyPhotoMemories`, ชื่องาน, ชื่อหัวข้อ): พิมพ์ `<` หรือ `"` แล้วหน้าอาจเพี้ยน และไฟล์สำรองที่คนอื่นส่งให้อาจรันโค้ดได้ → มี helper `src/utils/escapeHtml.ts` แล้ว (S3-B ใช้ในหน้าสรุป) เหลือไล่ใช้ในหน้าอื่น (พบตอนทำ S2-A)
- [ ] `vercel.json`: `/assets/(.*)` + `/workbox-*.js` ใส่ `Cache-Control: public, max-age=31536000, immutable` (ตอนนี้ได้ `max-age=0`), เพิ่ม `X-Frame-Options: DENY` (กันฝังใน iframe), จำกัด SPA rewrite ไม่ให้จับพาธที่มีนามสกุลไฟล์ (ตอนนี้ `/nonexistent.png` ได้ 200 + HTML) · CSP เต็มรูปแบบทำทีหลัง ต้องไล่ allowlist Firebase/Google Fonts/data:/blob: ให้ครบ (แตะ deploy ต้องให้เจ้าของอนุมัติ) (จาก agy Neon deploy review 2026-12-10)
- [ ] deploy เก่า `vela-wine.vercel.app` ยังเปิดอยู่ (bundle เก่า) และยังอยู่ใน Firebase Auth authorized domains: ข้อมูลในเครื่องแยกตามโดเมน ถ้าเปิดทั้ง 2 โดเมนจะเขียน Firestore เดียวกันด้วยโค้ดคนละรุ่น → หลังย้ายมา `vela-n.vercel.app` ครบแล้ว ปิด/redirect โปรเจกต์เก่าและเอาโดเมนออกจาก authorized domains (จาก deploy 2026-12-10)
- [ ] `playwright.prod.config.ts` (E2E กับ production) ไม่ครอบ Google Sign-In, cloud sync, service worker/ออฟไลน์ และ HTTP header: ผ่านหมดได้ทั้งที่ล็อกอินบนโดเมนใหม่ใช้ไม่ได้ (เกิดจริงตอน deploy แรก) → เพิ่มเช็ค header + SW register (จาก agy Neon deploy review 2026-12-10)
- [x] ~~P2: contrast `text-zinc-400`, สี tracker นอกโทน, ปุ่มพื้นดำ, สีกราฟ~~ แก้แล้ว 2026-12-11 (`e2e/a11y.spec.ts` กันกลับมา)
- [x] `index.html` มี `maximum-scale=1, user-scalable=no` (ซูมไม่ได้): เอาออกได้เมื่อช่องกรอกบนมือถือเป็น 16px ไม่งั้น iPhone จะซูมเองตอนแตะช่อง
- [ ] ยังกดด้วยคีย์บอร์ดไม่ได้: แถวประวัติอารมณ์ (`data-jumpdate` ใน `views/mood.ts`) และกรอบว่างเพิ่มรูป (`#dropzoneEmptyPhoto`)
- [x] ช่องวันในปฏิทินเป็น `<div>` ใช้คีย์บอร์ดเลือกไม่ได้ และหน้าต่าง (modal) ยังไม่กัก focus ไว้ข้างใน
- [ ] pixel diff ของภาพหน้าจอ: ฟอนต์ Windows กับ Linux ใน CI ต่างกัน ต้องทำ baseline จาก CI เท่านั้น
- [ ] self-host ฟอนต์ IBM Plex (ไฟล์ `.woff2` ใน `public/` หรือ `@fontsource`): ออฟไลน์ได้ฟอนต์จริง และ E2E/ภาพหน้าจอใน CI ที่ตัดเน็ตจะใช้ฟอนต์จริง แทนฟอนต์สำรอง (จาก agy Neon review S0)
- [ ] E2E `clear all inside demo` ยังรอ `waitForTimeout(300)`: เปลี่ยนเป็น spy `IDBObjectStore.prototype.clear` / `delete` แล้วตรวจว่าโหมดตัวอย่างไม่เรียกเลย (จาก agy Neon review S0)

## sync-v2 (S1 ข้อ 3) งานต่อ / ข้อจำกัดที่ยอมรับ
- [ ] **ทาง ค-2:** ย้าย `todos` ไป subcollection `/life_os_states/{uid}/todos/{id}` (เขียนรายชิ้น ไม่ต้องส่ง root ทั้งก้อน, ไม่ชนเพดาน 1 MiB) เมื่อ root doc ใกล้ 300 KB หรือ todos ใกล้ 500
- [ ] ข้อมูลรายวัน (`days/{date}`) ยังไม่มี tombstone: ลบ mood check-in บนเครื่องหนึ่งอาจกลับมาจากอีกเครื่อง (union) และ "ล้างข้อมูลทั้งหมด" ลบ `/days` + `/photos` บน cloud แล้ว แต่เครื่องอื่นที่ปิดอยู่ยังเก็บสำเนาวันเก่าไว้ในเครื่อง (ไม่ส่งกลับขึ้น cloud)
- [ ] รูปที่ถูกลบบนเครื่องอื่นตอนเครื่องนี้ปิดอยู่ ยังค้างในเครื่องนี้ (ไม่ส่งกลับขึ้น cloud) จนกว่าจะลบเอง: รูปไม่มี tombstone
- [ ] ระยะเก็บเวลาติ๊กกิจวัตร (`completedAt`) และวันที่ติ๊กออก (`false`) ลดเหลือ 90 วัน (spec เดิม 400 วัน ได้ root doc ~445 KB เกินเป้า 300 KB) ติ๊กที่เก่ากว่า 90 วันชนกันจะใช้กติกา "ติ๊กชนะ"
- [ ] tombstone อายุเกิน 90 วันถูกล้าง: เครื่องที่ออฟไลน์นานกว่า 90 วันจะเอาชิ้นที่ลบไปแล้วกลับมา (แถว 8 ใน spec)
- [ ] ทดสอบ `firestore.rules` กับ Firestore emulator จริง (ตอนนี้ `firestore.rules.test.ts` เป็นตัวจำลองใน TypeScript + ตรวจข้อความ) ต้องใช้ Java 11+ (เครื่องนี้มี Java 8)
- [ ] E2E ของ cloud sync สองเครื่อง (ต้องใช้ Auth + Firestore emulator)
