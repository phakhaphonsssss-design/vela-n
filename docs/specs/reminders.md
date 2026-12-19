# Spec: แจ้งเตือนตอนแอปปิด (S4-A)

สถานะ: **รอเจ้าของอนุมัติ** · ตรวจเอกสารทางการ 19 ธ.ค. 2026 · ยังไม่มีโค้ด
ต้องตัดสินใจ: ข้อ 2 (SDK) · ต้องทำเอง: ข้อ 10 (console)

## 1. ภาพรวม
```
ปุ่ม "เปิดแจ้งเตือน" → ลงทะเบียนกับ FCM → /life_os_states/{uid}/pushTokens/{0-4}
GitHub Actions ทุก 30 นาที ช่วงค่ำ → send-reminders.mjs (firebase-admin) → FCM → src/sw.ts → แตะ → หน้าบันทึกอารมณ์
```
- ส่งเมื่อครบทุกข้อ: ถึงเวลาที่ตั้ง, วันนี้ยังไม่บันทึกอารมณ์, วันนี้ยังไม่ได้ส่งให้เครื่องนี้
- ไม่เกินวันละ 1 ครั้ง**ต่อเครื่อง** (เปิดไว้ 2 เครื่องจะได้เครื่องละ 1)
- ข้อความเดียว ไม่พูดถึง streak: "วันนี้เป็นยังไงบ้าง แตะเพื่อบันทึกอารมณ์"

## 2. ต้องตัดสินใจ: วิธีลงทะเบียนเครื่อง
แผนเดิมใช้ `getToken()` แต่เอกสารล่าสุดระบุว่า **เลิกแนะนำแล้วและจะถูกถอดในอนาคต** (ยังไม่ประกาศวัน) ตัวแทนคือ `register()` + `onRegistered()` ซึ่งใช้รหัสเครื่อง (Firebase Installation ID, FID) และต้องใช้ Firebase SDK 12.14 ขึ้นไป (ตอนนี้ 11.10)

ขนาด app + auth + firestore (gzip) ที่ต้องโหลดตอนเปิดแอป วัดเอง:

