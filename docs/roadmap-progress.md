# ความคืบหน้า roadmap VELA

ทำตามลำดับ ทำต่อจากส่วนแรกที่ยังไม่ติ๊ก · ติ๊กแล้ว = โค้ดเสร็จและ CI เขียว ต้องเช็คเองว่า PR ถูก merge แล้วก่อนเริ่มส่วนถัดไป

- [x] **S1-ปิด**: [PR #4](https://github.com/phakhaphonsssss-design/vela-n/pull/4) (merge แล้ว 19 ธ.ค. 2026)
- [x] **S2-A**: service worker เขียนเอง + shortcut + แชร์รูป, [PR #5](https://github.com/phakhaphonsssss-design/vela-n/pull/5) (merge แล้ว 19 ธ.ค. 2026)
- [x] **S2-B**: สั่น, โหลดเร็ว, การ์ดค่ำ, a11y, [PR #6](https://github.com/phakhaphonsssss-design/vela-n/pull/6) (merge แล้ว 19 ธ.ค. 2026)
- [x] **S3-A**: engine สถิติ ([spec](specs/insights.md)), [PR #7](https://github.com/phakhaphonsssss-design/vela-n/pull/7) (merge แล้ว 19 ธ.ค. 2026)
- [x] **S3-B**: หน้าสรุปใหม่ + การ์ดเดือน, [PR #8](https://github.com/phakhaphonsssss-design/vela-n/pull/8) (merge แล้ว 19 ธ.ค. 2026)
- [ ] **S4-A**: [spec แจ้งเตือน](specs/reminders.md) + ขั้นตอน console, [PR #9](https://github.com/phakhaphonsssss-design/vela-n/pull/9) (เขียนแล้ว รอเจ้าของอนุมัติและทำ console)
- [ ] **S4-B**: โค้ดแจ้งเตือน (`feat/s4-reminders`)
- [ ] **S5-A**: headers, CSP, Lighthouse CI (`chore/s5a-headers-ci`)
- [ ] **S5-B**: type แทน `any` (`refactor/s5b-types`)
- [ ] **S5-C**: เทสต์กับ Firebase emulator (`test/s5c-emulator`, ข้ามได้ถ้ายังไม่มี Java 21)
- [ ] **S5-D**: README, case study, resume (`docs/s5d-portfolio`)

## สิ่งที่เจ้าของต้องทำ
### S1-ปิด
- [ ] `npx -y firebase-tools@latest login`
- [ ] `npm run deploy:rules` (โค้ด S1 อยู่ใน `main` แล้ว จึงควรทำทันที)
- [ ] ทดสอบตาม [`docs/testing/two-device.md`](testing/two-device.md)
- [x] merge PR #4

### S2-A
- [x] merge PR #5
- [ ] ลองบน Android ตามขั้นตอนใน PR #5 (ใช้เว็บจริงได้แล้ว ไม่ต้องปิด Vercel Authentication): กดค้างไอคอน และแชร์รูปจากแกลเลอรี

### S2-B
- [ ] ดูภาพหน้าจอใน artifact ของ CI
- [ ] Android: รู้สึกสั่นตอนบันทึกอารมณ์ / ติ๊กนิสัย / ทำงานเสร็จ และปิดได้ในตั้งค่า
- [ ] iPhone (ถ้ามี): แตะช่องกรอกแล้วหน้าไม่ซูมเอง และใช้สองนิ้วซูมได้
- [x] merge PR ของ S2-B

### S3-A
- [x] merge PR ของ S3-A (หน้าจอยังไม่เปลี่ยน นอกจากโหมดตัวอย่างที่ยาวขึ้นเป็น 12 สัปดาห์)

### S3-B
- [ ] ดูภาพหน้าจอ `summary-*` และ `month-card-*` ใน artifact ของ CI
- [ ] อ่าน insight ของข้อมูลจริงตัวเอง แล้วบอกว่าตัวเลขหรือประโยคไหนแปลก
- [ ] Android: กด "การ์ดเดือนนี้" แล้วแชร์ได้
- [x] merge PR ของ S3-B

### S4-A
- [ ] เลือก SDK แบบ A หรือ B ([spec ข้อ 2](specs/reminders.md)) และอนุมัติ spec
- [ ] ทำ console ตาม spec ข้อ 10 แล้วส่ง VAPID key **สาธารณะ** ให้ Claude (ห้ามส่ง JSON key)
- [ ] `npm run deploy:rules` ของ S1 ให้เสร็จก่อน S4-B

## บันทึกถึงส่วนถัดไป
- **ทุกส่วน:** เทสต์ที่ใช้ service worker จริงห้ามใช้ `context.route()` (รวม `blockExternal` ใน `e2e/fixtures.ts`) เพราะ SW ใหม่จะค้างที่ `activating` ให้ import จาก `e2e/pwaSite.ts`
- **S2-A ยืนยันแล้วบนเว็บจริง:** `POST /share-target` ได้ 303 ไป `/?action=share-failed` (ลอง 0–12 MB)
- **โหลดเร็ว (S2-B):** 270.1 → 193.5 kB gzip (−28%) ไม่ถึงเป้า 40% เพราะ Firebase 134 kB ต้องโหลดตอนเปิด ถ้าจะเลื่อนต้องแก้ auth/sync (อยู่ใน BACKLOG รออนุมัติ)
- **S4-B:** `/?action=mood` พร้อมใช้จากแจ้งเตือนแล้ว
- **S5-C:** `firebase.json` ใช้ database ที่มีชื่อ ไม่ใช่ `(default)` ต้องตั้ง emulator ให้ตรง
