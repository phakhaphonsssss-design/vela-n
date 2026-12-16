---
status: อนุมัติแล้ว (พร้อมลงมือทำตามมติ 6 ข้อ + อุดช่องโหว่ 4 จุด)
sprint: S1 ข้อ 3
updated: 2026-12-16
---
# sync-v2: merge รายชิ้น + tombstone + offline safety

> **สถานะ:** เจ้าของอนุมัติมติครบทั้ง 6 ข้อ (ข้อ 9) และอนุมัติให้อุดช่องโหว่จากโค้ดจริงเพิ่ม 4 จุด (ข้อ 1.2 & ข้อ 3.7) ลงมือทำทีละขั้นตามลำดับในข้อ 11 (1 ขั้น = 1 commit, รอเจ้าของอนุมัติก่อน commit ทุกขั้น)

## 1. ปัญหาตอนนี้ (อ่านจากโค้ดจริง)

### 1.1 ปัญหาหลักด้านการ merge และ tombstone (P1–P7)

| # | ปัญหา | ที่มา | ผลที่เห็น |
|---|---|---|---|
| P1 | trackers / routines / todos ใช้ **"cloud ชนะทั้งก้อน"** ถ้า cloud มีอย่างน้อย 1 ชิ้น | `src/utils/syncMerge.ts:152-154` | มือถือ offline เพิ่มงาน A, คอมเพิ่มงาน B → มือถือ online แล้วดึงข้อมูล ได้ [B] อย่างเดียว **A หาย** |
| P2 | หลัง merge ข้อมูลจาก cloud แล้ว **ไม่ส่งผล merge กลับขึ้น cloud** | `src/app.ts:189` `saveState(true, …)` (`true` = ข้าม cloud) | ของที่มีแค่ในเครื่องนี้ ไม่ขึ้นไปถึงอีกเครื่อง จนกว่าจะมีการแก้ครั้งถัดไป |
| P3 | การเขียน root doc **ทับทั้ง array** | `src/services/cloudSync.ts:148` `updateDoc(docRef, rootFields)` | การเขียนที่ค้างอยู่ตอน offline (SDK เก็บคิวไว้) จะถูกส่งตอน online แล้วทับของอีกเครื่อง |
| P4 | ลบของไม่มีร่องรอย | `taskActions.ts:88-90`, `delegatedActions.ts:141` (`filter`) | merge แยกไม่ออกว่า "อีกเครื่องลบแล้ว" หรือ "เครื่องนี้ยังไม่เคยเห็น" → พอแก้ P1 ด้วยการรวม ของที่ลบจะกลับมา |
| P5 | `restDays` รวมแบบ union | `src/utils/syncMerge.ts:147` | ยกเลิกวันพักบนเครื่องหนึ่งแล้ว อีกเครื่องเอากลับมา |
| P6 | sanitize ของ tracker สร้าง object ใหม่ทีละฟิลด์ | `src/utils/lifeMetrics.ts:229` | ฟิลด์ใหม่ (`updatedAt` และฟิลด์ในอนาคต) ถูกตัดทิ้ง |
| P7 | sanitize ตัด todos ด้วย `slice(0, 500)` | `src/utils/lifeMetrics.ts:269` | ถ้ามีของที่ถูกลบปนอยู่ใน array ของที่ยังใช้อยู่อาจถูกตัดทิ้งเงียบๆ |

### 1.2 ช่องโหว่จากโค้ดจริงที่ตรวจพบเพิ่มและอุดพร้อมกันใน S1 (Fix-1 ถึง Fix-4)

| รหัส | ปัญหา | ที่มา | ผลที่เห็น |
|---|---|---|---|
| **Fix-1** | คิวออฟไลน์ Firestore ยิงทับ Cloud ก่อนดึงข้อมูล | `src/app.ts:141-152, 197-219`, `src/services/cloudSync.ts:148` | เมื่อแก้ขณะ `!navigator.onLine` แล้วยิง `cloudSync.pushState` คิว `persistentLocalCache` จะยิง `updateDoc` ทับทั้ง array ตอนกลับมาออนไลน์ ทับงานที่อีกเครื่องทำไว้แล้วปิดจอไป |
| **Fix-2** | `subscribeState` ส่ง Partial Slice โดยไม่ระบุชนิด | `src/services/cloudSync.ts:455-529`, `src/app.ts:173-195, 595-597` | (1) หากเทียบ diff เพื่อส่ง root กลับโดยไม่รู้ชนิด slice ตอนได้ `'days'` หรือ `'photos'` (ที่ไม่มี `todos`) จะยิง root กลับมั่ว (2) การ union รูปทำให้รูปที่ถูกลบบนอีกเครื่องไม่หายจากเครื่องนี้ |
| **Fix-3** | นำเข้า JSON ทับ state เดิม + รูปหายหลังรีโหลด | `src/app.ts:530-552` | นำเข้าแบบทับทั้งก้อนลบงานที่สร้างหลังวันสำรอง และเรียก `saveState()` โดยไม่รอ `whenLocalPhotosReady()` และไม่ส่ง `{ fullSync: true, photosChanged: true }` ทำให้รูปไม่ลง IndexedDB และไม่ขึ้น Cloud |
| **Fix-4** | `reflection.factors` หายตอนซิงก์ & รูปเกิน 250 KB ถูกทิ้งเงียบๆ | `src/utils/syncMerge.ts:123-129`, `src/views/journal.ts:13-44` | (1) แตะปุ่มปัจจัยแวดล้อมอย่างเดียว (ไม่พิมพ์ข้อความ) ถูกตัดทิ้งตอน merge (2) บีบอัดรูปครั้งเดียวที่ `960px / 0.76` อาจได้ `dataUrl > 250,000` ตัวอักษรแล้วโดน sanitizer ตัดทิ้งเงียบๆ |

**สรุป:** แก้แค่ฟังก์ชัน merge ไม่พอ ต้องแก้ครบทั้ง 4 ชั้นพร้อมกันคือ (1) ประทับเวลาแก้ไขรายชิ้น + ร่องรอยการลบ (`deleted`) (2) merge รายชิ้นแบบ slice-aware (3) ทางเขียนที่กันคิวออฟไลน์และส่งผลรวมกลับขึ้น cloud (4) ความปลอดภัยข้อมูลในเครื่อง (JSON merge, photo persistence, adaptive compression)

