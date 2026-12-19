// @ts-nocheck
import { cloudSync, type CloudUser, type SyncChangeOptions } from "./services/cloudSync";
import { saveAllLocalPhotos } from "./services/localMediaDb";
import { emptyTombstones, sanitizeLifeOsPayload } from "./utils/lifeMetrics";
import { mergeCloudPayloads, mergeBackupIntoState, rootFingerprint } from "./utils/syncMerge";
import { buildBaseline, canonicalJson, stampChanges } from "./utils/itemStamps";
import { buildDemoDataset } from "./utils/demoData";
import { addDaysISO, getTodayISO } from "./utils/dates";
import { buildDefaultState, loadLocalState, moveStateToDay, STORAGE_KEY } from "./state/localState";
import { initToast, showToast, saveUndoSnapshot, clearUndoSnapshot } from "./ui/toast";
import { openSafetyConfirm, bindConfirmModalEvents } from "./ui/confirmModal";
import { initTaskActions, getCombinedTasksForDate } from "./ui/taskActions";
import { initNavigation, switchView, selectDateAndInspect, bindNavEvents, bindDateAndShortcutEvents } from "./ui/navigation";
import { bindPresetLibraryEvents } from "./ui/presetLibrary";
import { bindEscapeToClose, bindBackdropClose } from "./ui/modals";
import { initRender, renderAll } from "./render";
import { initOnboarding, bindOnboardingEvents } from "./ui/onboarding";
import { initLightbox, bindLightboxEvents } from "./ui/lightbox";
import { initQuickActions, bindRestDayEvents, bindFabEvents } from "./ui/quickActions";
import { initDelegatedActions, bindDelegatedEvents } from "./ui/delegatedActions";
import { bindDayRollover } from "./ui/dayRollover";
import { registerPwaInstallPrompt, setupPwaInstallListeners } from "./ui/pwaInstall";
import type { AppCtx } from "./appContext";
import { initCalendarView, bindCalendarEvents } from "./views/calendar";
import { initHabitsView, bindHabitsEvents } from "./views/habits";
import { initMoodView, bindMoodEvents } from "./views/mood";
import { initTodosView, bindTodosEvents } from "./views/todos";
import { initAnalyticsView, bindAnalyticsEvents } from "./views/analytics";
import { initTodayView, bindTodayHubEvents, bindQuickDayEvents } from "./views/today";
import { initJournalView, bindReflectionEvents, bindPhotoEvents, hydrateLocalPhotos, whenLocalPhotosReady } from "./views/journal";
import { initTheme, bindThemeEvents } from "./ui/theme";
import { initWellbeingTools, bindFocusTimerEvents, bindBreathingEvents } from "./ui/wellbeing";
import { initDataExport, bindDataExportEvents } from "./ui/dataExport";
import { initCommandPalette, bindCommandPaletteEvents, bindCommandPaletteKeyEvents } from "./ui/commandPalette";
import { initTrackerModal, bindTrackerModalEvents } from "./ui/trackerModal";
import { initTaskModal, bindTaskModalEvents } from "./ui/taskModal";
import { initQuickMood, bindQuickMoodEvents } from "./ui/quickMood";
import { bindModalFocus } from "./ui/modalFocus";
import { bindHapticsSetting } from "./ui/haptics";
import { initEveningCard, bindEveningCardEvents } from "./ui/eveningCard";
import { initSharedPhotos, bindSharedPhotosEvents } from "./ui/sharedPhotos";
import { runLaunchAction } from "./ui/launchActions";
import { initWeeklyReview, bindWeeklyReviewEvents } from "./ui/weeklyReview";

