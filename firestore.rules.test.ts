import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

interface AuthContext {
  uid: string;
  token: { email_verified: boolean; email?: string };
}

const SERVER_TIME = 1764580000000;
const VALID_ID = /^[a-zA-Z0-9_-]+$/;
const VALID_DATE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

const ROOT_KEYS = [
  'userId',
  'schemaVersion',
  'trackers',
  'routines',
  'todos',
  'restDays',
  'sectionPrefs',
  'onboardingDone',
  'logs',
  'moods',
  'reflections',
  'photos',
  'createdAt',
  'updatedAt',
];

const DAY_KEYS = [
  'userId',
  'dateKey',
  'logs',
  'moods',
  'reflection',
  'clientUpdatedAt',
  'createdAt',
  'updatedAt',
];

const PHOTO_KEYS = [
  'userId',
  'photoId',
  'dateKey',
  'caption',
  'time',
  'dataUrl',
  'createdAt',
  'updatedAt',
];

const ROOT_OPTIONAL_KEYS = ['deleted'];
const TOMBSTONE_LIMITS: Record<string, number> = { trackers: 200, routines: 300, todos: 1000, restDaysAt: 400 };

function isPlainMap(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

/** Mirrors isValidTombstones() in firestore.rules. */
function isValidTombstones(deleted: unknown): boolean {
  if (!isPlainMap(deleted)) return false;
  for (const [k, v] of Object.entries(deleted)) {
    if (!(k in TOMBSTONE_LIMITS)) return false;
    if (!isPlainMap(v) || Object.keys(v).length > TOMBSTONE_LIMITS[k]) return false;
  }
  return true;
}

/** Required keys all present; nothing outside required + optional. */
function hasRequiredAndAllowed(obj: Record<string, unknown>, required: string[], optional: string[]): boolean {
  const actual = Object.keys(obj);
  return required.every((k) => actual.includes(k)) && actual.every((k) => required.includes(k) || optional.includes(k));
}

function hasAllAndOnly(obj: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(obj);
  return keys.every((k) => actual.includes(k)) && actual.every((k) => keys.includes(k));
}

function isValidId(id: unknown): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && VALID_ID.test(id);
}

function isValidDateKey(dateKey: unknown): boolean {
  return typeof dateKey === 'string' && dateKey.length === 10 && VALID_DATE.test(dateKey);
}

function evaluateRootRule(
  op: 'get' | 'list' | 'create' | 'update' | 'delete',
  auth: AuthContext | null,
  userId: string,
  incoming?: Record<string, unknown>,
  existing?: Record<string, unknown>
): boolean {
  if (op === 'list') return false;
  if (!auth || !isValidId(userId) || auth.uid !== userId) return false;
  if (op === 'get') return true;
  if (!auth.token.email_verified) return false;
  if (op === 'delete') return true;
  if (!incoming || !hasRequiredAndAllowed(incoming, ROOT_KEYS, ROOT_OPTIONAL_KEYS)) return false;
  if ('deleted' in incoming && !isValidTombstones(incoming.deleted)) return false;
  if (incoming.userId !== auth.uid || incoming.userId !== userId) return false;
  if (typeof incoming.schemaVersion !== 'number' || !Number.isInteger(incoming.schemaVersion)) return false;
  if (!Array.isArray(incoming.trackers) || incoming.trackers.length > 60) return false;
  if (!Array.isArray(incoming.routines) || incoming.routines.length > 120) return false;
  if (!Array.isArray(incoming.todos) || incoming.todos.length > 500) return false;
  if (!Array.isArray(incoming.restDays) || incoming.restDays.length > 400) return false;
  if (typeof incoming.onboardingDone !== 'boolean') return false;
  if (incoming.updatedAt !== SERVER_TIME) return false;
  if (op === 'create') return incoming.createdAt === SERVER_TIME;
  if (!existing) return false;
  return incoming.createdAt === existing.createdAt && incoming.userId === existing.userId;
}