## 2. ขอบเขต
**ทำในรอบนี้ (S1 ข้อ 3):**
- `trackers`, `routines` (รวม `completedDates` / `completedAt`), `todos`, `restDays`, และ map `deleted` ใน root doc
- อุดช่องโหว่ Fix-1 ถึง Fix-4 (offline guard + pull-before-push, slice-aware remote apply + photo deletion sync, JSON backup merge + IndexedDB/cloud photo persistence, `reflection.factors` merge fix, adaptive JPEG compression `<= 245,000` ตัวอักษร)

**ไม่ทำในรอบนี้ (จดไว้ใน `BACKLOG.md`):**
- ข้อมูลรายวัน (`days/{date}`: logs, moods, reflection) ใช้ merge รายวันเดิมที่ทำงานอยู่แล้ว ข้อจำกัดที่ยอมรับ: ลบ mood check-in บนเครื่องหนึ่งอาจกลับมาจากอีกเครื่อง (union)
- `sectionPrefs`, `onboardingDone` (ค่าตั้งค่า ใช้แบบเดิม)
- ย้าย `todos` ไป subcollection `/todos/{id}` (ทาง ค-2) จดแผนไว้ใน `BACKLOG.md` สำหรับรอบหลัง

## 3. โมเดลข้อมูล

### 3.1 เวลาแก้ไขรายชิ้น
ทุก `tracker` / `routine` / `todo` มี optional `updatedAt?: number` (ms ของเครื่องที่แก้)
- item เก่าที่ไม่มี `updatedAt` ถือว่า `0` (ไม่ต้อง migrate ล่วงหน้า)
- **กันนาฬิกาช้า (Clock-Skew Behind):** เวลาที่ประทับ = `Math.max(now, prevTimestamp + 1)` ทำให้การแก้ใหม่ชนะเวอร์ชันที่มันแก้ต่อมาเสมอ แม้นาฬิกาเครื่องนี้ช้ากว่าอีกเครื่อง
- **กันนาฬิกาเร็วเกิน (Clock-Skew Ahead):** ตอน merge เวลาใดๆ ที่เกิน `now + 1 วัน` (`86_400_000 ms`) ให้บีบเป็น `now + 1 วัน` (ไม่ให้เครื่องที่ตั้งปีผิดชนะตลอดไป และการแก้ครั้งถัดไปบนเครื่องที่เวลาถูกจะชนะได้ด้วยกฎ `prev + 1`)

### 3.2 ประทับเวลาที่ไหน: เทียบความต่างจาก Baseline ตอน `saveState`
มีจุดที่แก้ข้อมูลกลุ่มนี้อย่างน้อย 12 จุด (`taskModal.ts`, `taskActions.ts`, `today.ts`, `trackerModal.ts`, `delegatedActions.ts`, `onboarding.ts`, `presetLibrary.ts`, undo ใน `toast.ts`, นำเข้า JSON, ล้างข้อมูล) การประทับทีละจุดพลาดง่าย จึงรวมศูนย์ที่เดียวใน pure module `src/utils/itemStamps.ts`:
- เก็บ **ภาพล่าสุดที่บันทึก** (`StampBaseline`) ของ `trackers`, `routines`, `todos`, และ `restDays`:
  - สำหรับ item lists: `Map<id, { canonical: string; updatedAt: number; completedDates?: Record<string, boolean>; completedAt?: Record<string, number> }>`
  - สำหรับ `restDays`: `Set<string>` + snapshot ของ `restDaysAt`
- ทุกครั้งที่ `saveState()` (เมื่อไม่ใช่โหมดตัวอย่าง และไม่ใช่ระหว่าง `isApplyingRemoteState`) เทียบ state ปัจจุบันกับ baseline:
  - ชิ้นที่เนื้อหาต่าง (เทียบ canonical JSON โดยตัด `updatedAt`, `completedDates`, `completedAt` ออกสำหรับ routine และตัด `updatedAt` ออกสำหรับ tracker/todo) หรือเป็นของใหม่ → ประทับ `updatedAt = Math.max(now, prevUpdatedAt + 1)`
  - สำหรับ `routines`: เทียบ `completedDates` รายวันกับ baseline — วันที่เพิ่งถูกติ๊ก (`true`) หรือเพิ่งถูกติ๊กออก (`false` / หายไปจาก `completedDates`) ให้ตั้ง `completedAt[date] = Math.max(now, prevCompletedAt + 1)` และเมื่อติ๊กออกให้เก็บ `completedDates[date] = false` (หรือเช็กผ่าน `completedAt` + `completedDates`) เพื่อให้ merge แยกได้ว่า "เพิ่งติ๊กออก" ต่างจาก "ไม่เคยติ๊ก" (พร้อมตัดวันเก่ากว่า 400 วัน)
  - id ที่หายไปจาก list → สร้าง tombstone ใน `state.deleted.<kind>[id] = Math.max(now, prevUpdatedAt + 1)`
  - id ที่มี tombstone แต่กลับมาใน list (เช่น undo การลบ) → ประทับ `updatedAt = Math.max(now, deletedAt + 1)` และลบ id นั้นออกจาก `state.deleted.<kind>`
  - สำหรับ `restDays`: วันที่เพิ่งเพิ่มเข้าหรือเพิ่งลบออกจาก `state.restDays` เทียบกับ baseline → บันทึก `state.deleted.restDaysAt[date] = Math.max(now, prevRestDayAt + 1)`
- **กฎ Baseline ที่ห้ามผิด:**
  - baseline เริ่มจาก state ที่โหลดตอนเปิดแอป (`loadLocalState()`) **ห้ามเริ่มจากว่าง** ไม่อย่างนั้น `saveState` ครั้งแรกหลังรีโหลดจะประทับเวลาใหม่ให้ทุกชิ้น แล้วสำเนาเก่าจะทับการแก้ของอีกเครื่อง
  - หลังรับข้อมูลจาก cloud แล้ว merge เสร็จ ต้องตั้ง baseline ใหม่เป็นผล merge (ไม่อย่างนั้นของจากอีกเครื่องจะถูกนับเป็นการแก้ของเครื่องนี้)
  - **undo หลังรับข้อมูลจาก cloud:** ล้าง undo snapshot ใน `applyRemotePayload` เมื่อผล merge ทำให้ state ในเครื่องเปลี่ยนจริง (ไม่ให้ปุ่ม undo ที่ค้างอยู่เอา state ก่อน merge กลับมาทับการแก้/การลบของอีกเครื่อง)
