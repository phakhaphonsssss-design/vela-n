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
- [ ] มีทั้ง `bun.lock` และ `package-lock.json` ตัดสินใจลบ `bun.lock` (เช็คว่า Vercel ใช้ npm)
