# VELA · เวลาและสมดุลชีวิต (Firebase + Vercel Edition)

Personal Life OS สำหรับบันทึกเวลา อารมณ์ (64-Emotion Atlas) นิสัย กิจวัตร เป้าหมาย และความทรงจำประจำวัน พร้อมซิงค์ข้อมูลข้ามอุปกรณ์ผ่าน **Firebase Authentication + Cloud Firestore** และตั้งค่าให้พร้อม Deploy บน **Vercel**

## โครงสร้างโปรเจกต์
- `index.html` + `src/` — แอปพลิเคชัน Vite + TypeScript + Tailwind CSS v4 + Chart.js
  - `src/app.ts` state, sync, auth, demo และการประกอบชิ้นส่วน · `src/state/` state เริ่มต้น + โหลดในเครื่อง · `src/render.ts` สั่งวาดใหม่ · `src/views/` แต่ละหน้า · `src/ui/` modal และเครื่องมือ · `src/data/` ข้อมูลคงที่ · `src/utils/` logic ที่มี unit test
- `src/firebase.ts` & `src/services/cloudSync.ts` — การเชื่อมต่อ Firebase Auth (Google Sign-In) และ Firestore Real-time Sync
- `firebase-applet-config.json` — ค่าการเชื่อมต่อ Firebase (สามารถ Override ด้วย Environment Variables บน Vercel ได้)
- `firestore.rules` & `firebase-blueprint.json` — Security Rules และ Schema ของ Firestore
- `vercel.json` — การตั้งค่า Build, SPA Rewrite และ Headers สำหรับ Vercel

## วิธีรัน

### สิ่งที่ต้องมีก่อน
- Node.js (CI ใช้ Node 26) และ npm

### ติดตั้งและรันในเครื่อง
```bash
npm ci
npm run dev
```
เปิดเบราว์เซอร์ไปที่ `http://localhost:3000`

### คำสั่งตรวจสอบและ Build
- `npm test` — รัน unit test (`lifeMetrics`, `streaksAndReview`, `syncMerge`, `firestore.rules`)
- `npm run lint` — ตรวจ TypeScript type check (`tsc --noEmit`) และ ESLint (`eslint .`)
- `npm run build` — สร้างไฟล์สำหรับ production ลงในโฟลเดอร์ `dist`
- `npm run preview` — เปิดเซิร์ฟเวอร์จำลองเพื่อดูผลลัพธ์ของ `dist` ที่ `http://localhost:3000`

> หมายเหตุ: ค่า Firebase โหลดจาก `firebase-applet-config.json` โดยอัตโนมัติ ไม่ต้องตั้งค่า env ก่อนรัน (หากต้องการ override ให้กำหนดตามตัวอย่างใน `.env.example`)

## การ Deploy ขึ้น Vercel
1. อัปโหลดโปรเจกต์นี้ขึ้น GitHub / GitLab / Bitbucket (หรือใช้ `vercel` CLI)
2. Import โปรเจกต์ใน [Vercel Dashboard](https://vercel.com/new):
   - **Framework Preset**: `Vite` (ตรวจจับอัตโนมัติจาก `vercel.json`)
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. *(ตัวเลือกเสริม)* หากต้องการเปลี่ยนโปรเจกต์ Firebase ผ่าน Vercel Environment Variables สามารถกำหนดค่าตามไฟล์ `.env.example`
4. **สำคัญ — ตั้งค่า Authorized Domains ใน Firebase Console**:
   - ไปที่ **Firebase Console** → **Authentication** → **Settings** → **Authorized domains**
   - กด **Add domain** แล้วเพิ่มโดเมน Vercel ของคุณ (เช่น `your-app.vercel.app`) เพื่อให้ปุ่ม **เข้าสู่ระบบด้วยบัญชี Google** ทำงานบนเว็บจริงได้