- เป็น pure functions ใน `src/utils/itemStamps.ts` ทดสอบด้วย unit test ได้เต็ม 100%

### 3.3 ที่เก็บ Tombstone (มติ ก = ทาง A · ล็อกชื่อคีย์ `deleted.restDaysAt`)
tombstone มีอายุเก็บ **90 วัน** (`90 * 86_400_000 ms`) นับจากเวลาที่ลบ แล้วล้างทิ้งอัตโนมัติ

เพิ่ม optional field `deleted` ใน root doc `/life_os_states/{userId}`:
```ts
export interface DeletedTombstones {
  trackers: Record<string, number>;    // { [trackerId]: deletedAtMs }
  routines: Record<string, number>;    // { [routineId]: deletedAtMs }
  todos: Record<string, number>;       // { [todoId]: deletedAtMs }
  restDaysAt: Record<string, number>;  // { [YYYY-MM-DD]: lastToggledAtMs }
}
```
- **ข้อดี:** แอปเวอร์ชันเก่าไม่เห็น field นี้และไม่พัง, ไม่กินโควตา `500 / 120 / 60` ของ list ใช้งานจริง
- **เพดานใน sanitizer และ `firestore.rules`:**
  - `deleted` เป็น optional key บน root doc (อยู่ใน `hasOnly` และ `affectedKeys().hasOnly`, **ไม่ใส่ใน `hasAll`** เพื่อให้ doc เก่าที่ไม่มี `deleted` และแอปเวอร์ชันเก่ายังผ่าน 100%)
  - คีย์ย่อยที่อนุญาตภายใน `deleted`: เฉพาะ `['trackers', 'routines', 'todos', 'restDaysAt']`
  - เพดานจำนวนคีย์ในแต่ละ sub-map:
    - `deleted.trackers`: `<= 200`
    - `deleted.routines`: `<= 300`
    - `deleted.todos`: `<= 1000` (รองรับกรณีผู้ใช้ที่มี 500 todos กดล้างข้อมูลทั้งหมดโดยไม่ชนเพดาน)
    - `deleted.restDaysAt`: `<= 400`
  - เมื่อเกินเพดานใน sanitizer ให้คัดเก็บรายการที่ timestamp **ใหม่ที่สุด** ไว้เสมอ (ไม่ทิ้งการลบครั้งล่าสุด)

### 3.4 `restDays` (มติ ข = ทาง 1)
- คง `restDays: string[]` ตาม rules เดิม (แอปเก่ายังอ่านได้) + ใช้ `deleted.restDaysAt: { [YYYY-MM-DD]: ms }` เก็บเวลาที่ตั้งหรือยกเลิกวันพักวันนั้นครั้งล่าสุด
- กติกา merge รายวัน:
  - ถ้าอย่างน้อยหนึ่งฝั่งมี `restDaysAt[d] > 0` (หลังบีบ clock-skew `<= now + 1 วัน`): ฝั่งที่เวลาใหม่กว่าตัดสินว่าวัน `d` อยู่ใน `restDays` หรือไม่ · ถ้าเวลาเท่ากันเป๊ะและฝั่งหนึ่งตั้งเป็นวันพัก อีกฝั่งไม่ตั้ง ให้ถือว่า `true` (เป็นวันพัก) เพื่อให้ commutative (`merge(L,R) == merge(R,L)`)
  - ถ้าทั้งสองฝั่งไม่มี `restDaysAt[d]` (ข้อมูลเก่าก่อน v3): ใช้ union แบบเดิม
  - ล้าง `restDaysAt[d]` ที่เก่ากว่า 90 วัน (วันพักใน `restDays` ยังคงอยู่ตามเพดาน 400 วันเดิม)

### 3.5 เก็บฟิลด์ที่ไม่รู้จัก & ตัดประวัติ routine เก่า
- `sanitizeLifeOsPayload`: สำหรับ `trackers`, `routines`, `todos` ให้ **คัดลอก object เดิมทั้งก้อนก่อน (`{ ...raw }`)** แล้วค่อยตรวจ/บีบเฉพาะฟิลด์ที่รู้จัก (ไม่สร้าง object ใหม่ทีละฟิลด์) เพื่อรักษา `updatedAt`, `completedAt`, และฟิลด์ในอนาคต
- สำหรับ `routines`: ตัดคีย์ใน `completedDates` และ `completedAt` ที่เก่ากว่า **400 วัน** (ตามมติ ค-1) เพื่อคุมขนาด root doc ไม่ให้โตไม่จำกัด
- merge เลือก "ชิ้นที่ชนะทั้งชิ้น" (รวมฟิลด์ที่ไม่รู้จัก) ไม่ผสมฟิลด์จากสองฝั่ง ยกเว้น `routines[].completedDates` / `completedAt` ที่ merge รายวัน (ข้อ 4.5)

### 3.6 ต้องอยู่รอดในเครื่องด้วย ไม่ใช่แค่บน cloud
`updatedAt`, `completedAt`, และ `deleted` ต้องผ่านทุกจุดที่อ่าน/เขียน/สร้าง state:
- `buildDefaultState` & `loadLocalState` (`src/state/localState.ts`): มีค่าเริ่มต้น `deleted: { trackers: {}, routines: {}, todos: {}, restDaysAt: {} }` และรักษาค่าที่โหลดจาก `localStorage`
- `buildCloudPayload` & `applyRemotePayload` (`src/app.ts`): ส่งต่อและอัปเดต `state.deleted`
- `extractRootPayload` & `ensureRootDoc` (`src/services/cloudSync.ts`): อ่าน/เขียน `deleted` และอัปเดต `SCHEMA_VERSION = 3`
- `sanitizeLifeOsPayload` & `LifeOsCloudPayload` (`src/utils/lifeMetrics.ts`): รองรับและตรวจ `deleted`, รักษาฟิลด์ที่ไม่รู้จักของ items, ตัดประวัติ routine > 400 วัน

