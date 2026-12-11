import { MediaAsset, MediaType, ProjectState } from '../types/editor';

const DB_NAME = 'FrameCutStudioDB';
const DB_VERSION = 1;
const STORE_MEDIA = 'mediaBlobs';
const STORE_PROJECT = 'projects';
const LOCAL_PROJECT_KEY = 'framecut_active_project_v1';

interface StoredMediaRecord {
  id: string;
  name: string;
  type: MediaType;
  mimeType: string;
  duration: number;
  width: number;
  height: number;
  blob: Blob;
  thumbnailDataUrl?: string;
  waveform?: number[];
  sizeBytes: number;
  createdAt: number;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PROJECT)) {
        db.createObjectStore(STORE_PROJECT, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectLocally(project: ProjectState): Promise<void> {
  try {
    localStorage.setItem(LOCAL_PROJECT_KEY, JSON.stringify(project));
  } catch {
    // ignore quota fallback
  }
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECT, 'readwrite');
      tx.objectStore(STORE_PROJECT).put({ ...project, id: 'active_project' });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // IndexedDB optional fallback
  }
}

export async function loadProjectLocally(): Promise<ProjectState | null> {
  try {
    const db = await openDB();
    const fromIdb = await new Promise<ProjectState | null>((resolve) => {
      const tx = db.transaction(STORE_PROJECT, 'readonly');
      const req = tx.objectStore(STORE_PROJECT).get('active_project');
      req.onsuccess = () => resolve((req.result as ProjectState) || null);
      req.onerror = () => resolve(null);
    });
    if (fromIdb) return fromIdb;
  } catch {
    // fallback to localStorage
  }

  try {
    const raw = localStorage.getItem(LOCAL_PROJECT_KEY);
    return raw ? (JSON.parse(raw) as ProjectState) : null;
  } catch {
    return null;
  }
}

export async function saveMediaAssetToDB(
  asset: MediaAsset,
  blob: Blob
): Promise<void> {
  try {
    const db = await openDB();
    const record: StoredMediaRecord = {
      id: asset.id,
      name: asset.name,
      type: asset.type,
      mimeType: asset.mimeType,
      duration: asset.duration,
      width: asset.width,
      height: asset.height,
      blob,
      thumbnailDataUrl: asset.thumbnailUrl,
      waveform: asset.waveform,
      sizeBytes: asset.sizeBytes,
      createdAt: asset.createdAt,
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not persist media blob to IndexedDB:', err);
  }
}

export async function loadAllMediaFromDB(): Promise<
  Array<{ asset: MediaAsset; blob: Blob }>
> {
  try {
    const db = await openDB();
    const records = await new Promise<StoredMediaRecord[]>((resolve) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const req = tx.objectStore(STORE_MEDIA).getAll();
      req.onsuccess = () => resolve((req.result as StoredMediaRecord[]) || []);
      req.onerror = () => resolve([]);
    });

    return records.map((rec) => {
      const url = URL.createObjectURL(rec.blob);
      return {
        blob: rec.blob,
        asset: {
          id: rec.id,
          name: rec.name,
          type: rec.type,
          mimeType: rec.mimeType,
          duration: rec.duration,
          width: rec.width,
          height: rec.height,
          url,
          thumbnailUrl: rec.thumbnailDataUrl || (rec.type === 'image' ? url : undefined),
          waveform: rec.waveform,
          sizeBytes: rec.sizeBytes,
          createdAt: rec.createdAt,
        },
      };
    });
  } catch {
    return [];
  }
}

export async function deleteMediaFromDB(id: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function clearProjectAndMediaDB(): Promise<void> {
  try {
    localStorage.removeItem(LOCAL_PROJECT_KEY);
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_MEDIA, STORE_PROJECT], 'readwrite');
      tx.objectStore(STORE_MEDIA).clear();
      tx.objectStore(STORE_PROJECT).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}
