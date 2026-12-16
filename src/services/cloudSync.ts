import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from '../firebase';
import {
  sanitizeDayRecord,
  sanitizeLifeOsPayload,
  sanitizePhotoRecord,
  type DailyReflectionEntry,
  type DeletedTombstones,
  type LifeOsCloudPayload,
  type MoodCheckInEntry,
  type PhotoMemoryEntry,
} from '../utils/lifeMetrics';
import type { RemoteSlice } from '../utils/syncMerge';

export interface CloudUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL?: string | null;
}

export interface SyncChangeOptions {
  dirtyDates?: string[];
  changedPhotos?: { dateKey: string; photo: PhotoMemoryEntry }[];
  deletedPhotoIds?: string[];
  syncRoot?: boolean;
  fullSync?: boolean;
}

export interface CloudSyncAdapter {
  isConfigured: () => boolean;
  onAuthChange: (callback: (user: CloudUser | null) => void) => () => void;
  signInWithGoogle: () => Promise<CloudUser>;
  signOutUser: () => Promise<void>;
  pushState: (user: CloudUser, payload: LifeOsCloudPayload, options?: SyncChangeOptions) => Promise<void>;
  /** fromServer: skip the local cache (fails when offline instead of returning stale data). */
  pullState: (user: CloudUser, options?: { fromServer?: boolean }) => Promise<LifeOsCloudPayload | null>;
  /** onData gets which part changed: 'root', 'days' or 'photos' (sync-v2 Fix-2). */
  subscribeState: (
    user: CloudUser,
    onData: (
      payload: Partial<LifeOsCloudPayload>,
      slice: Exclude<RemoteSlice, 'full'>,
      meta: { fromCache: boolean }
    ) => void
  ) => () => void;
  /** Photo ids this session has seen in, or written to, the cloud. */
  knownRemotePhotoIds: () => string[];
  /** Deletes every /days and /photos doc of the user (clear all data, decision จ). */
  deleteAllDaysAndPhotos: (user: CloudUser) => Promise<void>;
}

const COLLECTION_NAME = 'life_os_states';
const DAYS_SUB = 'days';
const PHOTOS_SUB = 'photos';
// 3 = sync-v2: per-item updatedAt + optional `deleted` markers in the root doc
const SCHEMA_VERSION = 3;

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let knownExistingRootUid: string | null = null;
const knownDayKeys = new Set<string>();
const knownPhotoIds = new Set<string>();

function mapFirebaseUser(user: User | null): CloudUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

function resetKnownCache() {
  knownExistingRootUid = null;
  knownDayKeys.clear();
  knownPhotoIds.clear();
}

function extractRootPayload(data: Record<string, unknown> | undefined): Partial<LifeOsCloudPayload> | null {
  if (!data || !Array.isArray(data.trackers)) return null;
  return {
    trackers: data.trackers as LifeOsCloudPayload['trackers'],
    routines: (data.routines as LifeOsCloudPayload['routines']) || [],
    todos: (data.todos as LifeOsCloudPayload['todos']) || [],
    restDays: Array.isArray(data.restDays) ? (data.restDays as string[]) : [],
    // Missing on docs written before sync-v2 or by an older app version: sanitize turns it into empty maps
    deleted: data.deleted as DeletedTombstones | undefined,
    sectionPrefs:
      data.sectionPrefs && typeof data.sectionPrefs === 'object'
        ? (data.sectionPrefs as Record<string, boolean>)
        : {},
    onboardingDone: Boolean(data.onboardingDone),
    // Backwards-compatible read of legacy v1 inline maps if still present
    logs: (data.logs as LifeOsCloudPayload['logs']) || {},
    moods: (data.moods as LifeOsCloudPayload['moods']) || {},
    reflections: (data.reflections as LifeOsCloudPayload['reflections']) || {},
    photos: (data.photos as LifeOsCloudPayload['photos']) || {},
  };
}