### 3.7 รายละเอียดการอุดช่องโหว่ 4 จุด (Fix-1 ถึง Fix-4)
1. **Fix-1 (Offline Guard + Pull-Before-Push):**
   - ใช้คีย์ `localStorage` ชื่อ `vela_pending_sync` (`'1'` เมื่อมีการบันทึกขณะออฟไลน์หรือ push ไม่สำเร็จ)
   - ใน `src/app.ts`: ใน `saveState` / `scheduleCloudPush` / `pushStateToCloud` หาก `typeof navigator !== 'undefined' && navigator.onLine === false` **ห้ามเรียก `cloudSync.pushState`** ให้บันทึก `localStorage.setItem('vela_pending_sync', '1')` แทน
   - เมื่อเกิด event `window` `'online'` (หรือตอน `onAuthChange` เมื่อออนไลน์และมี flag `vela_pending_sync === '1'`):
     1. รอ `whenLocalPhotosReady()` ให้รูปใน IndexedDB อยู่ใน `state.photos` ครบก่อน
     2. เรียก `cloudSync.pullState` → `applyRemotePayload(remote, 'full')` เพื่อผสานข้อมูลจาก cloud กับการแก้ตอนออฟไลน์
     3. เรียก `pushStateToCloud(true)` ส่งผลรวมขึ้น cloud (root + days + photos) แล้วค่อยลบ `vela_pending_sync` เมื่อส่งสำเร็จ
2. **Fix-2 (Slice-Aware Remote Apply & Photo Deletion Sync):**
   - นิยาม `export type RemoteSlice = 'root' | 'days' | 'photos' | 'full';`
   - `cloudSync.subscribeState(user, onData)` ส่ง `(payload, slice)` เป็น `'root'`, `'days'`, หรือ `'photos'` · ส่วน `pullState` ส่งเข้า `applyRemotePayload(remote, 'full')`
   - ใน `mergeCloudPayloads(localRaw, remoteRaw, options)`:
     - `slice === 'days'`: ผสานเฉพาะ `logs`, `moods`, `reflections`, `dayUpdatedAt` (คง root และ photos เดิมของเครื่องนี้ไว้ทั้งหมด)
     - `slice === 'photos'`: คง root และ days เดิมของเครื่องนี้ไว้ทั้งหมด · ซิงก์ `photos` ให้ตรงกับ snapshot ของ cloud (ลบรูปที่หายจาก cloud ออกตามจริง) **ยกเว้น** รูปที่ `id` อยู่ใน `protectedLocalPhotoIds` (คือรูปที่เพิ่งเพิ่มและยังอยู่ใน `pendingChangedPhotos` หรือเครื่องยังมี `vela_pending_sync === '1'`)
     - `slice === 'root'`: ผสาน `trackers`, `routines`, `todos`, `restDays`, `deleted`, `sectionPrefs`, `onboardingDone` (คง days และ photos เดิม ยกเว้นมีข้อมูล legacy v1 inline ใน remote)
     - `slice === 'full'` (ค่าเริ่มต้นเมื่อไม่ส่ง options): ผสานครบทุกส่วน โดย `photos` ใช้ union เพื่อไม่ให้รูปที่เพิ่มตอนออฟไลน์หายก่อน push
   - ใน `applyRemotePayload(remote, slice)`: การเทียบ canonical root diff เพื่อส่ง root กลับขึ้น cloud (ข้อ 5) ทำงานเฉพาะเมื่อ `slice === 'root' || slice === 'full'` เท่านั้น
3. **Fix-3 (JSON Backup Import Merge + Photo Persistence):**
   - ใน `src/app.ts` ตอนนำเข้าไฟล์สำรอง `.json` (มติ ง = โหมด "รวม"):
     1. รอ `await whenLocalPhotosReady()` ก่อนผสาน
     2. ใช้ฟังก์ชันผสานแบบ "รวม" (pure function ที่ทดสอบได้): ประทับ `importTs = Math.max(Date.now(), maxExistingTs + 1)` ให้ชิ้นที่มาจากไฟล์สำรอง (`trackers`, `routines` + `completedDates`, `todos`, `restDays`, `dayUpdatedAt`) เพื่อให้เวอร์ชันในไฟล์ชนะของซ้ำ id และชนะ tombstone เก่า แต่**ไม่ลบ**งาน/นิสัย/บันทึก/รูปที่ผู้ใช้สร้างไว้หลังวันสำรอง และไม่สร้าง tombstone ของชิ้นที่ไม่อยู่ในไฟล์
     3. อัปเดต baseline ให้ตรง state หลังผสาน แล้วเรียก `saveState(false, { fullSync: true, photosChanged: true })` เพื่อให้รูปบันทึกลง IndexedDB และส่ง `/days` + `/photos` + root ขึ้น Firestore ครบ
4. **Fix-4 (`reflection.factors` & Adaptive Photo Compression):**
   - ใน `src/utils/syncMerge.ts`: เงื่อนไขเก็บ `mergedReflections[d]` ต้องตรวจ `(merged.reflection.factors && merged.reflection.factors.length > 0)` ร่วมกับ `tags`, `win`, `gratitude`
   - ใน `src/views/journal.ts`: `compressImageFile` วนลูปบีบอัดแบบ adaptive (`quality`: `0.76 -> 0.62 -> 0.48`, และถ้ายังเกินลด `maxDim`: `960 -> 768 -> 640`, พร้อม fallback สุดท้าย `480 @ 0.42`) จนกว่า `dataUrl.length <= 245000` เสมอ (ต่ำกว่าเพดาน `CLOUD_LIMITS.MAX_PHOTO_DATA_URL_LENGTH = 250000` และ `firestore.rules` `260000`)

