import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';

// Yalnızca bu telefonda tutulan bilgiler: yarım kalan yazılar, konularda kalınan yer, sonra okunacaklar.

// --- Taslaklar ---

const DRAFT = 'draft:';

/**
 * Yazı kutusundaki metni telefonda saklar; ekran kapanıp açılınca geri gelir.
 * clear() gönderimden sonra çağrılır.
 */
export function useDraft(key: string, text: string, setText: (t: string) => void) {
  const loaded = useRef(false);
  const current = useRef(text);
  current.current = text;
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    loaded.current = false;
    let alive = true;
    AsyncStorage.getItem(DRAFT + key)
      .then((v) => {
        if (!alive) return;
        // Kullanıcı bu arada yazmaya başladıysa ezme.
        if (v && !current.current.trim()) {
          setText(v);
          setRestored(true);
        }
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!loaded.current) return;
    const timer = setTimeout(() => {
      (text.trim() ? AsyncStorage.setItem(DRAFT + key, text) : AsyncStorage.removeItem(DRAFT + key)).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [key, text]);
  return {
    restored,
    clear: () => {
      setRestored(false);
      AsyncStorage.removeItem(DRAFT + key).catch(() => {});
    },
  };
}

// --- Konuda kalınan yer ---

export type ReadPos = { page: number; total: number; at: number };
const POS_KEY = 'read-pos-v1';
const MAX_POS = 400;
let positions: Record<string, ReadPos> | null = null;
const posReady = AsyncStorage.getItem(POS_KEY)
  .then((raw) => {
    positions = raw ? JSON.parse(raw) : {};
  })
  .catch(() => {
    positions = {};
  });

export async function readPos(topicId: number) {
  await posReady;
  return positions?.[topicId] ?? null;
}

/** Görülen en ileri sayfa ve o anki mesaj sayısı. */
export async function saveReadPos(topicId: number, page: number, total: number) {
  await posReady;
  const all = positions ?? {};
  const old = all[topicId];
  all[topicId] = { page: Math.max(page, old?.page ?? 0), total: Math.max(total, old?.total ?? 0), at: Date.now() };
  const keys = Object.keys(all);
  if (keys.length > MAX_POS) {
    keys.sort((a, b) => all[a].at - all[b].at);
    for (const k of keys.slice(0, keys.length - MAX_POS)) delete all[k];
  }
  positions = all;
  AsyncStorage.setItem(POS_KEY, JSON.stringify(all)).catch(() => {});
}

// --- İzlenen Reels ---

const SEEN_KEY = 'reels-seen-v1';
const MAX_SEEN = 6000;
let seenReels: string[] = [];
let seenSet = new Set<string>();
const seenReady = AsyncStorage.getItem(SEEN_KEY)
  .then((raw) => {
    seenReels = raw ? JSON.parse(raw) : [];
    seenSet = new Set(seenReels);
  })
  .catch(() => {});
let seenTimer: ReturnType<typeof setTimeout> | null = null;

/** Daha önce izlenen Reels gönderileri. */
export async function loadSeenReels() {
  await seenReady;
  return seenSet;
}

const NEWEST_KEY = 'reels-newest-v1';
let newestSeen: string | null = null;
const newestReady = AsyncStorage.getItem(NEWEST_KEY)
  .then((v) => {
    newestSeen = v;
  })
  .catch(() => {});

/** İzlenen en yeni gönderinin tarihi; yeni akış buraya gelince eski oturumun kaldığı yerden devam eder. */
export async function newestSeenReel() {
  await newestReady;
  return newestSeen;
}

export function markReelSeen(key: string, date?: string) {
  if (date && (!newestSeen || date > newestSeen)) {
    newestSeen = date;
    AsyncStorage.setItem(NEWEST_KEY, date).catch(() => {});
  }
  if (seenSet.has(key)) return;
  seenSet.add(key);
  seenReels.push(key);
  if (seenReels.length > MAX_SEEN) {
    for (const k of seenReels.splice(0, seenReels.length - MAX_SEEN)) seenSet.delete(k);
  }
  if (seenTimer) clearTimeout(seenTimer);
  seenTimer = setTimeout(() => {
    AsyncStorage.setItem(SEEN_KEY, JSON.stringify(seenReels)).catch(() => {});
  }, 800);
}

export function clearSeenReels() {
  seenReels = [];
  seenSet = new Set();
  newestSeen = null;
  AsyncStorage.multiRemove([SEEN_KEY, NEWEST_KEY]).catch(() => {});
}

// --- Sonra oku ---

export type Later = { id: number; topic: string; page: number; at: number };
const LATER_KEY = 'read-later-v1';
let later: Later[] = [];
const laterReady = AsyncStorage.getItem(LATER_KEY)
  .then((raw) => {
    later = raw ? JSON.parse(raw) : [];
  })
  .catch(() => {});
const listeners = new Set<() => void>();
const changed = () => {
  AsyncStorage.setItem(LATER_KEY, JSON.stringify(later)).catch(() => {});
  listeners.forEach((l) => l());
};

export function toggleLater(item: Omit<Later, 'at'>) {
  const has = later.some((l) => l.id === item.id);
  later = has ? later.filter((l) => l.id !== item.id) : [{ ...item, at: Date.now() }, ...later];
  changed();
  return !has;
}

export function removeLater(id: number) {
  later = later.filter((l) => l.id !== id);
  changed();
}

/** Liste değişince yeniden çizilir. */
export function useLater() {
  const [list, setList] = useState<Later[]>(later);
  useEffect(() => {
    const update = () => setList([...later]);
    laterReady.then(update);
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, []);
  return list;
}
