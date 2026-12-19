# ความคืบหน้า roadmap VELA

ทำตามลำดับ ทำต่อจากส่วนแรกที่ยังไม่ติ๊ก · ติ๊กแล้ว = โค้ดเสร็จและ CI เขียว ต้องเช็คเองว่า PR ถูก merge แล้วก่อนเริ่มส่วนถัดไป

- [x] **S1-ปิด**: [PR #4](https://github.com/phakhaphonsssss-design/vela-n/pull/4) (19 ธ.ค. 2026)
- [ ] **S2-A**: service worker เขียนเอง + shortcut + แชร์รูป (`feat/s2a-sw-capture`)
- [ ] **S2-B**: สั่น, โหลดเร็ว, การ์ดค่ำ, a11y (`feat/s2b-fast-friendly`)
- [ ] **S3-A**: engine สถิติ (`feat/s3a-insight-engine`)
- [ ] **S3-B**: หน้าสรุปใหม่ + การ์ดรายเดือน (`feat/s3b-summary`)
- [ ] **S4-A**: spec แจ้งเตือน + ขั้นตอน console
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
- [ ] merge PR #4

## บันทึกถึงส่วนถัดไป
- **S2-A:** เทสต์ที่ใช้ service worker จริงห้ามใช้ `context.route()` (รวม `blockExternal` ใน `e2e/fixtures.ts`) เพราะ SW ใหม่จะค้างที่ `activating` ให้ทำแบบ `e2e/pwa-update.spec.ts` ที่บล็อกเน็ตด้วย `--host-resolver-rules`
- **S5-C:** `firebase.json` ใช้ database ที่มีชื่อ ไม่ใช่ `(default)` ต้องตั้ง emulator ให้ตรง