## 4. กติกา merge (pure functions ใน `src/utils/syncMerge.ts`)
สำหรับแต่ละ id ในทั้งสองฝั่งของ `trackers` / `routines` / `todos`:
1. มีฝั่งเดียว → เก็บไว้ (เว้นแต่ข้อ 3)
2. มีทั้งสองฝั่ง → `updatedAt` (หลังบีบ clock-skew `<= now + 1 วัน`) ใหม่กว่าชนะทั้งชิ้น · เท่ากัน → เลือกแบบตายตัว (เทียบ canonical JSON ที่เรียง key แล้วด้วย `a < b ? -1 : a > b ? 1 : 0`) ให้ทั้งสองเครื่องได้ผลเดียวกันทุกทิศ (`merge(L,R) == merge(R,L)`)
3. มี tombstone → ถ้า `deletedAt >= updatedAt` ของชิ้นที่ชนะ = ลบ (เก็บ tombstone ไว้) · ถ้า `updatedAt > deletedAt` (แก้ใหม่กว่าลบ ตามมติ ฉ) = เก็บชิ้นนั้นไว้และลบ id ออกจาก tombstone
4. tombstone สองฝั่ง: รวมกัน เอา `deletedAt` ที่ใหม่กว่า (หลังบีบ clock-skew) · ล้างรายการที่ `now - deletedAt > 90 วัน`
5. **`routines[].completedDates` & `completedAt`:** ติ๊กคนละวันบนสองเครื่องต้องไม่หาย จึง merge รายวัน:
   - สำหรับแต่ละ `dateKey` ใน `local` หรือ `remote`: เปรียบเทียบ `completedAt[dateKey]` (ไม่มีถือว่า `0`, บีบ clock-skew)
   - ฝั่งที่ `completedAt[dateKey]` ใหม่กว่าชนะ (ถ้าชนะด้วยค่า `false` ให้เก็บเป็น `false` ใน `completedDates` พร้อมเวลาใน `completedAt` เพื่อไม่ให้เครื่องอื่นที่ยังเป็น `true` เวลาเก่ากว่าเอากลับมา; หรือเช็ก `completedDates[d] === true` ใน UI — **หมายเหตุ:** ตรวจแล้วว่า UI (`routines.ts` / `taskActions.ts`) เช็ก truthy `r.completedDates?.[d]` ดังนั้น `false` แสดงผลเป็น "ยังไม่ติ๊ก" ถูกต้อง)
   - ถ้า `completedAt[dateKey]` เท่ากัน: `true` ชนะ `false` (commutative)
   - ตัดคีย์ที่เก่ากว่า 400 วันออก
   - ฟิลด์อื่นของ routine (ชื่อ, เวลา, ความถี่ ฯลฯ) ใช้กฎข้อ 2
6. ลำดับใน list: ยึดลำดับเดิมของฝั่งที่มีชิ้นใหม่กว่า (หรือถ้าเท่ากันเรียงลำดับอย่างตายตัว) แล้วต่อด้วยชิ้นที่มีเฉพาะอีกฝั่ง เพื่อให้ลำดับ tracker บนหน้าจอคงที่และ `merge(L,R)` กับ `merge(R,L)` ให้เนื้อหาตรงกัน

## 5. ทางเขียน (แก้ P2, P3, Fix-1, Fix-2)
1. หลัง `applyRemotePayload(remote, slice)` merge เสร็จ:
   - เมื่อ `slice === 'root' || slice === 'full'` เท่านั้น: เทียบ root ของ `merged` กับ `remote` ด้วย canonical JSON (เรียง key ทุกชั้น และเรียง list ตาม `id`)
   - ถ้าต่างจาก `remote` และเครื่องกำลังออนไลน์ (`navigator.onLine !== false`) → ตั้งเวลาส่ง root กลับขึ้น cloud (`scheduleCloudPush()` ด้วย `syncRoot: true`)
   - เมื่อ `slice === 'full'`: หากเครื่องนี้มีข้อมูลวัน (`days`) หรือรูป (`photos`) ที่ต่างจาก remote (เช่น สร้างตอนออฟไลน์) หรือมี `vela_pending_sync === '1'` ให้ส่งผลรวมขึ้น cloud ด้วย
2. ชิ้นที่เขียนขึ้น cloud = ผล merge ล่าสุดเสมอ ไม่ใช่ state ก่อน merge
3. กันส่งไปมาไม่จบ: unit test จำลองสองเครื่องรับ-ส่งกันต้องหยุดส่ง (converge) ภายใน 2 รอบ
4. `runTransaction` สำหรับ root doc: ยังไม่ทำในรอบนี้ (ใช้ไม่ได้ตอนออฟไลน์) กติกาข้อ 1–3 + Fix-1 ทำให้ผลลัพธ์ตรงกันในที่สุดภายในหนึ่งรอบ snapshot

## 6. ขนาด root doc (มติ ค = ทาง ค-1)
วัดจากข้อมูลตัวอย่าง (`buildDemoDataset`, JSON UTF-8):

| ชนิด | ขนาดเฉลี่ยต่อชิ้น | เพดาน rules | กรณีเต็มเพดาน |
|---|---|---|---|
| todo | ~230 B (+~25 B `updatedAt`) | 500 | ~125 KB |
| routine | ~300 B + `completedDates`/`completedAt` (ตัดที่ 400 วัน) | 120 | กิจวัตรรายวัน 400 วัน ~16 KB/ชิ้น |
| tracker | ~150 B | 60 | ~10 KB |
| `deleted` tombstones (ทาง A) | ~30 B | trackers 200 / routines 300 / todos 1000 / restDaysAt 400 | 300 ชิ้น ~9 KB (เต็มเพดาน ~55 KB) |

**แนวทางที่อนุมัติ (ค-1):**
- คง `trackers`, `routines`, `todos`, `restDays`, `deleted` ไว้ใน root doc
- ล้าง tombstone ที่เก่ากว่า 90 วัน + ตัด `completedDates` / `completedAt` ของ routine ที่เก่ากว่า 400 วัน
- เพิ่ม unit test ยืนยันกรณีหนัก (200 todos, 20 routines รายวัน 400 วัน, 60 trackers, 300 tombstones) มีขนาด JSON UTF-8 **< 300 KB** (ขีดจำกัด Firestore 1 MiB)
- แสดง `console.warn` ถ้าขนาด root payload เกิน 200 KB
- จดแผนย้าย `todos` ไป subcollection (ค-2) ลงใน `BACKLOG.md`

## 7. แอปเวอร์ชันเก่าที่ยังเปิดอยู่
แถบ "มีเวอร์ชันใหม่" ต้องกดเองถึงจะอัปเดต แอปเก่าบนอีกเครื่องอาจยังเปิดอยู่ชั่วคราว:
- เห็นข้อมูลจาก cloud แบบ "cloud ชนะทั้งก้อน" (ได้ชิ้นใหม่ครบ ไม่พังเพราะ `deleted` เป็น optional field)
- แก้แล้วส่งชิ้นที่ไม่มี `updatedAt` (= 0) → แพ้การแก้จากแอปใหม่เสมอ
- **ไม่มีข้อมูลหายถาวร** · กำหนด `SCHEMA_VERSION = 3` และขั้นตอน rollout: **Deploy `firestore.rules` ขึ้น Firebase ก่อน แล้วอัปเดตแอปทุกเครื่องก่อนใช้งานจริง**