function evaluateDayRule(
  op: 'get' | 'list' | 'create' | 'update' | 'delete',
  auth: AuthContext | null,
  userId: string,
  dateKey: string,
  parentExists: boolean,
  incoming?: Record<string, unknown>,
  existing?: Record<string, unknown>
): boolean {
  if (!auth || auth.uid !== userId) return false;
  if (op === 'list') {
    return existing?.userId === auth.uid;
  }
  if (!isValidId(userId) || !isValidDateKey(dateKey) || !parentExists) return false;
  if (op === 'get') return true;
  if (!auth.token.email_verified) return false;
  if (op === 'delete') return true;
  if (!incoming || !hasAllAndOnly(incoming, DAY_KEYS)) return false;
  if (incoming.userId !== auth.uid || incoming.dateKey !== dateKey) return false;
  if (!Array.isArray(incoming.moods) || incoming.moods.length > 30) return false;
  if (typeof incoming.clientUpdatedAt !== 'number' || incoming.clientUpdatedAt < 0) return false;
  if (incoming.updatedAt !== SERVER_TIME) return false;
  if (op === 'create') return incoming.createdAt === SERVER_TIME;
  if (!existing) return false;
  return (
    incoming.createdAt === existing.createdAt &&
    incoming.userId === existing.userId &&
    incoming.dateKey === existing.dateKey
  );
}

function evaluatePhotoRule(
  op: 'get' | 'list' | 'create' | 'update' | 'delete',
  auth: AuthContext | null,
  userId: string,
  photoId: string,
  parentExists: boolean,
  incoming?: Record<string, unknown>,
  existing?: Record<string, unknown>
): boolean {
  if (!auth || auth.uid !== userId) return false;
  if (op === 'list') {
    return existing?.userId === auth.uid;
  }
  if (!isValidId(userId) || !isValidId(photoId) || !parentExists) return false;
  if (op === 'get') return true;
  if (!auth.token.email_verified) return false;
  if (op === 'delete') return true;
  if (!incoming || !hasAllAndOnly(incoming, PHOTO_KEYS)) return false;
  if (incoming.userId !== auth.uid || incoming.photoId !== photoId) return false;
  if (!isValidDateKey(incoming.dateKey)) return false;
  if (typeof incoming.caption !== 'string' || incoming.caption.length > 300) return false;
  if (typeof incoming.time !== 'string' || incoming.time.length > 32) return false;
  if (typeof incoming.dataUrl !== 'string' || incoming.dataUrl.length < 1 || incoming.dataUrl.length > 260000) {
    return false;
  }
  if (incoming.updatedAt !== SERVER_TIME) return false;
  if (op === 'create') return incoming.createdAt === SERVER_TIME;
  if (!existing) return false;
  return (
    incoming.createdAt === existing.createdAt &&
    incoming.userId === existing.userId &&
    incoming.photoId === existing.photoId
  );
}

function validRoot(uid: string): Record<string, unknown> {
  return {
    userId: uid,
    schemaVersion: 2,
    trackers: [],
    routines: [],
    todos: [],
    restDays: [],
    sectionPrefs: {},
    onboardingDone: false,
    logs: {},
    moods: {},
    reflections: {},
    photos: {},
    createdAt: SERVER_TIME,
    updatedAt: SERVER_TIME,
  };
}

function validDay(uid: string, dateKey: string): Record<string, unknown> {
  return {
    userId: uid,
    dateKey,
    logs: { sleep: 8 },
    moods: [{ emoId: 'calm', time: '09:00' }],
    reflection: { tags: ['sunlight'], win: 'Focused', gratitude: 'Health' },
    clientUpdatedAt: SERVER_TIME,
    createdAt: SERVER_TIME,
    updatedAt: SERVER_TIME,
  };
}

function validPhoto(uid: string, photoId: string): Record<string, unknown> {
  return {
    userId: uid,
    photoId,
    dateKey: '2026-12-01',
    caption: 'Morning coffee',
    time: '08:30',
    dataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
    createdAt: SERVER_TIME,
    updatedAt: SERVER_TIME,
  };
}

test('verified owner can CRUD root state, days, and photos subcollections', () => {
  const owner: AuthContext = { uid: 'userA', token: { email_verified: true } };
  const root = validRoot('userA');
  assert.equal(evaluateRootRule('create', owner, 'userA', root), true);
  assert.equal(evaluateRootRule('update', owner, 'userA', { ...root, onboardingDone: true }, root), true);

  const day = validDay('userA', '2026-12-01');
  assert.equal(evaluateDayRule('create', owner, 'userA', '2026-12-01', true, day), true);
  assert.equal(evaluateDayRule('update', owner, 'userA', '2026-12-01', true, { ...day, logs: { sleep: 7.5 } }, day), true);
  assert.equal(evaluateDayRule('list', owner, 'userA', '', true, undefined, day), true);

  const photo = validPhoto('userA', 'photo_1');
  assert.equal(evaluatePhotoRule('create', owner, 'userA', 'photo_1', true, photo), true);
  assert.equal(evaluatePhotoRule('delete', owner, 'userA', 'photo_1', true), true);
});

