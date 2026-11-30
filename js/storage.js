/**
 * js/storage.js
 * Offline-first browser storage using IndexedDB sync queue (with localStorage fallback),
 * ASHA identity persistence, and real idempotent server sync with exponential backoff.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'asha_awaaz_patients_v2';
  const LEGACY_STORAGE_KEY = 'asha_dhadkan_patients_v1';
  const OFFLINE_SIM_KEY = 'asha_awaaz_offline_sim_v1';
  const PROFILE_KEY = 'asha_awaaz_profile_v1';
  const QUEUE_FALLBACK_KEY = 'asha_awaaz_sync_queue_v1';

  const IDB_NAME = 'asha_awaaz_db';
  const IDB_VERSION = 1;
  const IDB_STORE = 'sync_queue';

  const dict = root.AshaDictionary;

  let retryTimer = null;
  let retryDelayMs = 2000;
  const MAX_RETRY_DELAY_MS = 30000;

  function generateUUID() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') {
      return root.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  // ---------------------------------------------------------------------------
  // ASHA Profile (Name + Village)
  // ---------------------------------------------------------------------------
  function getAshaProfile() {
    try {
      const raw = root.localStorage.getItem(PROFILE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.ashaName) {
        return {
          ashaName: String(parsed.ashaName).trim(),
          village: String(parsed.village || '').trim()
        };
      }
      return null;
    } catch (_err) {
      return null;
    }
  }

  function saveAshaProfile(ashaName, village) {
    const profile = {
      ashaName: String(ashaName || '').trim(),
      village: String(village || '').trim()
    };
    try {
      root.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    } catch (_err) {
      // ignore
    }
    return profile;
  }

  // ---------------------------------------------------------------------------
  // Patient Records (localStorage)
  // ---------------------------------------------------------------------------
  function loadPatients() {
    try {
      let raw = root.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        raw = root.localStorage.getItem(LEGACY_STORAGE_KEY);
      }
      if (!raw) {
        const seeded = dict.createSamplePatients();
        savePatients(seeded);
        return seeded;
      }
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
      const seeded = dict.createSamplePatients();
      savePatients(seeded);
      return seeded;
    } catch (_err) {
      return dict.createSamplePatients();
    }
  }

  function savePatients(patients) {
    try {
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify(patients));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function addOrUpdatePatient(record) {
    const list = loadPatients();
    const existingIdx = record.id ? list.findIndex((p) => p.id === record.id) : -1;
    if (existingIdx >= 0) {
      list[existingIdx] = record;
    } else {
      list.unshift(record);
    }
    savePatients(list);
    return record;
  }

  function markFollowupDone(patientId) {
    const list = loadPatients();
    const idx = list.findIndex((p) => p.id === patientId);
    if (idx >= 0) {
      list[idx].followupDone = !list[idx].followupDone;
      list[idx].synced = false;
      savePatients(list);
      enqueueForSync(list[idx]);
    }
    return list;
  }

  function resetDemoPatients() {
    const seeded = dict.createSamplePatients();
    savePatients(seeded);
    return seeded;
  }

  // ---------------------------------------------------------------------------
  // IndexedDB Sync Queue (with localStorage fallback)
  // ---------------------------------------------------------------------------
  function openQueueDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in root)) {
        return reject(new Error('IndexedDB unavailable'));
      }
      const req = root.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IDB open failed'));
    });
  }

  function readFallbackQueue() {
    try {
      const raw = root.localStorage.getItem(QUEUE_FALLBACK_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_err) {
      return [];
    }
  }

  function writeFallbackQueue(items) {
    try {
      root.localStorage.setItem(QUEUE_FALLBACK_KEY, JSON.stringify(items));
    } catch (_err) {
      // ignore
    }
  }

  async function enqueueForSync(record) {
    if (!record || !record.id) return;
    try {
      const db = await openQueueDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (_err) {
      const q = readFallbackQueue();
      const idx = q.findIndex((item) => item.id === record.id);
      if (idx >= 0) q[idx] = record;
      else q.push(record);
      writeFallbackQueue(q);
    }
  }

  async function getSyncQueue() {
    try {
      const db = await openQueueDb();
      const items = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return items;
    } catch (_err) {
      return readFallbackQueue();
    }
  }

  async function removeSyncedIds(ids) {
    if (!ids || ids.length === 0) return;
    const idSet = new Set(ids);
    try {
      const db = await openQueueDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        for (const id of ids) {
          store.delete(id);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (_err) {
      const remaining = readFallbackQueue().filter((item) => !idSet.has(item.id));
      writeFallbackQueue(remaining);
    }
  }

  async function getPendingSyncRecords() {
    const queued = await getSyncQueue();
    const patients = loadPatients();
    const map = new Map();
    for (const p of patients) {
      if (!p.synced) map.set(p.id, p);
    }
    for (const q of queued) {
      map.set(q.id, q);
    }
    return Array.from(map.values());
  }

  function clearRetryTimer() {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  async function syncToServer(onComplete) {
    if (!isAppOnline()) {
      return { syncedCount: 0, acceptedIds: [], offline: true };
    }

    const pending = await getPendingSyncRecords();
    if (pending.length === 0) {
      retryDelayMs = 2000;
      clearRetryTimer();
      return { syncedCount: 0, acceptedIds: [] };
    }

    try {
      const resp = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ records: pending })
      });

      if (!resp.ok) {
        throw new Error(`Sync HTTP ${resp.status}`);
      }

      const data = await resp.json();
      const acceptedIds = Array.isArray(data.acceptedIds) ? data.acceptedIds : [];
      const acceptedSet = new Set(acceptedIds);

      await removeSyncedIds(acceptedIds);

      const list = loadPatients();
      const updated = list.map((p) => (acceptedSet.has(p.id) ? Object.assign({}, p, { synced: true }) : p));
      savePatients(updated);

      retryDelayMs = 2000;
      clearRetryTimer();

      const result = { syncedCount: acceptedIds.length, acceptedIds, patients: updated };
      if (typeof onComplete === 'function') onComplete(result);
      return result;
    } catch (_err) {
      // Exponential backoff retry while online
      clearRetryTimer();
      if (isAppOnline()) {
        const delay = retryDelayMs;
        retryDelayMs = Math.min(retryDelayMs * 2, MAX_RETRY_DELAY_MS);
        retryTimer = setTimeout(() => {
          syncToServer(onComplete);
        }, delay);
      }
      return { syncedCount: 0, acceptedIds: [], error: true };
    }
  }

  // ---------------------------------------------------------------------------
  // Online / Offline State
  // ---------------------------------------------------------------------------
  function getSimulatedOffline() {
    try {
      return root.localStorage.getItem(OFFLINE_SIM_KEY) === 'true';
    } catch (_err) {
      return false;
    }
  }

  function setSimulatedOffline(flag) {
    try {
      root.localStorage.setItem(OFFLINE_SIM_KEY, flag ? 'true' : 'false');
    } catch (_err) {
      // ignore
    }
  }

  function isAppOnline() {
    if (getSimulatedOffline()) return false;
    return typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  }

  root.AshaStorage = {
    generateUUID,
    getAshaProfile,
    saveAshaProfile,
    loadPatients,
    savePatients,
    addOrUpdatePatient,
    markFollowupDone,
    resetDemoPatients,
    enqueueForSync,
    getSyncQueue,
    getPendingSyncRecords,
    syncToServer,
    getSimulatedOffline,
    setSimulatedOffline,
    isAppOnline
  };
})(typeof window !== 'undefined' ? window : globalThis);