## 8. นำเข้าไฟล์สำรอง และ ล้างข้อมูล
- **ล้างข้อมูลขณะล็อกอิน (มติ จ):** ลบทุกเครื่องผ่าน tombstone (`deleted` จะบันทึกทุก id ที่หายไปจากการรีเซ็ตเป็น `buildDefaultState()`) + ปรับข้อความยืนยันใน `openSafetyConfirm` ให้ระบุชัดว่า:
  `"ข้อมูลจะถูกลบในทุกอุปกรณ์ที่ล็อกอินบัญชีนี้ (หากต้องการลบเฉพาะเครื่องนี้ ให้ออกจากระบบก่อน)"`
- **นำเข้าไฟล์สำรอง JSON (มติ ง + Fix-3):** โหมด **"รวม" (Merge)** — รอ `whenLocalPhotosReady()`, ผสานข้อมูลในไฟล์เข้ากับ state ปัจจุบันโดยประทับเวลาของที่นำเข้าให้ใหม่กว่าของเดิม (ไม่ลบงานที่สร้างหลังวันสำรอง) แล้วเรียก `saveState(false, { fullSync: true, photosChanged: true })`

## 9. มติที่เจ้าของอนุมัติแล้ว (ครบทั้ง 6 ข้อ)
| รหัส | เรื่อง | มติที่อนุมัติ |
|---|---|---|
| **ก** | ที่เก็บ tombstone | **ทาง A:** เพิ่ม optional map `deleted` ใน root doc (คีย์: `trackers`, `routines`, `todos`, `restDaysAt`) |
| **ข** | `restDays` | **ทาง 1:** เก็บเวลาตั้ง/ยกเลิกล่าสุดรายวันใน `deleted.restDaysAt: { [dateKey]: ms }` |
| **ค** | ขนาด root doc | **ทาง ค-1:** คงใน root + ล้าง tombstone > 90 วัน + ตัด routine `completedDates`/`completedAt` > 400 วัน + test หนักสุด < 300 KB + จด ค-2 ลง `BACKLOG.md` |
| **ง** | นำเข้าไฟล์สำรอง | **โหมด "รวม" (Merge):** ชิ้นในไฟล์ประทับเวลาใหม่ชนะซ้ำ id แต่ไม่ลบงานใหม่หลังวันสำรอง + รูปลง IndexedDB และขึ้น Cloud ครบ |
| **จ** | ล้างข้อมูลขณะล็อกอิน | **ลบทุกเครื่อง** ด้วย tombstone + ข้อความยืนยันระบุชัดว่าลบทุกเครื่องที่ล็อกอินบัญชีนี้ |
| **ฉ** | แก้หลังลบ (ออฟไลน์) | **การแก้ใหม่กว่าชนะ** (`updatedAt > deletedAt` ชิ้นกลับมาและลบออกจาก tombstone) |

## 10. ตารางกรณีชนกันและกรณีอุดช่องโหว่ (ทุกแถว = unit test)
`L` = เครื่องนี้, `R` = cloud/อีกเครื่อง, `t` = เวลา ms