export function startApp() {
      // -----------------------------------------------------------
      // 1. CLOUD SYNC, SANDBOX & GRANULAR DIRTY TRACKING
      // -----------------------------------------------------------
      let currentUser: CloudUser | null = null;
      let unsubscribeCloudState: (() => void) | null = null;
      let isApplyingRemoteState = false;
      let isDemoMode = false;
      let realStateSnapshot = null;
      let realStateSnapshotDay = null;
      // Cloud work not sent yet. Kept in localStorage (PENDING_OPS_KEY) so changes made offline,
      // or made before a reload, still go up later. Photos are stored by id (their data stays in state).
      const PENDING_SYNC_KEY = 'vela_pending_sync';
      const PENDING_OPS_KEY = 'vela_pending_ops';
      const pendingDirtyDates = new Set();
      const pendingUploadPhotoIds = new Set();
      const pendingDeletedPhotoIds = new Set();
      let pendingSyncRoot = false;
      let pendingFullSync = false;
      let pendingClearCloudDays = false;
      // Photos deleted this session: if Undo brings one back it is queued for upload again
      const recentlyDeletedPhotoIds = new Set();
      let cloudPushDebounceTimer = null;

      try {
        const ops = JSON.parse(localStorage.getItem(PENDING_OPS_KEY) || 'null');
        if (ops && typeof ops === 'object') {
          (Array.isArray(ops.dates) ? ops.dates : []).forEach((d) => pendingDirtyDates.add(d));
          (Array.isArray(ops.uploads) ? ops.uploads : []).forEach((id) => pendingUploadPhotoIds.add(id));
          (Array.isArray(ops.deletes) ? ops.deletes : []).forEach((id) => pendingDeletedPhotoIds.add(id));
          pendingSyncRoot = Boolean(ops.root);
          pendingFullSync = Boolean(ops.full);
          pendingClearCloudDays = Boolean(ops.clearDays);
        }
      } catch (e) {}

      function persistPendingOps() {
        try {
          localStorage.setItem(PENDING_OPS_KEY, JSON.stringify({
            dates: Array.from(pendingDirtyDates),
            uploads: Array.from(pendingUploadPhotoIds),
            deletes: Array.from(pendingDeletedPhotoIds),
            root: pendingSyncRoot,
            full: pendingFullSync,
            clearDays: pendingClearCloudDays
          }));
        } catch (e) {}
      }

      // The account this device's data is synced with. Deletions and queued cloud work made while not
      // synced with an account (signed out, or before the first merge) stay on this device: a sign-in
      // to an account this device has not synced with starts with a "first sync" (see startFirstSync).
      const SYNCED_UID_KEY = 'vela_synced_uid';
      let firstSyncUid = null;
      let interactiveSignIn = false;
      function getSyncedUid() {
        try { return localStorage.getItem(SYNCED_UID_KEY); } catch (e) { return null; }
      }
      function setSyncedUid(uid) {
        try {
          if (uid) localStorage.setItem(SYNCED_UID_KEY, uid);
          else localStorage.removeItem(SYNCED_UID_KEY);
        } catch (e) {}
      }
      function isSyncedWithCurrentUser() {
        return Boolean(currentUser) && firstSyncUid !== currentUser.uid && getSyncedUid() === currentUser.uid;
      }

      function isOffline() {
        return typeof navigator !== 'undefined' && navigator.onLine === false;
      }

      // Fix-1: never hand Firestore a write while offline (its offline queue would later overwrite
      // the other device's root data). Mark it instead; reconnecting pulls, merges, then pushes.
      function markPendingSync() {
        try { localStorage.setItem(PENDING_SYNC_KEY, '1'); } catch (e) {}
      }

      let state = loadLocalState();
      // Last saved items: saveState() stamps what changed since then (src/utils/itemStamps.ts).
      // Starts from the loaded state, never from empty, so a reload re-stamps nothing.
      let stampBaseline = buildBaseline(state);

      function applyItemStamps() {
        const stamped = stampChanges(state, stampBaseline, Date.now());
        if (stamped.changed) {
          state.trackers = stamped.trackers;
          state.routines = stamped.routines;
          state.todos = stamped.todos;
          state.restDays = stamped.restDays;
          state.deleted = stamped.deleted;
        } else if (!state.deleted) {
          state.deleted = stamped.deleted;
        }
        stampBaseline = buildBaseline(state);
      }

      /** Drop this device's deletion markers and queued deletes before merging with a new account. */
      function startFirstSync(uid) {
        firstSyncUid = uid;
        state.deleted = emptyTombstones();
        pendingDeletedPhotoIds.clear();
        recentlyDeletedPhotoIds.clear();
        pendingClearCloudDays = false;
        try { localStorage.removeItem(PENDING_SYNC_KEY); } catch (e) {}
        stampBaseline = buildBaseline(state);
        persistPendingOps();
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, photos: {} }));
        } catch (e) {}
      }

      /** Decide, once per sign-in, whether this is the account this device already syncs with. */
      function prepareSyncFor(user, interactive) {
        if (!user) return;
        const synced = getSyncedUid();
        if (synced === user.uid || firstSyncUid === user.uid) return;
        if (synced === null && !interactive) {
          // Signed in at start-up with no record: a device that was already syncing before this version
          setSyncedUid(user.uid);
          return;
        }
        startFirstSync(user.uid);
      }

      function photoIdsIn(photos) {
        const ids = new Set();
        for (const list of Object.values(photos || {})) {
          for (const p of (Array.isArray(list) ? list : [])) if (p && p.id) ids.add(p.id);
        }
        return ids;
      }

      // Shared context for view modules. `state` is a live getter because `state` is reassigned above/below.
      const ctx: AppCtx = {
        get state() { return state; },
        get isDemoMode() { return isDemoMode; },
        replaceState(next) { state = next; },
        saveState,
        renderAll,
        showToast,
        switchView,
        selectDateAndInspect,
        getCombinedTasksForDate,
      };
      initToast(ctx);
      initTaskActions(ctx);
      initNavigation(ctx);
      initRender(ctx);
      initOnboarding(ctx);
      initLightbox(ctx);
      initQuickActions(ctx);
      initDelegatedActions(ctx);
      initCalendarView(ctx);
      initHabitsView(ctx);
      initMoodView(ctx);
      initTodosView(ctx);
      initAnalyticsView(ctx);
      initTodayView(ctx);
      initJournalView(ctx);
      initTheme(ctx);
      initWeeklyReview(ctx);
      initWellbeingTools(ctx);
      initDataExport(ctx);
      initCommandPalette(ctx);
      initTrackerModal(ctx);
      initTaskModal(ctx);
      initQuickMood(ctx);
      initSharedPhotos(ctx);
      initEveningCard(ctx);

      function saveState(skipCloud = false, syncOpts: {
        dirtyDate?: string;
        changedPhotos?: { dateKey: string; photo: any }[];
        deletedPhotoId?: string;
        syncRoot?: boolean;
        fullSync?: boolean;
        photosChanged?: boolean;
      } = {}) {
        // Never overwrite real user storage or cloud while previewing Demo Mode
        if (isDemoMode) return;

        // Data merged in from the cloud is not this device's edit: applyRemotePayload resets the baseline itself
        if (!isApplyingRemoteState) applyItemStamps();

        if (syncOpts.dirtyDate) {
          if (!state.dayUpdatedAt) state.dayUpdatedAt = {};
          state.dayUpdatedAt[syncOpts.dirtyDate] = Date.now();
          pendingDirtyDates.add(syncOpts.dirtyDate);
        }
        if (syncOpts.changedPhotos?.length) {
          for (const { photo } of syncOpts.changedPhotos) {
            if (photo?.id) pendingUploadPhotoIds.add(photo.id);
          }
        }
        if (syncOpts.deletedPhotoId) {
          pendingDeletedPhotoIds.add(syncOpts.deletedPhotoId);
          pendingUploadPhotoIds.delete(syncOpts.deletedPhotoId);
          recentlyDeletedPhotoIds.add(syncOpts.deletedPhotoId);
        }
        if (recentlyDeletedPhotoIds.size && !isApplyingRemoteState) {
          // Undo brought a deleted photo back: cancel its delete, or upload it again if the delete already went
          const present = photoIdsIn(state.photos);
          for (const id of Array.from(recentlyDeletedPhotoIds)) {
            if (!present.has(id) || id === syncOpts.deletedPhotoId) continue;
            recentlyDeletedPhotoIds.delete(id);
            pendingDeletedPhotoIds.delete(id);
            pendingUploadPhotoIds.add(id);
          }
        }
        if (syncOpts.fullSync) {
          pendingFullSync = true;
          pendingSyncRoot = true;
        } else if (syncOpts.syncRoot !== false && !syncOpts.dirtyDate && !syncOpts.changedPhotos?.length && !syncOpts.deletedPhotoId) {
          pendingSyncRoot = true;
        } else if (syncOpts.syncRoot === true) {
          pendingSyncRoot = true;
        }

        // Persist lightweight JSON in localStorage (photos live in IndexedDB so localStorage never overflows 5MB!)
        try {
          const lightweightState = { ...state, photos: {} };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(lightweightState));
        } catch (e) {
          console.warn('LocalStorage save warning:', e);
        }

        if (syncOpts.photosChanged || syncOpts.changedPhotos?.length || syncOpts.deletedPhotoId || syncOpts.fullSync) {
          // saveAllLocalPhotos() replaces the whole store: wait until the photos already on this
          // device are back in state, and write whatever state holds by then (never demo data)
          whenLocalPhotosReady()
            .then(() => (isDemoMode ? undefined : saveAllLocalPhotos(state.photos || {})))
            .catch((err) => {
              console.warn('IndexedDB photo persist notice:', err);
            });
        }

        persistPendingOps();

        if (!skipCloud && !isApplyingRemoteState && currentUser && cloudSync.isConfigured()) {
          if (isOffline()) markPendingSync();
          else scheduleCloudPush();
        }
      }

      function scheduleCloudPush() {
        if (cloudPushDebounceTimer) clearTimeout(cloudPushDebounceTimer);
        cloudPushDebounceTimer = setTimeout(() => {
          cloudPushDebounceTimer = null;
          pushStateToCloud();
        }, 250);
      }

      // -----------------------------------------------------------
      // 6. FIREBASE CLOUD SYNC LOGIC (GRANULAR SUBCOLLECTIONS + MERGE)
      // -----------------------------------------------------------
      function buildCloudPayload() {
        return sanitizeLifeOsPayload({
          trackers: state.trackers,
          logs: state.logs,
          moods: state.moods,
          routines: state.routines,
          todos: state.todos,
          reflections: state.reflections || {},
          photos: state.photos || {},
          restDays: state.restDays || [],
          sectionPrefs: state.sectionPrefs || {},
          onboardingDone: Boolean(state.onboardingDone),
          dayUpdatedAt: state.dayUpdatedAt || {},
          deleted: state.deleted
        });
      }

      function photoSignature(photos) {
        const parts = [];
        for (const [d, list] of Object.entries(photos || {})) {
          for (const p of (Array.isArray(list) ? list : [])) parts.push(`${d}|${p.id}|${p.caption}|${p.time}|${(p.dataUrl || '').length}`);
        }
        return parts.sort().join('\n');
      }

      function daysSignature(payload) {
        // Key order differs after a merge: compare canonically, or every snapshot would look like a change
        return canonicalJson([payload.logs, payload.moods, payload.reflections]);
      }

      /**
       * Merge cloud data into this device (sync-v2). `slice` says which part arrived: 'root', 'days',
       * 'photos' (live listeners) or 'full' (a pull). Afterwards the merged result is sent back if the
       * cloud is missing something this device has (root changes, queued days and photos).
       */
      function applyRemotePayload(remote, slice = 'full', applyOpts = {}) {
        if (!remote || isDemoMode) return false;
        // Live data from an account this device has not merged with yet waits for the first pull
        if (slice !== 'full' && !isSyncedWithCurrentUser()) return false;
        isApplyingRemoteState = true;
        try {
          const now = Date.now();
          const before = buildCloudPayload();
          const merged = mergeCloudPayloads(before, remote, {
            slice,
            now,
            protectedLocalPhotoIds: Array.from(pendingUploadPhotoIds),
            knownRemotePhotoIds: cloudSync.knownRemotePhotoIds ? cloudSync.knownRemotePhotoIds() : [],
            excludePhotoIds: Array.from(pendingDeletedPhotoIds),
            firstSync: Boolean(applyOpts.firstSync)
          });
          const photosChanged = photoSignature(before.photos) !== photoSignature(merged.photos);
          const stateChanged = photosChanged
            || rootFingerprint(before, now) !== rootFingerprint(merged, now)
            || daysSignature(before) !== daysSignature(merged);

          state.trackers = merged.trackers;
          state.logs = merged.logs;
          state.moods = merged.moods;
          state.routines = merged.routines;
          state.todos = merged.todos;
          state.reflections = merged.reflections;
          state.photos = merged.photos;
          state.restDays = merged.restDays || [];
          state.deleted = merged.deleted;
          state.sectionPrefs = { ...(state.sectionPrefs || {}), ...(merged.sectionPrefs || {}) };
          state.onboardingDone = Boolean(state.onboardingDone || merged.onboardingDone);
          state.dayUpdatedAt = merged.dayUpdatedAt || state.dayUpdatedAt || {};
          // What came from the cloud is now the saved version: the next save stamps only new edits
          stampBaseline = buildBaseline(state);
          // An Undo snapshot from before this merge would put back data the other device changed or deleted
          if (stateChanged) clearUndoSnapshot();
          // syncRoot: false: merging is not a local edit (the push-back below decides what to send)
          saveState(true, photosChanged ? { photosChanged: true, syncRoot: false } : { syncRoot: false });
          renderAll();

          // Send back what the cloud lacks (never while offline: see markPendingSync)
          if (currentUser && cloudSync.isConfigured()) {
            let needsPush = false;
            // A root snapshot from the local cache may be stale: wait for the server copy before writing back
            if ((slice === 'root' || slice === 'full') && !applyOpts.fromCache && rootFingerprint(merged, now) !== rootFingerprint(remote, now)) {
              pendingSyncRoot = true;
              needsPush = true;
            }
            if (slice === 'full' && (pendingDirtyDates.size || pendingUploadPhotoIds.size || pendingDeletedPhotoIds.size || pendingFullSync || pendingClearCloudDays)) {
              needsPush = true;
            }
            if (needsPush) {
              persistPendingOps();
              if (isOffline()) markPendingSync();
              else scheduleCloudPush();
            }
          }
          return true;
        } finally {
          isApplyingRemoteState = false;
        }
      }

      /** Sends queued changes. Returns true when everything queued went up (or there was nothing to send). */
      async function pushStateToCloud(forceFull = false) {
        if (!cloudSync.isConfigured() || !currentUser || isDemoMode) return false;
        // Nothing goes up before this device has merged with the account (pullStateFromCloud)
        if (!isSyncedWithCurrentUser()) {
          if (forceFull) pendingFullSync = true;
          persistPendingOps();
          return false;
        }
        if (isOffline()) {
          if (forceFull) pendingFullSync = true;
          persistPendingOps();
          markPendingSync();
          return false;
        }
        const full = forceFull || pendingFullSync;
        const clearDays = pendingClearCloudDays;
        const dates = Array.from(pendingDirtyDates);
        const uploads = Array.from(pendingUploadPhotoIds);
        const present = photoIdsIn(state.photos);
        // A photo back in state (Undo) must not be deleted
        const deletes = Array.from(pendingDeletedPhotoIds).filter((id) => !present.has(id));
        const syncRoot = pendingSyncRoot || full;
        pendingFullSync = false;
        pendingSyncRoot = false;
        pendingClearCloudDays = false;

        const changedPhotos = [];
        for (const [dateKey, list] of Object.entries(state.photos || {})) {
          for (const photo of (Array.isArray(list) ? list : [])) {
            if (uploads.includes(photo.id)) changedPhotos.push({ dateKey, photo });
          }
        }
        const options: SyncChangeOptions = full
          ? { fullSync: true, syncRoot: true, deletedPhotoIds: deletes }
          : { dirtyDates: dates, changedPhotos, deletedPhotoIds: deletes, syncRoot };

        try {
          if (clearDays) await cloudSync.deleteAllDaysAndPhotos(currentUser);
          await cloudSync.pushState(currentUser, buildCloudPayload(), options);
          dates.forEach((d) => pendingDirtyDates.delete(d));
          uploads.forEach((id) => pendingUploadPhotoIds.delete(id));
          Array.from(pendingDeletedPhotoIds).forEach((id) => {
            if (deletes.includes(id) || present.has(id)) pendingDeletedPhotoIds.delete(id);
          });
          if (full) {
            // A full push sent every day and photo in state
            Object.keys(state.logs || {}).forEach((d) => pendingDirtyDates.delete(d));
            present.forEach((id) => pendingUploadPhotoIds.delete(id));
          }
          persistPendingOps();
          return true;
        } catch (err) {
          console.warn('Firebase cloud push notice:', err);
          if (full) pendingFullSync = true;
          if (syncRoot) pendingSyncRoot = true;
          if (clearDays) pendingClearCloudDays = true;
          persistPendingOps();
          markPendingSync();
          return false;
        }
      }

      /**
       * Fix-1: after being offline (or after a failed push), read the cloud from the server, merge it
       * with what was changed here, then send the result. The pending mark is cleared only on success.
       */
      /** Clear all while offline: delete the cloud days and photos before pulling, or the pull brings them back. */
      async function runPendingCloudClear() {
        if (!pendingClearCloudDays || !currentUser || isOffline() || !isSyncedWithCurrentUser()) return;
        await cloudSync.deleteAllDaysAndPhotos(currentUser);
        pendingClearCloudDays = false;
        persistPendingOps();
      }

      let reconnectSyncRunning = false;
      async function syncAfterReconnect() {
        if (reconnectSyncRunning || !currentUser || !cloudSync.isConfigured() || isDemoMode || isOffline()) return;
        if (!isSyncedWithCurrentUser()) return;
        let pending = false;
        try { pending = localStorage.getItem(PENDING_SYNC_KEY) === '1'; } catch (e) {}
        if (!pending) return;
        reconnectSyncRunning = true;
        try {
          await whenLocalPhotosReady();
          await runPendingCloudClear();
          const remote = await cloudSync.pullState(currentUser, { fromServer: true });
          if (remote) applyRemotePayload(remote, 'full');
          if (cloudPushDebounceTimer) {
            clearTimeout(cloudPushDebounceTimer);
            cloudPushDebounceTimer = null;
          }
          pendingSyncRoot = true;
          const ok = await pushStateToCloud(!remote);
          if (ok) {
            try { localStorage.removeItem(PENDING_SYNC_KEY); } catch (e) {}
          }
        } catch (err) {
          // Server not reachable yet: keep the mark and try again on the next 'online' or sign-in
          console.warn('Firebase reconnect sync notice:', err);
        } finally {
          reconnectSyncRunning = false;
        }
      }
      if (typeof window !== 'undefined') {
        window.addEventListener('online', () => {
          // A first sync that failed offline is retried as a normal pull; otherwise send what was queued
          if (currentUser && firstSyncUid === currentUser.uid) pullStateFromCloud(true);
          else syncAfterReconnect();
        });
      }

      async function pullStateFromCloud(silent = false) {
        if (!cloudSync.isConfigured() || !currentUser || isDemoMode) {
          if (!silent) {
            showToast('บันทึกข้อมูลลงในเครื่องเรียบร้อยแล้ว', 'info');
          }
          return;
        }
        try {
          await whenLocalPhotosReady();
          const user = currentUser;
          const firstSync = firstSyncUid === user.uid;
          if (!firstSync) await runPendingCloudClear();
          const remote = await cloudSync.pullState(user);
          if (currentUser !== user) return; // signed out or switched while reading
          if (remote && applyRemotePayload(remote, 'full', { firstSync })) {
            if (firstSync) firstSyncUid = null;
            setSyncedUid(user.uid);
            if (!silent) {
              showToast('ซิงค์และผสานข้อมูลจาก Firebase Cloud สำเร็จ!', 'success');
            }
          } else {
            // No data in this account yet: this device's data becomes the account's data
            if (firstSyncUid === user.uid) firstSyncUid = null;
            setSyncedUid(user.uid);
            await pushStateToCloud(true);
            if (!silent) {
              showToast('อัปโหลดข้อมูลเริ่มต้นขึ้น Firebase Cloud แล้ว', 'success');
            }
          }
        } catch (err) {
          console.warn('Firebase cloud pull notice:', err);
          if (!silent) {
            showToast('ซิงค์ข้อมูลในเครื่องเรียบร้อยแล้ว', 'info');
          }
        }
      }

      function updateAuthUI() {
        const userLabel = document.getElementById('authUserLabel');
        const subLabel = document.getElementById('authSubLabel');
        const actionText = document.getElementById('btnAuthActionText');
        const loggedInPanel = document.getElementById('authLoggedInPanel');
        const guestContainer = document.getElementById('authGuestContainer');
        const emailLabel = document.getElementById('authCurrentUserEmail');
        const statusDot = document.getElementById('cloudStatusDot');

        if (currentUser) {
          const displayLabel = currentUser.displayName || currentUser.email || 'เข้าสู่ระบบแล้ว';
          if (userLabel) userLabel.textContent = displayLabel;
          if (subLabel) subLabel.textContent = 'ซิงค์ Firebase Cloud อัตโนมัติ';
          if (actionText) actionText.textContent = 'บัญชีของฉัน';
          if (loggedInPanel) loggedInPanel.classList.remove('hidden');
          if (guestContainer) guestContainer.classList.add('hidden');
          if (emailLabel) emailLabel.textContent = currentUser.email || displayLabel;
          if (statusDot) {
            statusDot.classList.remove('bg-amber-400');
            statusDot.classList.add('bg-emerald-500');
          }
        } else {
          if (userLabel) userLabel.textContent = 'บัญชีส่วนตัว';
          if (subLabel) subLabel.textContent = cloudSync.isConfigured()
            ? 'ซิงค์ Firebase คอม & มือถือ'
            : 'เก็บข้อมูลในเครื่อง (Local)';
          if (actionText) actionText.textContent = 'เข้าสู่ระบบ';
          if (loggedInPanel) loggedInPanel.classList.add('hidden');
          if (guestContainer) guestContainer.classList.remove('hidden');
          if (statusDot) {
            statusDot.classList.remove('bg-emerald-500');
            statusDot.classList.add('bg-amber-400');
          }
        }
      }

      // -----------------------------------------------------------
      // 17. EVENT LISTENERS & INTERACTIONS
      // -----------------------------------------------------------
      function setupEventListeners() {
        // Navigation clicks
        bindNavEvents();

        // Theme toggles with persistence
        bindThemeEvents();

        // Date selectors + quick action header buttons
        bindDateAndShortcutEvents();

        // Rest Day Toggle (Protects Streaks!)
        bindRestDayEvents();

        // Weekly Review Modal
        bindWeeklyReviewEvents();

        // Demo Mode Sandbox (1-Click Enter & Safe Exit)
        function enterDemoMode() {
          if (!isDemoMode) {
            realStateSnapshot = JSON.stringify(state);
            realStateSnapshotDay = getTodayISO();
          }
          isDemoMode = true;
          clearUndoSnapshot();
          const demo = buildDemoDataset(getTodayISO());
          state = {
            ...buildDefaultState(),
            ...demo,
            selectedDate: getTodayISO(),
            activeView: state.activeView || 'today',
            analyticsStartDate: addDaysISO(getTodayISO(), -13),
            analyticsEndDate: getTodayISO(),
            analyticsPreset: '14'
          };
          renderAll();
          showToast('✨ เปิดโหมดตัวอย่าง 12 สัปดาห์แล้ว (ข้อมูลจริงของคุณปลอดภัย)', 'success');
        }
        function exitDemoMode() {
          if (!isDemoMode) return;
          // Opened from `?demo=1`: the first cloud pull was skipped, so reload without the flag
          // to run the normal startup (local load + cloud pull) instead of restoring a stale snapshot
          try {
            const url = new URL(window.location.href);
            if (url.searchParams.has('demo')) {
              url.searchParams.delete('demo');
              window.location.replace(url.pathname + url.search + url.hash);
              return;
            }
          } catch (e) {}
          isDemoMode = false;
          clearUndoSnapshot();
          if (realStateSnapshot) {
            try {
              state = JSON.parse(realStateSnapshot);
            } catch (e) {
              state = loadLocalState();
            }
            realStateSnapshot = null;
            // Midnight passed while looking at the sample: the snapshot still points at the old day
            if (realStateSnapshotDay !== getTodayISO()) moveStateToDay(state, getTodayISO());
          }
          // The restored state is the last saved one: compare later saves with it
          stampBaseline = buildBaseline(state);
          // The snapshot misses photos if demo opened before the startup hydrate finished
          hydrateLocalPhotos();
          renderAll();
          showToast('กลับสู่ข้อมูลจริงของคุณเรียบร้อยแล้ว', 'info');
        }
        document.getElementById('btnTryDemoMode')?.addEventListener('click', enterDemoMode);
        document.getElementById('btnExitDemoMode')?.addEventListener('click', exitDemoMode);
        // `/?demo=1` opens Demo Mode before init() does its first render (no sign-in, real data untouched)
        if (new URLSearchParams(window.location.search).get('demo') === '1') {
          enterDemoMode();
        }
        document.getElementById('btnDismissOnboardingBanner')?.addEventListener('click', () => {
          try { sessionStorage.setItem('vela_welcome_dismissed', '1'); } catch (e) {}
          document.getElementById('welcomeOnboardingBanner')?.classList.add('hidden');
        });

        // 3-Step Quick Onboarding Wizard
        bindOnboardingEvents();

        // Mobile Quick-Add Floating Action Button (FAB)
        bindFabEvents();

        // Modal 1: Custom Tracker Builder
        bindTrackerModalEvents();

        // Quick Add Todo in Daily Hub + Day Todo Filters (All vs Pending)
        bindTodayHubEvents();

        // Modal 2: Task / Routine Builder Modal (Supports Create & Edit)
        bindTaskModalEvents();

        // Heatmap range change
        bindHabitsEvents();

        // Mood Atlas interactions
        bindMoodEvents();
        bindQuickMoodEvents();
        bindEveningCardEvents();
        bindHapticsSetting();
        bindModalFocus();

        // Todo view sub-tabs & filters
        bindTodosEvents();

        // Calendar mode & navigation
        bindCalendarEvents();

        // Analytics metric & chart type selectors
        bindAnalyticsEvents();

        // Quick Day Jump Pills
        bindQuickDayEvents();

        // Daily Reflection & Bio-Factors Save
        bindReflectionEvents();

        // Preset Tracker Library Modal
        bindPresetLibraryEvents();

        // Photo Memories Upload, Paste, Drag-and-Drop
        bindPhotoEvents();
        bindSharedPhotosEvents();

        // Lightbox Modal Controls
        bindLightboxEvents();

        // Safety Confirmation Modal Buttons
        bindConfirmModalEvents();

        // Close any open modal when pressing Escape
        bindEscapeToClose();

        // Clear All Data to Zero Button (Safely inside Account/Settings Danger Zone + 2-step checkbox confirmation + Undo)
        document.getElementById('btnClearAllData')?.addEventListener('click', () => {
          closeAuthModal();
          // Demo Mode: clear the sample only. isDemoMode stays true, so saveState()/cloud sync stay blocked
          // and the real data (localStorage, IndexedDB photos, cloud) is never touched.
          if (isDemoMode) {
            openSafetyConfirm({
              title: 'ล้างข้อมูลตัวอย่างใช่หรือไม่?',
              message: 'ล้างเฉพาะข้อมูลตัวอย่างที่กำลังดูอยู่ ข้อมูลจริงของคุณไม่ถูกแตะต้อง ถ้าต้องการล้างข้อมูลจริง ให้ออกจากโหมดตัวอย่างก่อน',
              confirmText: 'ล้างข้อมูลตัวอย่าง',
              requireCheckbox: true,
              onConfirm: () => {
                if (!isDemoMode) return;
                saveUndoSnapshot();
                state = buildDefaultState();
                renderAll();
                showToast('ล้างข้อมูลตัวอย่างแล้ว ข้อมูลจริงยังอยู่ครบ', 'info', true);
              }
            });
            return;
          }
          openSafetyConfirm({
            title: 'ต้องการล้างข้อมูลทั้งหมดเป็นศูนย์ใช่หรือไม่?',
            message: currentUser
              ? 'ข้อมูลแทร็กเกอร์ อารมณ์ รายการสิ่งที่ต้องทำ และรูปภาพทั้งหมดจะถูกรีเซ็ตเป็นศูนย์ ข้อมูลจะถูกลบในทุกอุปกรณ์ที่ล็อกอินบัญชีนี้ (หากต้องการลบเฉพาะเครื่องนี้ ให้ออกจากระบบก่อน) กรุณาติ๊กยืนยันด้านล่างก่อนกดล้างข้อมูล'
              : 'ข้อมูลแทร็กเกอร์ อารมณ์ รายการสิ่งที่ต้องทำ และรูปภาพทั้งหมดในเครื่องนี้จะถูกรีเซ็ตเป็นศูนย์ ป้องกันการเผลอกดโดนโดยไม่ตั้งใจ กรุณาติ๊กยืนยันด้านล่างก่อนกดล้างข้อมูล',
            confirmText: 'ยืนยันล้างข้อมูลทั้งหมด',
            requireCheckbox: true,
            onConfirm: () => {
              if (isDemoMode) return;
              // Undo puts every day and photo back in the cloud too (they are deleted there below)
              saveUndoSnapshot({ fullSyncOnRestore: true });
              const previousPhotoIds = photoIdsIn(state.photos);
              // Decision จ: keep the deletion markers so every signed-in device removes the items too
              state = { ...buildDefaultState(), deleted: state.deleted };
              previousPhotoIds.forEach((id) => {
                pendingDeletedPhotoIds.add(id);
                pendingUploadPhotoIds.delete(id);
                recentlyDeletedPhotoIds.add(id);
              });
              pendingDirtyDates.clear();
              if (currentUser && cloudSync.isConfigured()) pendingClearCloudDays = true;
              saveState(false, { fullSync: true, photosChanged: true });
              renderAll();
              showToast('รีเซ็ตข้อมูลทั้งหมดเป็นศูนย์เรียบร้อยแล้ว', 'info', true);
            }
          });
        });

        // Delegated Clicks for Dynamic Elements (Trackers, Heatmaps, Emotions, Tasks, Collapsible Sections, Onboarding)
        // + direct numeric input change for trackers & onboarding step 2 controls
        bindDelegatedEvents();

        // Modal 3: Firebase Auth & Settings Modal
        const modalAuth = document.getElementById('modalAuth');
        function openAuthModal() {
          modalAuth.classList.remove('hidden');
          modalAuth.classList.add('flex');
          updateAuthUI();
        }
        function closeAuthModal() {
          modalAuth.classList.add('hidden');
          modalAuth.classList.remove('flex');
        }
        document.getElementById('btnOpenAuthModal')?.addEventListener('click', openAuthModal);
        document.getElementById('btnOpenAuthMobile')?.addEventListener('click', openAuthModal);
        document.getElementById('btnCloseAuthModal')?.addEventListener('click', closeAuthModal);
        document.getElementById('btnForceSync')?.addEventListener('click', () => pullStateFromCloud(false));
        document.getElementById('btnCloudPullNow')?.addEventListener('click', () => pullStateFromCloud(false));
        document.getElementById('btnTryDemoFromAuth')?.addEventListener('click', () => {
          closeAuthModal();
          enterDemoMode();
        });

        // Google OAuth Sign-In Handler (Firebase Auth)
        document.getElementById('btnGoogleOAuth')?.addEventListener('click', async () => {
          const feedback = document.getElementById('authFeedbackMsg');
          if (feedback) {
            feedback.classList.remove('hidden');
            feedback.className = 'text-xs font-medium p-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300';
            feedback.textContent = 'กำลังเข้าสู่ระบบด้วยบัญชี Google...';
          }
          if (!cloudSync.isConfigured()) {
            if (feedback) {
              feedback.className = 'text-xs font-medium p-3 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300';
              feedback.textContent = 'ระบบกำลังรอการตั้งค่า Firebase Cloud (ระหว่างนี้ข้อมูลจะบันทึกไว้ในเครื่องอัตโนมัติ)';
            }
            return;
          }
          try {
            interactiveSignIn = true;
            const user = await cloudSync.signInWithGoogle();
            currentUser = user;
            prepareSyncFor(user, true);
            updateAuthUI();
            if (feedback) {
              feedback.className = 'text-xs font-medium p-3 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
              feedback.textContent = 'เข้าสู่ระบบสำเร็จ! กำลังซิงค์ข้อมูลจาก Firebase Cloud...';
            }
            await pullStateFromCloud(false);
            interactiveSignIn = false;
            setTimeout(closeAuthModal, 700);
          } catch (err) {
            interactiveSignIn = false;
            if (feedback) {
              feedback.className = 'text-xs font-medium p-3 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400';
              feedback.textContent = `ไม่สามารถเข้าสู่ระบบได้: ${err?.message || err}`;
            }
          }
        });

        document.getElementById('btnSignOut')?.addEventListener('click', async () => {
          if (unsubscribeCloudState) {
            unsubscribeCloudState();
            unsubscribeCloudState = null;
          }
          await cloudSync.signOutUser();
          currentUser = null;
          // From now on this device's changes are its own: a later sign-in starts with a first sync
          setSyncedUid(null);
          firstSyncUid = null;
          updateAuthUI();
          showToast('ออกจากระบบเรียบร้อยแล้ว', 'info');
        });

        // Backup button listener below

        // Built-in Focus / Pomodoro Timer Logic
        bindFocusTimerEvents();

        // Import JSON Backup
        const importInput = document.getElementById('inputImportJsonBackup');
        document.getElementById('btnImportJsonBackup').addEventListener('click', () => importInput.click());
        document.getElementById('btnImportJsonBackupAuth')?.addEventListener('click', () => importInput.click());
        importInput.addEventListener('change', e => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = async ev => {
            try {
              const imported = JSON.parse(ev.target.result);
              if (imported && Array.isArray(imported.trackers)) {
                // Decision ง / Fix-3: merge the backup in (never wipe newer work), photos included
                await whenLocalPhotosReady();
                if (isDemoMode) {
                  showToast('ออกจากโหมดตัวอย่างก่อน แล้วค่อยนำเข้าไฟล์สำรอง', 'info');
                  return;
                }
                saveUndoSnapshot();
                const merged = mergeBackupIntoState(buildCloudPayload(), imported, Date.now());
                state.trackers = merged.trackers;
                state.routines = merged.routines;
                state.todos = merged.todos;
                state.restDays = merged.restDays || [];
                state.deleted = merged.deleted;
                state.logs = merged.logs;
                state.moods = merged.moods;
                state.reflections = merged.reflections;
                state.photos = merged.photos;
                state.dayUpdatedAt = merged.dayUpdatedAt || {};
                state.sectionPrefs = { ...(state.sectionPrefs || {}), ...(merged.sectionPrefs || {}) };
                state.onboardingDone = Boolean(state.onboardingDone || merged.onboardingDone);
                // Already stamped by the merge: do not stamp again
                stampBaseline = buildBaseline(state);
                photoIdsIn(imported.photos).forEach((id) => pendingUploadPhotoIds.add(id));
                saveState(false, { fullSync: true, photosChanged: true });
                renderAll();
                showToast('นำเข้าไฟล์สำรองแล้ว รวมกับข้อมูลเดิม ไม่มีอะไรถูกลบ', 'success', true);
              } else {
                showToast('รูปแบบไฟล์สำรองไม่ถูกต้อง', 'error');
              }
            } catch (err) {
              showToast('ไม่สามารถอ่านไฟล์ JSON นี้ได้', 'error');
            }
          };
          reader.readAsText(file);
          e.target.value = '';
        });

        // Command Palette & Global Search (Ctrl+K / Cmd+K)
        bindCommandPaletteEvents();

        // Backdrop click-to-close on all modals
        bindBackdropClose();
        bindCommandPaletteKeyEvents();

        // Interactive Box Breathing Exercise
        bindBreathingEvents();

        // CSV Spreadsheet Export + JSON Backup
        bindDataExportEvents();
      }

      // PWA install prompt + banner live in src/ui/pwaInstall.ts (window listeners registered here, as before)
      registerPwaInstallPrompt();

      // -----------------------------------------------------------
      // 18. INITIALIZE APP, INDEXEDDB HYDRATION & FIREBASE AUTH
      // -----------------------------------------------------------
      async function init() {
        setupEventListeners();
        setupPwaInstallListeners();
        bindDayRollover(ctx);
        switchView(state.activeView || 'today');
        renderAll();
        updateAuthUI();

        // Hydrate local photos from IndexedDB (never bloats localStorage 5MB quota)
        hydrateLocalPhotos();

        // Opened from a home-screen shortcut or with a shared photo: /?action=...
        runLaunchAction(ctx);

        cloudSync.onAuthChange(async (user) => {
          if (unsubscribeCloudState) {
            unsubscribeCloudState();
            unsubscribeCloudState = null;
          }
          currentUser = user;
          updateAuthUI();
          if (!user) {
            setSyncedUid(null);
            firstSyncUid = null;
          }
          if (user && cloudSync.isConfigured()) {
            prepareSyncFor(user, interactiveSignIn);
            let pending = false;
            try { pending = localStorage.getItem(PENDING_SYNC_KEY) === '1'; } catch (e) {}
            if (pending && !isOffline() && isSyncedWithCurrentUser()) await syncAfterReconnect();
            else await pullStateFromCloud(true);
            if (cloudSync.subscribeState) {
              unsubscribeCloudState = cloudSync.subscribeState(user, (remotePayload, slice, meta) => {
                applyRemotePayload(remotePayload, slice || 'full', { fromCache: Boolean(meta?.fromCache) });
              });
            }
          }
        });
      }

      
  init();
}