test('Dirty Dozen: all 12 adversarial payloads across root, days, and photos return PERMISSION_DENIED', () => {
  const owner: AuthContext = { uid: 'userA', token: { email_verified: true } };
  const attacker: AuthContext = { uid: 'userB', token: { email_verified: true } };
  const unverified: AuthContext = { uid: 'userA', token: { email_verified: false } };

  // 1. Unauthenticated read
  assert.equal(evaluateRootRule('get', null, 'userA'), false);
  assert.equal(evaluateDayRule('get', null, 'userA', '2026-12-01', true), false);

  // 2. Cross-user IDOR
  assert.equal(evaluateDayRule('get', attacker, 'userA', '2026-12-01', true), false);
  assert.equal(evaluatePhotoRule('delete', attacker, 'userA', 'photo_1', true), false);

  // 3. Root collection enumeration
  assert.equal(evaluateRootRule('list', owner, 'userA'), false);

  // 4. Unverified email write
  assert.equal(evaluateDayRule('create', unverified, 'userA', '2026-12-01', true, validDay('userA', '2026-12-01')), false);

  // 5. Shadow/ghost field injection
  assert.equal(
    evaluateRootRule('create', owner, 'userA', { ...validRoot('userA'), isAdmin: true }),
    false
  );
  assert.equal(
    evaluateDayRule('create', owner, 'userA', '2026-12-01', true, { ...validDay('userA', '2026-12-01'), role: 'admin' }),
    false
  );

  // 6. Owner UID spoofing
  assert.equal(
    evaluatePhotoRule('create', owner, 'userA', 'photo_1', true, { ...validPhoto('userA', 'photo_1'), userId: 'userB' }),
    false
  );

  // 7. Immutable createdAt tampering
  const existingDay = validDay('userA', '2026-12-01');
  assert.equal(
    evaluateDayRule('update', owner, 'userA', '2026-12-01', true, { ...existingDay, createdAt: SERVER_TIME - 5000 }, existingDay),
    false
  );

  // 8. Forged updatedAt timestamp
  assert.equal(
    evaluateDayRule('create', owner, 'userA', '2026-12-01', true, { ...validDay('userA', '2026-12-01'), updatedAt: SERVER_TIME - 1 }),
    false
  );

  // 9. Path ID poisoning
  assert.equal(evaluateDayRule('create', owner, 'userA', '../etc/passwd', true, validDay('userA', '../etc/passwd')), false);
  assert.equal(evaluatePhotoRule('create', owner, 'userA', 'x'.repeat(129), true, validPhoto('userA', 'x'.repeat(129))), false);

  // 10. Payload exhaustion
  assert.equal(
    evaluatePhotoRule('create', owner, 'userA', 'photo_1', true, {
      ...validPhoto('userA', 'photo_1'),
      dataUrl: 'a'.repeat(260001),
    }),
    false
  );

  // 11. Orphaned subcollection write without parent state doc (Master Gate)
  assert.equal(evaluateDayRule('create', owner, 'userA', '2026-12-01', false, validDay('userA', '2026-12-01')), false);
  assert.equal(evaluatePhotoRule('create', owner, 'userA', 'photo_1', false, validPhoto('userA', 'photo_1')), false);

  // 12. Unscoped subcollection list query
  assert.equal(evaluateDayRule('list', owner, 'userA', '', true, undefined, validDay('userB', '2026-12-01')), false);
});

test('production firestore.rules enforces Master Gate and all Eight Pillars across root, days, and photos', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesText = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rulesText, /rules_version\s*=\s*'2'/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesText, /match \/life_os_states\/\{userId\}/);
  assert.match(rulesText, /match \/days\/\{dateKey\}/);
  assert.match(rulesText, /match \/photos\/\{photoId\}/);
  assert.match(rulesText, /function parentStateOwnedByCaller/);
  assert.match(rulesText, /function isValidLifeOsState/);
  assert.match(rulesText, /function isValidLifeOsDay/);
  assert.match(rulesText, /function isValidLifeOsPhoto/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /resource\.data\.userId == request\.auth\.uid/);
});