| # | สถานการณ์ | L | R | ผลที่ต้องได้ |
|---|---|---|---|---|
| 1 | เพิ่มคนละชิ้น (มือถือ offline A, คอม B) | A@10 | B@20 | A และ B |
| 2 | แก้ชิ้นเดียวกันสองเครื่อง | X"อ่าน"@10 | X"อ่าน 20 หน้า"@20 | X จาก R |
| 3 | แก้ชิ้นเดียวกัน เวลาเท่ากัน | X"ก"@10 | X"ข"@10 | ผลเดียวกันทั้งสองทิศ (`merge(L,R) == merge(R,L)`) |
| 4 | ลบเครื่องหนึ่ง อีกเครื่องไม่ได้แตะ | (ไม่มี X) + tomb X@30 | X@10 | X ถูกลบ, tomb คงอยู่ |
| 5 | ลบเครื่องหนึ่ง อีกเครื่องแก้**ก่อน**ลบ | tomb X@30 | X@20 | X ถูกลบ |
| 6 | ลบเครื่องหนึ่ง อีกเครื่องแก้**หลัง**ลบ (offline) | tomb X@30 | X@40 | X กลับมา และลบ tomb X ออก (มติ ฉ) |
| 7 | undo การลบ | X@50 (หลัง undo) | tomb X@30 | X กลับมา และลบ tomb X ออก |
| 8 | ออฟไลน์นาน 100 วัน แล้วกลับมา | X@10 (ไม่ได้แตะ) | tomb X อายุ 100 วัน ถูกล้างแล้ว | X **กลับมา** = ข้อจำกัดที่ยอมรับ (จดในเอกสาร) |
| 9 | นาฬิกาเครื่อง L ช้า 1 ชม. แก้ต่อจากของ R | X@R+1 (ตามข้อ 3.1) | X@R | L ชนะ |
| 10 | นาฬิกาเครื่อง R ตั้งเป็นปีหน้า | X@10 | X@ปีหน้า | R ชนะ แต่เวลาถูกบีบเป็น `now+1 วัน`; การแก้ครั้งถัดไปบน L (`prev+1`) ชนะได้ |
| 11 | item เก่าไม่มี `updatedAt` ทั้งสองฝั่ง | X"ก"(ไม่มี) | X"ข"(ไม่มี) | ทั้งคู่ = 0 → กติกาเท่ากัน (#3) ผลตรงกันทั้งสองทิศ |
| 12 | แอปเก่าแก้ (ไม่มี `updatedAt`) vs แอปใหม่แก้ | X@0 | X@20 | X จาก R |
| 13 | ฟิลด์ที่ไม่รู้จัก | X{…, futureField}@20 | X@10 | `futureField` อยู่ครบหลัง sanitize และ merge |
| 14 | routine ติ๊กคนละวัน | rt `completedDates{d1}@d1=10` | rt `completedDates{d2}@d2=20` | ติ๊กทั้ง d1 และ d2 |
| 15 | routine ติ๊กออกวันเดียวกัน | `d1=false@30` | `d1=true@20` | d1 ไม่ติ๊ก |
| 16 | วันพัก: ตั้งเครื่องหนึ่ง ยกเลิกอีกเครื่อง (มติ ข) | d ตั้ง@10 (`restDaysAt[d]=10`) | d ยกเลิก@20 (`restDaysAt[d]=20`) | d ไม่เป็นวันพัก |
| 17 | นำเข้า backup เก่า (มติ ง โหมด "รวม") | ชิ้นใน backup ประทับ@100 | ชิ้นที่เพิ่มหลังวันสำรอง@50 | ทั้งสองอยู่ ชิ้นซ้ำ id ได้เวอร์ชัน backup |
| 18 | ล้างข้อมูลขณะล็อกอิน (มติ จ) | tomb ทุกชิ้น@100 | ทุกชิ้น@<=90 | ว่างทั้งสองเครื่อง |
| 19 | todos ใกล้เพดาน 500 + tombstone | 499 ชิ้น + 50 tomb | — | ไม่มีชิ้นที่ยังใช้อยู่ถูกตัด (P7) |
| 20 | สองเครื่องรับ-ส่งกันหลัง merge | — | — | หยุดส่งภายใน 2 รอบ (ข้อ 5.3) |
| 21 | baseline หลังรับจาก cloud | ชิ้นจาก R | — | `saveState` ครั้งถัดไปไม่ประทับเวลาใหม่ให้ชิ้นที่ไม่ได้แก้ |
| 22 | รีโหลดแล้วยังไม่แก้อะไร | state จาก localStorage | — | `saveState` ครั้งแรกไม่ประทับเวลาใหม่ให้ชิ้นใดเลย (baseline เริ่มจาก state ที่โหลด) |
| 23 | ลบตอน offline → รีโหลด → online | tomb X (ใน localStorage) | X@10 | X ยังถูกลบ (tombstone รอดการรีโหลด ข้อ 3.6) |
| 24 | undo หลังรับข้อมูลจาก cloud | undo snapshot ก่อน merge | R แก้ Y@50 + ลบ Z@50 | undo ถูกล้าง · Y และการลบ Z ไม่ถูกทับ |
| 25 | `reflection.factors` อย่างเดียว (Fix-4) | `{ factors: ['caffeine'] }` | `{}` | `factors` อยู่ครบหลัง merge ไม่หาย |
| 26 | Slice-aware merge (Fix-2) | local มี todos + photos P1, P2(pending) | `'days'` / `'photos'` (ไม่มี P1) / `'root'` | `'days'` ไม่แตะ root · `'photos'` ลบ P1 แต่เก็บ P2 · `'root'` ไม่ล้าง days/photos |
| 27 | ขนาด root payload หนักสุด (มติ ค-1) | 200 todos + 20 routines × 400 วัน + 60 trackers + 300 tombstones | — | JSON UTF-8 < 300 KB และตัด `completedDates`/`completedAt` > 400 วัน |
| 28 | Adaptive photo compression (Fix-4) | ภาพรายละเอียดสูงที่ `960 / 0.76` เกิน 245 KB | — | ลด `quality`/`maxDim` อัตโนมัติจน `dataUrl.length <= 245000` |

นอกจากนี้: rules test สำหรับ optional field `deleted` ใน `firestore.rules.test.ts`: เจ้าของเท่านั้น, เป็น map ที่คีย์อยู่ใน `['trackers', 'routines', 'todos', 'restDaysAt']`, จำกัดขนาด sub-maps, doc เดิมที่ไม่มี `deleted` ยังเขียนได้ 100%

## 11. ลำดับงาน 7 ขั้น (1 ขั้น = 1 commit, หยุดรอเจ้าของอนุมัติก่อน commit ทุกขั้น)
1. **ขั้น 1:** อัปเดต `docs/specs/sync-v2.md` ให้ครบมติ 6 ข้อ + ช่องโหว่ Fix-1–4 + ล็อกชื่อ `deleted.restDaysAt`
2. **ขั้น 2:** `src/utils/itemStamps.ts` + `src/utils/itemStamps.test.ts`: pure baseline diffing, clock-skew protection, routine `completedAt`, `restDaysAt` (แถว 7, 9, 21, 22)
3. **ขั้น 3:** `src/utils/syncMerge.ts` + `src/utils/syncMerge.test.ts`: `mergeItemLists`, routine `completedDates`/`completedAt`, `restDays`/`restDaysAt`, tombstones, slice-aware `'root'|'days'|'photos'|'full'`, `reflection.factors`, canonical root diff, JSON merge helper, ขนาด payload < 300 KB (แถว 1–20, 23, 25–27) + **Blind Cross-Review (`research` subagent)**
4. **ขั้น 4:** `src/utils/lifeMetrics.ts` + `src/state/localState.ts` + `src/views/journal.ts` (+ unit tests): เก็บฟิลด์ที่ไม่รู้จักของ items, ตัดประวัติ routine > 400 วัน, ค่าเริ่มต้น `deleted`, adaptive photo compression `<= 245,000` ตัวอักษร (แถว 13, 19, 27, 28)
5. **ขั้น 5:** `firestore.rules` (**เขียนผ่าน `firestore-rules-author` subagent**) + `firebase-blueprint.json` + `firestore.rules.test.ts`: optional `deleted` map ใน `hasOnly` และ `affectedKeys().hasOnly` + **Blind Cross-Review (`research` subagent)**
6. **ขั้น 6:** `src/services/cloudSync.ts`: `SCHEMA_VERSION = 3`, อ่าน/เขียน `deleted`, ส่งชนิด slice (`'root' | 'days' | 'photos'`) ใน `subscribeState`
7. **ขั้น 7:** `src/app.ts` + `e2e/persistence.spec.ts` + `security_spec.md` + `BACKLOG.md`: เชื่อมทุกส่วน (offline guard + pull-before-push, baseline, undo clear, canonical push-back, JSON merge + photo persist, clear-all message) + E2E ลบตอนออฟไลน์แล้วรีโหลดไม่กลับมา & นำเข้า JSON แบบรวมแล้วงานใหม่+รูปยังอยู่หลังรีโหลด + **Blind Cross-Review (`research` subagent)**

ด่านอัตโนมัติในทุกขั้น: `npm test`, `npm run lint`, `npm run build` (และ `npm run test:e2e` ในขั้นที่แตะ runtime/UI และขั้นสุดท้าย)

## 11.1 สิ่งที่โค้ดทำต่างจาก spec ข้างบน (รอเจ้าของอนุมัติ, 16 ธ.ค.)
เจอระหว่างลงมือทำ โค้ดใน `fix/s1-data-safety` ทำตามข้อนี้แล้ว ถ้าไม่อนุมัติข้อไหนให้บอก จะแก้กลับ
1. **เวลาติ๊กกิจวัตรเก็บ 90 วัน ไม่ใช่ 400 วัน (มติ ค):** `completedAt` และวันที่ติ๊กออก (`false`) เก็บ 90 วัน ส่วนวันที่ติ๊ก (`true`) ยังเก็บ 400 วัน เหตุผล: ตามตัวเลขข้อ 6 เดิม 20 กิจวัตร × 400 วัน ได้ root doc ~445 KB เกินเป้า 300 KB · ผลข้างเคียง: ติ๊กที่เก่ากว่า 90 วันชนกันจะใช้กติกา "ติ๊กชนะ"
2. **แถว 11 ไม่สลับทิศได้ (ชิ้นที่ไม่มีเวลาแก้ทั้งสองฝั่ง):** ชิ้นที่บันทึกก่อน sync-v2 ใช้กติกาเดิม "cloud ชนะ" และชิ้นไม่มีเวลาที่มีแค่ในเครื่องนี้ (ขณะที่ cloud มีรายการอยู่) ถือว่าถูกลบด้วยแอปเวอร์ชันเก่าแล้ว เหตุผล: ครั้งแรกหลังอัปเดต ทุกชิ้นยังไม่มีเวลา ถ้าตัดสินด้วยเนื้อหาจะสุ่มเลือกระหว่างสำเนาเก่าในมือถือกับฉบับใหม่บน cloud และของที่ลบด้วยแอปเก่าจะกลับมา · cloud เป็นศูนย์กลางที่ทุกเครื่อง merge ด้วย จึงยังจบที่ค่าเดียวกัน
3. **ซิงก์ครั้งแรกกับบัญชี (first sync):** เครื่องจำบัญชีที่ซิงก์ด้วยไว้ (`vela_synced_uid`) ล็อกอินบัญชีที่ยังไม่เคยซิงก์ (เครื่องใหม่, ล็อกอินหลังออกจากระบบ, เปลี่ยนบัญชี) จะทิ้ง tombstone และคำสั่งลบที่ค้างของเครื่องนี้ก่อน แล้ว merge แบบ "cloud ชนะชิ้นที่ซ้ำ id + เก็บชิ้นที่มีแค่ในเครื่อง" เหตุผล: ไม่งั้น "ออกจากระบบ → ล้างข้อมูล → ล็อกอิน" จะลบข้อมูลในบัญชีทุกเครื่อง (ขัดข้อความยืนยันในข้อ 8) และเครื่องใหม่ที่เอาหัวข้อเริ่มต้นออกตอน onboarding จะลบหัวข้อนั้นจากบัญชี
4. **ส่งกลับเฉพาะงานที่ค้างของเครื่องนี้ (ข้อ 5.1):** หลังดึงแบบ `'full'` ส่งวัน/รูปขึ้นเฉพาะที่อยู่ในคิว (`vela_pending_ops`) ไม่ส่ง "ทุกอย่างที่ cloud ไม่มี" เหตุผล: รูป/วันที่อีกเครื่องลบไปตอนเครื่องนี้ปิดอยู่จะถูกอัปโหลดกลับ
5. **ล้างข้อมูลขณะล็อกอินลบ `/days` และ `/photos` บน cloud ด้วย (มติ จ):** ไม่งั้นรีโหลดแล้วข้อมูลรายวันกลับมาจาก cloud · เครื่องอื่นที่ปิดอยู่ยังเก็บสำเนาวันเก่าในเครื่อง (จดใน BACKLOG)
6. **ไม่ได้ทำ Blind Cross-Review ด้วย `research` subagent และไม่ได้เขียน rules ผ่าน `firestore-rules-author`** (เป็นเครื่องมือฝั่ง agy) ใช้ self-review + advisor แทน · rules ยังไม่ได้ทดสอบกับ emulator จริง

## 12. ขั้นตอน Deploy & ทดสอบ 2 เครื่องจริง (เจ้าของทำหลังครบ 7 ขั้น)
0. **Rules-First Deployment (สำคัญมาก):** deploy `firestore.rules` ขึ้น Firebase จริงก่อนเปิดเทสต์บน Vercel Preview หรือ merge เข้า `main`:
   `npx -y firebase-tools@latest deploy --only firestore:rules --project gen-lang-client-0387502662`
1. **อัปเดตแอปทั้งมือถือและคอม** (กดแถบ "มีเวอร์ชันใหม่" หรือปิดแอปทุกแท็บแล้วเปิดใหม่) และล็อกอินบัญชีเดียวกัน
2. **ออฟไลน์เพิ่มคนละชิ้น (P1/P2):** มือถือเปิดโหมดเครื่องบิน → เพิ่มงาน "A ทดสอบมือถือ" · คอมเพิ่มงาน "B ทดสอบคอม" รอ 5 วินาที → มือถือปิดโหมดเครื่องบิน รอ 10 วินาที → ต้องเห็นทั้ง A และ B **ทั้งสองเครื่อง**
3. **กันคิวออฟไลน์ทับอีกเครื่องที่ปิดจอไปแล้ว (Fix-1):** คอมเพิ่มงาน "C" รอ 5 วินาที **แล้วปิดแท็บคอม** · มือถือเปิดโหมดเครื่องบินเพิ่มงาน "D" → มือถือต่อเน็ต รอ 10 วินาที → มือถือต้องเห็นทั้ง C และ D
4. **ลบรอดการรีโหลด (P4/แถว 23):** คอมลบงาน A → มือถือต้องเห็น A หายภายใน 10 วินาที และ**ไม่กลับมา**หลังรีโหลดทั้งสองเครื่อง
5. **ติ๊กกิจวัตรคนละวัน (แถว 14):** มือถือติ๊กกิจวัตร 1 อันของวันนี้ (offline) · คอมติ๊กกิจวัตรเดียวกันของเมื่อวาน → มือถือ online → ทั้งสองวันต้องติ๊กทั้งสองเครื่อง
6. **ปัจจัยแวดล้อมไม่หาย (Fix-4):** มือถือแตะปุ่มปัจจัยแวดล้อม 1 อันโดยไม่พิมพ์ข้อความ → เปิดบนคอมปัจจัยไม่หาย
7. ลบงานทดสอบทิ้ง · ถ้าข้อไหนไม่ผ่านให้กด "สำรองข้อมูล (.json)" ทั้งสองเครื่องแล้วเก็บภาพหน้าจอไว้ก่อนทำอย่างอื่น