async function ensureRootDoc(user: CloudUser, sanitized: LifeOsCloudPayload): Promise<void> {
  const docPath = `${COLLECTION_NAME}/${user.uid}`;
  const docRef = doc(db, COLLECTION_NAME, user.uid);

  let exists = knownExistingRootUid === user.uid;
  if (!exists) {
    try {
      const snap = await getDoc(docRef);
      exists = snap.exists();
      if (exists) knownExistingRootUid = user.uid;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, docPath);
    }
  }

  // Root doc intentionally keeps inline logs/moods/reflections/photos empty in v2
  // so it stays < 50KB forever while daily records & photos live in subcollections.
  const rootFields = {
    schemaVersion: SCHEMA_VERSION,
    trackers: sanitized.trackers,
    routines: sanitized.routines,
    todos: sanitized.todos,
    restDays: sanitized.restDays || [],
    deleted: sanitized.deleted,
    sectionPrefs: sanitized.sectionPrefs || {},
    onboardingDone: Boolean(sanitized.onboardingDone),
    logs: {},
    moods: {},
    reflections: {},
    photos: {},
    updatedAt: serverTimestamp(),
  };

  if (exists) {
    try {
      await updateDoc(docRef, rootFields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(docRef, {
        userId: user.uid,
        ...rootFields,
        createdAt: serverTimestamp(),
      });
      knownExistingRootUid = user.uid;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }
}

async function upsertDayDoc(
  user: CloudUser,
  dateKey: string,
  payload: LifeOsCloudPayload
): Promise<void> {
  const clean = sanitizeDayRecord(
    user.uid,
    dateKey,
    payload.logs[dateKey],
    payload.moods[dateKey],
    payload.reflections[dateKey],
    payload.dayUpdatedAt?.[dateKey] || Date.now()
  );
  const dayPath = `${COLLECTION_NAME}/${user.uid}/${DAYS_SUB}/${clean.dateKey}`;
  const dayRef = doc(db, COLLECTION_NAME, user.uid, DAYS_SUB, clean.dateKey);

  let exists = knownDayKeys.has(clean.dateKey);
  if (!exists) {
    try {
      const snap = await getDoc(dayRef);
      exists = snap.exists();
      if (exists) knownDayKeys.add(clean.dateKey);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, dayPath);
    }
  }

  if (exists) {
    try {
      await updateDoc(dayRef, {
        logs: clean.logs,
        moods: clean.moods,
        reflection: clean.reflection,
        clientUpdatedAt: clean.clientUpdatedAt,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, dayPath);
    }
  } else {
    try {
      await setDoc(dayRef, {
        userId: clean.userId,
        dateKey: clean.dateKey,
        logs: clean.logs,
        moods: clean.moods,
        reflection: clean.reflection,
        clientUpdatedAt: clean.clientUpdatedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownDayKeys.add(clean.dateKey);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, dayPath);
    }
  }
}

async function upsertPhotoDoc(
  user: CloudUser,
  dateKey: string,
  photo: PhotoMemoryEntry,
  index = 0
): Promise<void> {
  const clean = sanitizePhotoRecord(user.uid, dateKey, photo, index);
  if (!clean) return;
  const photoPath = `${COLLECTION_NAME}/${user.uid}/${PHOTOS_SUB}/${clean.photoId}`;
  const photoRef = doc(db, COLLECTION_NAME, user.uid, PHOTOS_SUB, clean.photoId);

  let exists = knownPhotoIds.has(clean.photoId);
  if (!exists) {
    try {
      const snap = await getDoc(photoRef);
      exists = snap.exists();
      if (exists) knownPhotoIds.add(clean.photoId);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, photoPath);
    }
  }

  if (exists) {
    try {
      await updateDoc(photoRef, {
        caption: clean.caption,
        time: clean.time,
        dateKey: clean.dateKey,
        dataUrl: clean.dataUrl,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, photoPath);
    }
  } else {
    try {
      await setDoc(photoRef, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownPhotoIds.add(clean.photoId);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, photoPath);
    }
  }
}

async function removePhotoDoc(user: CloudUser, photoId: string): Promise<void> {
  const photoPath = `${COLLECTION_NAME}/${user.uid}/${PHOTOS_SUB}/${photoId}`;
  const photoRef = doc(db, COLLECTION_NAME, user.uid, PHOTOS_SUB, photoId);
  try {
    await deleteDoc(photoRef);
    knownPhotoIds.delete(photoId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, photoPath);
  }
}

export const cloudSync: CloudSyncAdapter = {
  isConfigured: () => isFirebaseConfigured,

  onAuthChange: (callback) => {
    return onAuthStateChanged(auth, (firebaseUser) => {
      if (!firebaseUser) {
        resetKnownCache();
      }
      callback(mapFirebaseUser(firebaseUser));
    });
  },

  signInWithGoogle: async () => {
    const credential = await signInWithPopup(auth, googleProvider);
    const mapped = mapFirebaseUser(credential.user);
    if (!mapped) {
      throw new Error('ไม่พบข้อมูลบัญชี Google หลังเข้าสู่ระบบ');
    }
    return mapped;
  },

  signOutUser: async () => {
    resetKnownCache();
    await signOut(auth);
  },

  pullState: async (user, options = {}) => {
    const rootPath = `${COLLECTION_NAME}/${user.uid}`;
    const rootRef = doc(db, COLLECTION_NAME, user.uid);
    const readDoc = options.fromServer ? getDocFromServer : getDoc;
    const readDocs = options.fromServer ? getDocsFromServer : getDocs;
    let rootData: Record<string, unknown> | undefined;

    try {
      const snap = await readDoc(rootRef);
      if (!snap.exists()) {
        resetKnownCache();
        return null;
      }
      knownExistingRootUid = user.uid;
      rootData = snap.data();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, rootPath);
    }

    const base = extractRootPayload(rootData);
    if (!base) return null;

    const logs: LifeOsCloudPayload['logs'] = { ...(base.logs || {}) };
    const moods: LifeOsCloudPayload['moods'] = { ...(base.moods || {}) };
    const reflections: LifeOsCloudPayload['reflections'] = { ...(base.reflections || {}) };
    const photos: LifeOsCloudPayload['photos'] = { ...(base.photos || {}) };
    const dayUpdatedAt: Record<string, number> = {};

    // Read granular /days subcollection (owner-scoped query satisfies Pillar 8)
    const daysPath = `${COLLECTION_NAME}/${user.uid}/${DAYS_SUB}`;
    try {
      const daysQuery = query(
        collection(db, COLLECTION_NAME, user.uid, DAYS_SUB),
        where('userId', '==', user.uid)
      );
      const daySnaps = await readDocs(daysQuery);
      daySnaps.forEach((docSnap) => {
        const d = docSnap.data();
        const dateKey = typeof d.dateKey === 'string' ? d.dateKey : docSnap.id;
        knownDayKeys.add(dateKey);
        if (d.logs && typeof d.logs === 'object' && Object.keys(d.logs).length > 0) {
          logs[dateKey] = d.logs as Record<string, number>;
        }
        if (Array.isArray(d.moods) && d.moods.length > 0) {
          moods[dateKey] = d.moods as MoodCheckInEntry[];
        }
        if (d.reflection && typeof d.reflection === 'object' && Object.keys(d.reflection).length > 0) {
          reflections[dateKey] = d.reflection as DailyReflectionEntry;
        }
        if (typeof d.clientUpdatedAt === 'number') {
          dayUpdatedAt[dateKey] = d.clientUpdatedAt;
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, daysPath);
    }

    // Read dedicated /photos subcollection (each photo is its own doc -> no 1MB cap)
    const photosPath = `${COLLECTION_NAME}/${user.uid}/${PHOTOS_SUB}`;
    try {
      const photosQuery = query(
        collection(db, COLLECTION_NAME, user.uid, PHOTOS_SUB),
        where('userId', '==', user.uid)
      );
      const photoSnaps = await readDocs(photosQuery);
      photoSnaps.forEach((docSnap) => {
        const p = docSnap.data();
        const photoId = typeof p.photoId === 'string' ? p.photoId : docSnap.id;
        const dateKey = typeof p.dateKey === 'string' ? p.dateKey : '';
        if (!dateKey || typeof p.dataUrl !== 'string') return;
        knownPhotoIds.add(photoId);
        if (!photos[dateKey]) photos[dateKey] = [];
        const existingIdx = photos[dateKey].findIndex((item) => item.id === photoId);
        const entry: PhotoMemoryEntry = {
          id: photoId,
          dateKey,
          caption: typeof p.caption === 'string' ? p.caption : '',
          time: typeof p.time === 'string' ? p.time : '',
          dataUrl: p.dataUrl,
        };
        if (existingIdx >= 0) photos[dateKey][existingIdx] = entry;
        else photos[dateKey].push(entry);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, photosPath);
    }

    return sanitizeLifeOsPayload({
      ...base,
      logs,
      moods,
      reflections,
      photos,
      dayUpdatedAt,
    });
  },

  pushState: async (user, payload, options = {}) => {
    const sanitized = sanitizeLifeOsPayload(payload);
    const shouldSyncRoot = options.fullSync || options.syncRoot !== false || knownExistingRootUid !== user.uid;

    // Ensure root document exists before any subcollection write (Master Gate invariant)
    if (shouldSyncRoot) {
      await ensureRootDoc(user, sanitized);
    }

    // Determine which dates to push: either granular dirtyDates or all dates on fullSync
    const datesToPush = options.fullSync
      ? Array.from(
          new Set([
            ...Object.keys(sanitized.logs),
            ...Object.keys(sanitized.moods),
            ...Object.keys(sanitized.reflections),
          ])
        )
      : Array.from(new Set(options.dirtyDates || []));

    for (const dateKey of datesToPush) {
      await upsertDayDoc(user, dateKey, sanitized);
    }

    // Push individual photo docs to /photos subcollection
    if (options.fullSync) {
      for (const [dateKey, list] of Object.entries(sanitized.photos)) {
        for (let i = 0; i < list.length; i++) {
          await upsertPhotoDoc(user, dateKey, list[i], i);
        }
      }
    } else if (options.changedPhotos?.length) {
      for (let i = 0; i < options.changedPhotos.length; i++) {
        const { dateKey, photo } = options.changedPhotos[i];
        await upsertPhotoDoc(user, dateKey, photo, i);
      }
    }

    // Remove deleted photos from /photos subcollection
    if (options.deletedPhotoIds?.length) {
      for (const photoId of options.deletedPhotoIds) {
        await removePhotoDoc(user, photoId);
      }
    }
  },

  subscribeState: (user, onData) => {
    const rootPath = `${COLLECTION_NAME}/${user.uid}`;
    const daysPath = `${COLLECTION_NAME}/${user.uid}/${DAYS_SUB}`;
    const photosPath = `${COLLECTION_NAME}/${user.uid}/${PHOTOS_SUB}`;

    const unsubRoot = onSnapshot(
      doc(db, COLLECTION_NAME, user.uid),
      (snapshot) => {
        if (!snapshot.exists()) {
          knownExistingRootUid = null;
          return;
        }
        knownExistingRootUid = user.uid;
        if (snapshot.metadata.hasPendingWrites) return;
        const rootPartial = extractRootPayload(snapshot.data());
        if (rootPartial) {
          onData(rootPartial, 'root', { fromCache: snapshot.metadata.fromCache });
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, rootPath)
    );

    const daysQuery = query(
      collection(db, COLLECTION_NAME, user.uid, DAYS_SUB),
      where('userId', '==', user.uid)
    );
    const unsubDays = onSnapshot(
      daysQuery,
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const logs: LifeOsCloudPayload['logs'] = {};
        const moods: LifeOsCloudPayload['moods'] = {};
        const reflections: LifeOsCloudPayload['reflections'] = {};
        const dayUpdatedAt: Record<string, number> = {};
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const dateKey = typeof d.dateKey === 'string' ? d.dateKey : docSnap.id;
          knownDayKeys.add(dateKey);
          if (d.logs && typeof d.logs === 'object') logs[dateKey] = d.logs as Record<string, number>;
          if (Array.isArray(d.moods)) moods[dateKey] = d.moods as MoodCheckInEntry[];
          if (d.reflection && typeof d.reflection === 'object') {
            reflections[dateKey] = d.reflection as DailyReflectionEntry;
          }
          if (typeof d.clientUpdatedAt === 'number') dayUpdatedAt[dateKey] = d.clientUpdatedAt;
        });
        if (Object.keys(logs).length || Object.keys(moods).length || Object.keys(reflections).length) {
          onData({ logs, moods, reflections, dayUpdatedAt }, 'days', { fromCache: snap.metadata.fromCache });
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, daysPath)
    );

    const photosQuery = query(
      collection(db, COLLECTION_NAME, user.uid, PHOTOS_SUB),
      where('userId', '==', user.uid)
    );
    const unsubPhotos = onSnapshot(
      photosQuery,
      (snap) => {
        // A cached snapshot may be missing photos the server has: a photos snapshot removes local photos
        // that are not in it, so only trust ones that came from the server
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
        const photos: LifeOsCloudPayload['photos'] = {};
        snap.forEach((docSnap) => {
          const p = docSnap.data();
          const photoId = typeof p.photoId === 'string' ? p.photoId : docSnap.id;
          const dateKey = typeof p.dateKey === 'string' ? p.dateKey : '';
          if (!dateKey || typeof p.dataUrl !== 'string') return;
          knownPhotoIds.add(photoId);
          if (!photos[dateKey]) photos[dateKey] = [];
          photos[dateKey].push({
            id: photoId,
            dateKey,
            caption: typeof p.caption === 'string' ? p.caption : '',
            time: typeof p.time === 'string' ? p.time : '',
            dataUrl: p.dataUrl,
          });
        });
        onData({ photos }, 'photos', { fromCache: false });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, photosPath)
    );

    return () => {
      unsubRoot();
      unsubDays();
      unsubPhotos();
    };
  },

  knownRemotePhotoIds: () => Array.from(knownPhotoIds),

  deleteAllDaysAndPhotos: async (user) => {
    for (const sub of [DAYS_SUB, PHOTOS_SUB]) {
      const listPath = `${COLLECTION_NAME}/${user.uid}/${sub}`;
      let snaps;
      try {
        snaps = await getDocs(query(collection(db, COLLECTION_NAME, user.uid, sub), where('userId', '==', user.uid)));
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, listPath);
      }
      for (const docSnap of snaps?.docs || []) {
        try {
          await deleteDoc(docSnap.ref);
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `${listPath}/${docSnap.id}`);
        }
      }
    }
    knownDayKeys.clear();
    knownPhotoIds.clear();
  },
};
