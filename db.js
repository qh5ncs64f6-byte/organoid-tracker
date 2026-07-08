// Kleiner Promise-Wrapper um IndexedDB. Speichert:
// - lines: Organoidlinien { id, name, createdAt }
// - images: Bilder { id, lineId, blob, dateTaken, notes, passage, probenId, magnification, createdAt }
// - settings: einfache key/value Ablage (z.B. Liste bekannter Proben-IDs / Vergrößerungen)

const DB_NAME = 'organoid-tracker';
const DB_VERSION = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('lines')) {
        db.createObjectStore('lines', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('images')) {
        const store = db.createObjectStore('images', { keyPath: 'id' });
        store.createIndex('lineId', 'lineId', { unique: false });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const dbPromise = openDB();

function tx(storeName, mode) {
  return dbPromise.then(db => db.transaction(storeName, mode).objectStore(storeName));
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const DB = {
  // Lines
  async addLine(line) {
    const store = await tx('lines', 'readwrite');
    await reqToPromise(store.put(line));
  },
  async getLines() {
    const store = await tx('lines', 'readonly');
    return reqToPromise(store.getAll());
  },
  async getLine(id) {
    const store = await tx('lines', 'readonly');
    return reqToPromise(store.get(id));
  },
  async deleteLine(id) {
    const store = await tx('lines', 'readwrite');
    await reqToPromise(store.delete(id));
  },

  // Images
  async addImage(img) {
    const store = await tx('images', 'readwrite');
    await reqToPromise(store.put(img));
  },
  async getImagesForLine(lineId) {
    const store = await tx('images', 'readonly');
    const idx = store.index('lineId');
    return reqToPromise(idx.getAll(lineId));
  },
  async getAllImages() {
    const store = await tx('images', 'readonly');
    return reqToPromise(store.getAll());
  },
  async getImage(id) {
    const store = await tx('images', 'readonly');
    return reqToPromise(store.get(id));
  },
  async updateImage(img) {
    const store = await tx('images', 'readwrite');
    await reqToPromise(store.put(img));
  },
  async deleteImage(id) {
    const store = await tx('images', 'readwrite');
    await reqToPromise(store.delete(id));
  },
  async deleteImagesForLine(lineId) {
    const imgs = await this.getImagesForLine(lineId);
    const store = await tx('images', 'readwrite');
    for (const img of imgs) await reqToPromise(store.delete(img.id));
  },

  // Settings (chip-list Werte etc.)
  async getSetting(key, fallback) {
    const store = await tx('settings', 'readonly');
    const res = await reqToPromise(store.get(key));
    return res ? res.value : fallback;
  },
  async setSetting(key, value) {
    const store = await tx('settings', 'readwrite');
    await reqToPromise(store.put({ key, value }));
  },

  // Für Export: alle Stores auslesen
  async exportAll() {
    const [lines, images] = await Promise.all([this.getLines(), this.getAllImages()]);
    const settingsStore = await tx('settings', 'readonly');
    const settings = await reqToPromise(settingsStore.getAll());
    return { lines, images, settings };
  },
};

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function base64ToBlob(base64) {
  const res = await fetch(base64);
  return res.blob();
}