test('sync-v2: optional deleted map on the root doc', () => {
  const owner: AuthContext = { uid: 'userA', token: { email_verified: true } };
  const attacker: AuthContext = { uid: 'userB', token: { email_verified: true } };
  const oldRoot = validRoot('userA'); // a doc written before sync-v2: no deleted key
  const deleted = { trackers: { t1: SERVER_TIME }, routines: {}, todos: { x: SERVER_TIME }, restDaysAt: { '2026-12-01': SERVER_TIME } };
  const v3 = { ...oldRoot, schemaVersion: 3, deleted };

  // old docs and old app versions (no deleted) still create and update
  assert.equal(evaluateRootRule('create', owner, 'userA', oldRoot), true);
  assert.equal(evaluateRootRule('update', owner, 'userA', { ...oldRoot, onboardingDone: true }, oldRoot), true);
  // new app adds deleted on create and on update of an old doc; old app keeps updating a v3 doc
  assert.equal(evaluateRootRule('create', owner, 'userA', v3), true);
  assert.equal(evaluateRootRule('update', owner, 'userA', v3, oldRoot), true);
  assert.equal(evaluateRootRule('update', owner, 'userA', { ...v3, todos: [] }, v3), true);
  // sub-maps are optional too
  assert.equal(evaluateRootRule('create', owner, 'userA', { ...oldRoot, deleted: { todos: {} } }), true);
  assert.equal(evaluateRootRule('create', owner, 'userA', { ...oldRoot, deleted: {} }), true);

  // owner only
  assert.equal(evaluateRootRule('update', attacker, 'userA', v3, oldRoot), false);
  // unknown sub-key, wrong types, over the caps
  assert.equal(evaluateRootRule('create', owner, 'userA', { ...oldRoot, deleted: { ...deleted, admins: {} } }), false);
  assert.equal(evaluateRootRule('create', owner, 'userA', { ...oldRoot, deleted: [] }), false);
  assert.equal(evaluateRootRule('create', owner, 'userA', { ...oldRoot, deleted: { todos: [] } }), false);
  const over = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, SERVER_TIME]));
  assert.equal(evaluateRootRule('create', owner, 'userA', { ...oldRoot, deleted: { trackers: over(200) } }), true);
  assert.equal(evaluateRootRule('create', owner, 'userA', { ...oldRoot, deleted: { trackers: over(201) } }), false);
  assert.equal(evaluateRootRule('create', owner, 'userA', { ...oldRoot, deleted: { routines: over(301) } }), false);
  assert.equal(evaluateRootRule('create', owner, 'userA', { ...oldRoot, deleted: { todos: over(1000) } }), true);
  assert.equal(evaluateRootRule('create', owner, 'userA', { ...oldRoot, deleted: { todos: over(1001) } }), false);
  assert.equal(evaluateRootRule('create', owner, 'userA', { ...oldRoot, deleted: { restDaysAt: over(401) } }), false);
});

test('production firestore.rules allows the optional deleted map with the same caps', () => {
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.match(rulesText, /function isValidTombstones\(deleted\)/);
  assert.match(rulesText, /deleted\.keys\(\)\.hasOnly\(\['trackers', 'routines', 'todos', 'restDaysAt'\]\)/);
  assert.match(rulesText, /deleted\.trackers\.size\(\) <= 200/);
  assert.match(rulesText, /deleted\.routines\.size\(\) <= 300/);
  assert.match(rulesText, /deleted\.todos\.size\(\) <= 1000/);
  assert.match(rulesText, /deleted\.restDaysAt\.size\(\) <= 400/);
  assert.match(rulesText, /\(!\('deleted' in data\) \|\| isValidTombstones\(data\.deleted\)\)/);
  // optional: in hasOnly and affectedKeys, never in hasAll
  const hasAll = rulesText.match(/function isValidLifeOsState[\s\S]*?hasAll\(\[([\s\S]*?)\]\)/);
  assert.ok(hasAll && !hasAll[1].includes("'deleted'"));
  const affected = rulesText.match(/affectedKeys\(\)\.hasOnly\(\[([\s\S]*?)\]\)/);
  assert.ok(affected && affected[1].includes("'deleted'") && affected[1].includes("'schemaVersion'"));
});