| เวอร์ชัน | ขนาด | หมายเหตุ |
|---|---|---|
| 11.10.0 (ปัจจุบัน) | 134.5 kB | ไม่มี `register()` |
| **12.14.0** | **131.7 kB** | เวอร์ชันแรกที่มี `register()` |
| 12.15–12.19 | ~194 kB | 12.17.x มี[บั๊กล็อกอินแบบ popup](https://github.com/firebase/firebase-js-sdk/issues/10264) |
| 13.5.1 (ล่าสุด) | 204.8 kB | |

| | A: `getToken()` บน 11.10 | B: `register()` บน 12.14.0 |
|---|---|---|
| ข้อดี | ไม่แตะเวอร์ชันของ auth/sync | API ปัจจุบัน, FID ใช้เป็นตัวระบุได้ตรงๆ, SDK แจ้งเองเมื่อรหัสเปลี่ยน |
| ข้อเสีย | ต้องย้ายภายหลัง และ SDK ก็ต้องอัปตอนนั้นอยู่ดี | major upgrade กระทบ auth/sync · ต้องล็อกเวอร์ชันไว้ ไม่ได้การแก้ใน 12.15+ |

**แนะนำ B** โดยแยกเป็น commit แรกของ S4-B ที่คุณอนุมัติเอง และล็อก `12.14.0` พอดี (ไม่มี `^`)
- ลองกับสำเนาของ repo แล้ว: lint, build, unit 98 และ E2E 215 ผ่าน (ข้าม 3 ข้อเฉพาะจอ) · ก้อน Firebase ตอนเปิดแอป 134.8 → 132.8 kB และก้อน messaging แยกออกมาได้ 9.1 kB ไม่โหลดตอนเปิด
- **เทสต์อัตโนมัติไม่ครอบการล็อกอิน Google และ sync จริง** เพราะ E2E ตัด Firebase ออก คุณต้องลองล็อกอินและ sync ที่ `localhost:3000` ก่อนอนุมัติ commit นั้น ถ้าพังให้ถอยมาแบบ A
- 12.15+ เปลี่ยน referrer policy ของ auth เพื่อรองรับการจำกัด API key ตามโดเมน (งานใน BACKLOG) 12.14.0 ไม่มีส่วนนี้ ต้องทดสอบก่อนจำกัด key

## 3. ข้อมูลใน Firestore
`/life_os_states/{uid}/pushTokens/{slot}`

| ฟิลด์ | ชนิด | ความหมาย |
|---|---|---|
| `token` | string 1–512 | FID (แบบ B) หรือ FCM token (แบบ A) |
| `tz` | string 1–64 | เช่น `Asia/Bangkok` จากเบราว์เซอร์ |
| `remindAt` | `HH:MM` | เวลาที่อยากให้เตือน |
| `lastSentDate` | `''` หรือ `YYYY-MM-DD` | script เขียนเท่านั้น |
| `createdAt`, `updatedAt` | timestamp | `updatedAt` = ครั้งล่าสุดที่เครื่องนี้เปิดแอป |

**ไม่เกิน 5 เครื่อง:** rules นับเอกสารไม่ได้ จึงให้ชื่อเอกสารเป็นได้แค่ `0`–`4` มีที่เก็บ 5 ช่องพอดี rules บังคับได้จริง · แอปเลือกช่องที่มี `token` ของเครื่องนี้ → ช่องว่าง → ถ้าเต็ม ลบช่องที่ `updatedAt` เก่าสุดแล้วสร้างใหม่ ผ่าน transaction กันสองเครื่องแย่งช่องเดียวกัน

**rules** (ไม่แตะกฎเดิม)
- อ่าน: เจ้าของเท่านั้น · เขียน/ลบ: เจ้าของที่ยืนยันอีเมลแล้ว และมีเอกสารแม่
- `slot` ตรง `^[0-4]$` · `hasAll` + `hasOnly` 6 ฟิลด์ข้างบน ตรวจชนิดและขนาด
- create: `lastSentDate == ''`, เวลาทั้งสองเป็น `request.time` · update: แก้ได้แค่ `token`, `tz`, `remindAt`, `updatedAt`
- ข้อจำกัด: `firestore.rules.test.ts` เป็นแบบจำลองกฎใน TypeScript + เช็คข้อความในไฟล์ ไม่ได้รันกฎจริง การรันจริงมากับ emulator ใน S5-C

## 4. ฝั่งแอป
- ปุ่มอยู่ในหน้าต่างบัญชีและการตั้งค่า **ขอสิทธิ์ตอนกดเท่านั้น** ต้องล็อกอินก่อน (ไม่งั้น script ไม่มีข้อมูลให้ดู) ซ่อนในโหมดตัวอย่าง
- เวลาเลือกได้ 17:00–23:00 ทีละ 30 นาที เริ่มที่ 20:30 พร้อมบอกว่า "อาจช้ากว่าเวลาที่ตั้ง"
- สถานะที่ต้องมี: ปิด / เปิด / เบราว์เซอร์บล็อกสิทธิ์ (บอกวิธีเปิดคืน) / ไม่รองรับ / iPhone ที่ยังไม่ติดตั้งแอป (แสดงวิธีเพิ่มลงหน้าจอหลัก ต้อง iOS 16.4+)
- เครื่องที่เปิดไว้: ลงทะเบียนซ้ำตอนเปิดแอป ไม่เกินวันละครั้ง หลังหน้าแรกแสดงแล้ว เพื่ออัปเดต `token`, `tz`, `updatedAt`
- **ปิด / ออกจากระบบ:** ยกเลิก push subscription ในเครื่องก่อน (ทำได้แม้ออฟไลน์) แล้วลบเอกสาร ต้องทำ**ก่อน** sign-out ไม่งั้นไม่มีสิทธิ์ลบ · **ล้างข้อมูลทั้งหมด:** ลบครบทั้ง 5 ช่อง · สองส่วนนี้แตะ auth/sync → อนุมัติแยก commit
- โหลดเร็ว: `manualChunks` ใน `vite.config.ts` รวม Firebase ทุกตัวไว้ในก้อนที่โหลดตอนเปิด ต้องแยก `messaging` + `installations` ออกและโหลดด้วย dynamic import

## 5. Service worker
- เขียน `push` และ `notificationclick` เองใน `src/sw.ts` ไม่ import Firebase เข้า SW
- **ข้อความอยู่ในโค้ดของ SW** payload ส่งแค่ `{ type: 'mood-reminder' }` ถ้ากุญแจรั่ว คนอื่นจึงเปลี่ยนข้อความหรือลิงก์ไม่ได้
- ทุก push ต้องแสดงแจ้งเตือนเสมอ (กฎของเบราว์เซอร์) `tag: 'mood-reminder'` กันซ้อน
- แตะแล้ว: มีหน้าต่าง VELA เปิดอยู่ → โฟกัสแล้วเปิดหน้าบันทึกอารมณ์โดยไม่รีโหลด (กันข้อความที่พิมพ์ค้างหาย) · ไม่มี → เปิด `/?action=mood`

## 6. ตัวส่ง `scripts/send-reminders.mjs`
1. เปิดฐานข้อมูลด้วย `firestoreDatabaseId` จาก `firebase-applet-config.json` (ไม่ใช่ `(default)`)
2. อ่าน `collectionGroup('pushTokens')` ไม่มี filter (ไม่ต้องสร้าง index, ยืนยันตอนรันจริงครั้งแรก) จำกัด 500 เอกสารต่อรอบ
3. `updatedAt` เก่ากว่า 30 วัน → ลบ ไม่ส่ง (ไม่ตามเตือนคนที่เลิกใช้)
4. หา "วันนี้" และ "ตอนนี้" ตาม `tz` · `tz` ผิด → ข้าม
5. ผ่านเมื่อ `remindAt ≤ ตอนนี้`, `lastSentDate ≠ วันนี้` และ `days/{วันนี้}.moods` ว่างหรือไม่มีเอกสาร
6. **จองก่อนส่ง:** transaction ตั้ง `lastSentDate = วันนี้` แล้วค่อยส่ง ส่งไม่สำเร็จชั่วคราว → คืนค่าเดิมให้รอบหน้าลองใหม่ · ถ้าโปรแกรมล้มกลางทาง วันนั้นจะไม่ได้ ยอมพลาดดีกว่าเตือนซ้ำ
7. `TTL` = วินาทีที่เหลือถึงเที่ยงคืนของผู้ใช้ (ค่าเริ่มต้นของ FCM คือ 4 สัปดาห์ เครื่องที่ปิดอยู่จะได้เตือนของวันเก่า) · `Urgency: high`
8. ลบเอกสารเมื่อได้ `messaging/installation-id-not-registered` หรือ `messaging/registration-token-not-registered` · `INVALID_ARGUMENT` **ไม่ลบ** เพราะอาจเป็น payload เราผิดเองแล้วลบเครื่องทุกคน
9. **log เฉพาะจำนวน** (เช็ค/ส่ง/ลบ/ผิดพลาด + รหัส error) เพราะ log ของ repo public ใครก็อ่านได้ ห้ามมี uid, token, วันที่รายคน หรือข้อความ error ดิบ

ส่วนตัดสินใจเป็น pure function รับเวลาและฐานข้อมูลเข้ามา ทดสอบได้โดยไม่ต้องมี Firebase

## 7. GitHub Actions
**`reminders.yml`**
```yaml
on:
  schedule:
    - cron: '7,37 17-23 * * *'
      timezone: Asia/Bangkok
  workflow_dispatch:
permissions: { contents: read }
concurrency: { group: reminders, cancel-in-progress: false }
```
- 14 รอบต่อวัน (17:07–23:37) เลี่ยงนาที 0 เพราะเป็นช่วงที่ GitHub ช้าที่สุด รอบที่ช้าหรือถูกข้าม รอบถัดไปส่งแทน · ตั้ง 20:30 จะได้ราว 20:37 หรือช้ากว่า
- `tz` ใช้หาว่า "วันนี้" คือวันไหนเท่านั้น คนที่อยู่ไกลจากเวลาไทยอาจไม่ได้ตรงช่วงค่ำของเขา
- `firebase-admin` (14.x, Node 22+) อยู่ใน `scripts/package.json` + lockfile แยก ติดตั้งด้วย `npm ci --ignore-scripts` ไม่ปนกับแอปและ Vercel
- secret อยู่ใน `env` ของ step ที่รัน script step เดียว ไม่มี trigger จาก PR

**`keepalive.yml`** เดือนละ 2 ครั้ง, `actions: write`: GitHub ปิด schedule ของ repo public ที่ไม่มีความเคลื่อนไหว 60 วัน ซึ่งรวมถึงไฟล์นี้เอง จึงรัน `gh workflow enable` ให้**ทั้งสองไฟล์** · เอกสาร GitHub ไม่ได้ยืนยันว่าวิธีนี้เริ่มนับ 60 วันใหม่ (มีแค่[โปรเจกต์อื่นที่ใช้วิธีนี้](https://github.com/PhrozenByte/gh-workflow-immortality)) ถ้าแจ้งเตือนหายไปนาน ให้เช็คหน้า Actions ก่อน

## 8. กุญแจและความเสี่ยง
service account ใหม่เฉพาะงานนี้ มี 2 role:

| role | ใช้ทำ | ทำไมไม่น้อยกว่านี้ |
|---|---|---|
| Firebase Cloud Messaging API Admin | ส่งแจ้งเตือน | role ที่ Google แนะนำสำหรับตัวส่ง |
| Cloud Datastore User | อ่าน mood, เขียน `lastSentDate`, ลบเครื่องเสีย | Viewer เขียนไม่ได้ |

**ข้อแลกเปลี่ยน:** Cloud Datastore User ข้าม rules และจำกัดรายคอลเลกชันไม่ได้ **ถ้ากุญแจรั่ว คนที่ได้ไปอ่าน แก้ และลบบันทึกกับรูปของผู้ใช้ทุกคนได้** สิ่งที่ลดความเสี่ยง: อยู่ใน GitHub Secret ที่เดียว, ใช้ใน step เดียว, ลบไฟล์ในเครื่อง, ไม่พิมพ์ลง log · **ถ้าสงสัยว่ารั่ว:** ลบ key ใน Google Cloud ทันที แล้วสร้างใหม่

ทางเลือกที่ไม่มีกุญแจถาวร: Workload Identity Federation (GitHub ขอสิทธิ์ชั่วคราวทุกครั้งที่รัน) ปลอดภัยกว่า แต่ตั้งค่า console ยากกว่า spec นี้ใช้ JSON key ตามแผน ย้ายภายหลังได้โดยไม่แก้แอป ถ้าอยากใช้ตั้งแต่แรก **บอกก่อนทำข้อ 10 ขั้น 3**

## 9. เกณฑ์ผ่านของ S4-B
- unit: ถึงเวลา/ยังไม่ถึง, บันทึกแล้ว, ส่งแล้ววันนี้, `tz` ต่างกันและข้ามเที่ยงคืน, เครื่องเสียถูกลบ, `INVALID_ARGUMENT` ไม่ลบ, ส่งพลาดคืนค่า, log ไม่มี uid/token
- rules: เจ้าของ, คนอื่น, ช่อง `5`, ฟิลด์เกิน, ขนาดเกิน, แก้ `lastSentDate` เอง
- ขนาด JS ตอนเปิดแอปไม่เพิ่มจากก้อน messaging
- มือถือจริง: กด Run workflow → ได้แจ้งเตือนใน 1 นาที · บันทึกอารมณ์แล้วกดอีกครั้ง → ไม่ได้ · ออกจากระบบแล้ว → ไม่ได้
- ก่อน push: `git log -p` และทั้ง repo ไม่มี `private_key` หรืออีเมลของ service account

## 10. ขั้นตอน console (เจ้าของทำ ~15 นาที)
ใช้บัญชี Google ที่เป็นเจ้าของ Firebase และเช็คมุมบนทุกหน้าว่าโปรเจกต์คือ `gen-lang-client-0387502662` ชื่อเมนูอาจต่างเล็กน้อย

**ขั้น 1: เปิด API 3 ตัว** เปิดแต่ละลิงก์ ถ้าเห็นปุ่ม **Enable** ให้กด ถ้าเห็น **Manage** แปลว่าเปิดแล้ว
- [ ] [Firebase Cloud Messaging API](https://console.cloud.google.com/apis/library/fcm.googleapis.com?project=gen-lang-client-0387502662)
- [ ] [FCM Registration API](https://console.cloud.google.com/apis/library/fcmregistrations.googleapis.com?project=gen-lang-client-0387502662)
- [ ] [Firebase Installations API](https://console.cloud.google.com/apis/library/firebaseinstallations.googleapis.com?project=gen-lang-client-0387502662)
- [ ] เปิด[หน้า Credentials](https://console.cloud.google.com/apis/credentials?project=gen-lang-client-0387502662) → กดชื่อ API key ของเว็บ (Browser key) → ดู **API restrictions** ถ้าเป็น "Restrict key" ให้ติ๊ก FCM Registration API กับ Firebase Installations API เพิ่มแล้ว Save ถ้าเป็น "Don't restrict key" ไม่ต้องทำอะไร

**ขั้น 2: สร้าง VAPID key**
- [ ] เปิด[หน้า Cloud Messaging](https://console.firebase.google.com/project/gen-lang-client-0387502662/settings/cloudmessaging) → เลื่อนไป **Web configuration** → **Web Push certificates** → **Generate key pair**
- [ ] คัดลอกข้อความยาวในช่อง **Key pair** ส่งให้ Claude ในแชตได้ ตัวนี้เป็นกุญแจ**สาธารณะ** (จะอยู่ในโค้ดโดยตรง ไม่ต้องตั้ง env ใน Vercel) **อย่ากดดูหรือส่ง private key**

**ขั้น 3: สร้าง service account**
- [ ] เปิด[หน้า Service Accounts](https://console.cloud.google.com/iam-admin/serviceaccounts?project=gen-lang-client-0387502662) → **Create service account**
- [ ] ชื่อ `vela-reminders` → **Create and continue**
- [ ] **Select a role** → ค้น `Firebase Cloud Messaging API Admin` → เลือก (ไม่ใช่ตัวที่ไม่มีคำว่า API)
- [ ] **Add another role** → ค้น `Cloud Datastore User` → เลือก → **Continue** → **Done**

**ขั้น 4: สร้าง JSON key**
- [ ] กดที่อีเมลของ `vela-reminders` → แท็บ **Keys** → **Add key** → **Create new key** → **JSON** → **Create** ไฟล์จะลงโฟลเดอร์ Downloads **อย่าย้ายเข้า `D:\Vela` และอย่าส่งให้ใครรวมถึง Claude**
- [ ] ถ้าขึ้นว่าสร้าง key ไม่ได้เพราะนโยบายองค์กร ให้หยุดแล้วบอก Claude จะเปลี่ยนไปใช้ Workload Identity Federation

**ขั้น 5: ใส่ใน GitHub**
- [ ] เปิดไฟล์ JSON ด้วย Notepad → Ctrl+A → Ctrl+C
- [ ] เปิด[หน้าสร้าง secret](https://github.com/phakhaphonsssss-design/vela-n/settings/secrets/actions/new) → Name: `FIREBASE_SERVICE_ACCOUNT` → วางใน Secret → **Add secret**

**ขั้น 6: ลบไฟล์**
- [ ] ปิด Notepad → เลือกไฟล์ใน Downloads → **Shift+Delete** (ลบถาวร ไม่ผ่านถังขยะ)
- [ ] คัดลอกข้อความอื่นสักคำทับ clipboard · ถ้าเปิดประวัติ clipboard ไว้ กด Win+V แล้วลบรายการนั้นด้วย

## แหล่งอ้างอิง
[FCM Web](https://firebase.google.com/docs/cloud-messaging/web/get-started) · [ย้ายจาก token ไป FID](https://firebase.google.com/docs/cloud-messaging/migrate/tokens-to-fids) · [ดูแล registration](https://firebase.google.com/docs/cloud-messaging/manage-tokens) · [อายุข้อความ](https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan) · [สิทธิ์ของ FCM](https://firebase.google.com/docs/cloud-messaging/control-access) · [firebase-admin release notes](https://firebase.google.com/support/release-notes/admin/node) · [GitHub schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
