import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { parseDocument } from 'htmlparser2';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, FlatList, Image, Pressable, RefreshControl, Share, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError, errorText, PAGE_SIZE, Post, SITE, timeAgo } from '../api';
import { toBlocks } from '../Html';
import { ImageViewer } from '../ImageViewer';
import { loadSeenReels, markReelSeen, newestSeenReel } from '../local';
import { learnMembers } from '../people';
import { ChainState, FeedTopic, Media, OlderPart, Reel, ReelChain } from '../reelFeed';
import { useSession } from '../session';
import { useTheme } from '../theme';
import { Button, Loader, Avatar, useTabRefresh } from '../ui';
import { Video, youtubeId } from '../Video';

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Forum isteklerini seyreltir: ilk istekler sık gider ki Reels çabuk açılsın, sonrakiler 350 ms arayla.
 * Kullanılmadıkça hak yeniden birikir.
 */
const BURST = 24;
let tokens = BURST;
let lastSlot = 0;
async function paced<T>(run: () => Promise<T>): Promise<T> {
  const now = Date.now();
  if (lastSlot - now > 10000) lastSlot = now; // Telefonun saati geri alınmış.
  if (now > lastSlot) tokens = Math.min(BURST, tokens + (now - lastSlot) / 350);
  lastSlot = Math.max(now, lastSlot + (tokens >= 1 ? 100 : 350));
  tokens = Math.max(0, tokens - 1);
  if (lastSlot > now) await wait(lastSlot - now);
  return run();
}

/** x.com / twitter.com gönderi adresinden gönderi numarası. */
function tweetId(url: string) {
  return url.match(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter|fxtwitter|vxtwitter|fixupx)\.com\/\w+\/status(?:es)?\/(\d+)/i)?.[1] ?? null;
}

/** x.com gönderisinin görselleri ve videoları; fxtwitter'ın açık API'sinden. Şu an ulaşılamıyorsa null. */
const tweetCache = new Map<string, Promise<Media[] | null>>();
function tweetMedia(id: string): Promise<Media[] | null> {
  let p = tweetCache.get(id);
  if (!p) {
    p = (async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        const res = await fetch(`https://api.fxtwitter.com/i/status/${id}`, { signal: ctrl.signal });
        if (res.status === 429 || res.status >= 500) throw new Error(String(res.status));
        if (!res.ok) return [];
        const m = (await res.json())?.tweet?.media?.all ?? [];
        return m.flatMap((x: any): Media[] =>
          x.type === 'photo' && x.url ? [{ kind: 'image', src: x.url }] : (x.type === 'video' || x.type === 'gif') && x.url ? [{ kind: 'video', src: x.url }] : [],
        );
      } catch {
        tweetCache.delete(id);
        return null;
      } finally {
        clearTimeout(timer);
      }
    })();
    tweetCache.set(id, p);
  }
  return p;
}

/** Mesajdaki x.com gönderilerini görsellerine ve videolarına açar; sonuç konu kaydına da yazılır. */
async function expandTweets(r: Reel): Promise<Media[]> {
  if (!r.media.some((m) => m.kind === 'tweet')) return r.media;
  const parts = await Promise.all(r.media.map((m) => (m.kind === 'tweet' ? tweetMedia(m.src) : [m])));
  const all = parts.flatMap((p) => p ?? []);
  const media = all.filter((m, i) => all.findIndex((x) => x.src === m.src) === i).slice(0, 10);
  if (parts.every((p) => p !== null)) {
    // Sonraki açılışta yeniden sorulmasın.
    r.media = media;
    saveCacheSoon();
  }
  return media;
}

/** Yalnızca başlıkları ister; dosyanın kendisi inmez. Yanıt gelmezse null. */
async function probe(url: string, method: 'HEAD' | 'GET' = 'HEAD') {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    return await fetch(url, { method, signal: ctrl.signal });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Medya gerçekten açılıyor mu? Silinmiş resim, resim diye eklenmiş sayfa bağlantısı ve oynatılamayan
 * (silinmiş, gizli, gömmeye kapalı) YouTube videosu Reels'te boş ekran olarak kalır.
 */
const aliveCache = new Map<string, Promise<boolean>>();
function isAlive(m: Media): Promise<boolean> {
  let p = aliveCache.get(m.src);
  if (!p) {
    p = (async () => {
      const yt = m.kind === 'video' && youtubeId(m.src);
      const res = yt
        ? await probe(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${yt}`)}`, 'GET')
        : await probe(m.src);
      if (!res) {
        // Siteye de ulaşılamıyorsa sorun bağlantıda: gönderi elenmez, sonra yeniden denetlenir.
        if (await probe(`${SITE}/favicon.ico`)) return false;
        aliveCache.delete(m.src);
        return true;
      }
      if (yt) return ![400, 401, 403, 404].includes(res.status);
      if (res.status === 404 || res.status === 410) return false;
      return !(m.kind === 'image' && res.ok && /^text\/html/i.test(res.headers.get('content-type') ?? ''));
    })();
    aliveCache.set(m.src, p);
  }
  return p;
}

/** Mesajdaki görseller, videolar ve metin. Alıntılanan eski mesajın görselleri tekrar gösterilmez. */
function readPost(post: Post) {
  const media: Media[] = [];
  const text: string[] = [];
  const walk = (blocks: ReturnType<typeof toBlocks>) => {
    for (const b of blocks) {
      if (b.kind === 'image') media.push({ kind: 'image', src: b.src });
      else if (b.kind === 'video') media.push({ kind: 'video', src: b.src });
      else if (b.kind === 'text') {
        text.push(b.spans.map((s) => s.text).join(''));
        for (const s of b.spans) {
          const id = s.href && youtubeId(s.href);
          if (id) media.push({ kind: 'video', src: `https://www.youtube.com/watch?v=${id}` });
          const tw = s.href && tweetId(s.href);
          if (tw) media.push({ kind: 'tweet', src: tw });
        }
      } else if (b.kind === 'table') b.rows.forEach((r) => r.forEach((cell) => walk(cell.blocks)));
    }
  };
  walk(toBlocks(parseDocument(post.html).children));
  const unique = media.filter((m, i) => media.findIndex((x) => x.src === m.src) === i);
  return { media: unique.slice(0, 10), text: text.join('\n').replace(/\n{3,}/g, '\n\n').trim() };
}

/** Konuların okunmuş Reels sonuçları; mesaj sayısı değişmediyse konu yeniden indirilmez. */
type Cached = { m: number; reels: Reel[]; lastDate: string | null; older: OlderPart | null; at: number };
// v4 / v3: konuların önceki parçaları da okunuyor; eski kayıtlarda yoklar.
const CACHE_KEY = 'reels-topics-v4';
const STATE_KEY = 'reels-state-v3';
const MAX_CACHE = 500;
/** Bu kadar süre geçince akış eskimiş sayılır: sekmeye ya da uygulamaya dönünce en yeniden başlar. */
const STALE_MS = 10 * 60 * 1000;
let topicCache: Record<string, Cached> = {};
for (const old of ['reels-topics-v2', 'reels-topics-v3', 'reels-state-v2']) AsyncStorage.removeItem(old).catch(() => {});
const cacheReady = AsyncStorage.getItem(CACHE_KEY)
  .then((raw) => {
    topicCache = raw ? JSON.parse(raw) : {};
  })
  .catch(() => {});
let cacheTimer: ReturnType<typeof setTimeout> | null = null;
function remember(key: string, value: Cached) {
  topicCache[key] = value;
  const keys = Object.keys(topicCache);
  if (keys.length > MAX_CACHE) {
    keys.sort((a, b) => topicCache[a].at - topicCache[b].at);
    for (const k of keys.slice(0, keys.length - MAX_CACHE)) delete topicCache[k];
  }
  saveCacheSoon();
}
function saveCacheSoon() {
  if (cacheTimer) clearTimeout(cacheTimer);
  cacheTimer = setTimeout(() => {
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(topicCache)).catch(() => {});
  }, 1500);
}

/** Sitenin konuları ve bölüm listeleri, Reels akışına kaynak olarak. */
const source = {
  recent: async (): Promise<FeedTopic[]> =>
    (await api.activeTopics(720)).map((t) => ({ id: t.id, topic: t.topic, messages: t.messages, isStatic: t.isStatic })),
  areas: async () =>
    (await api.forum()).flatMap((c) => c.areas).filter((a) => a.messageCount > 0).map((a) => a.id),
  areaPage: async (areaId: number, page: number) => {
    // Büyük sayfa: liste açılışa göre sıralı geldiği için sayfa içinde son yazılana göre yeniden sıralanır.
    const r = await api.topics(areaId, page, 100);
    return {
      pages: r.totalPages,
      topics: r.items.map((t) => ({
        id: t.id,
        topic: t.topic,
        messages: t.messageCount + 1,
        lastPostDate: t.lastPostDate ?? t.postDate,
        isStatic: t.staticPost,
      })),
    };
  },
  topicReels: async (t: FeedTopic, part?: number) => {
    await cacheReady;
    const cacheKey = part ? `${t.id}/${part}` : String(t.id);
    const hit = topicCache[cacheKey];
    // Son yazılan konularda görsel düzenlemeyle sonradan eklenebilir (mesaj sayısı değişmez): kayıt kısa süre geçerli.
    const usable = hit && hit.m === t.messages && (t.lastPostDate != null || Date.now() - hit.at < STALE_MS);
    // Medyası olmadığı anlaşılan x.com gönderileri kayıtta boş durur.
    if (usable) return { reels: hit.reels.filter((r) => r.media.length), lastDate: hit.lastDate, older: hit.older };
    // Parça verilmediyse son 100 mesaj okunur (site tek istekte 100 verir); son parça çok kısaysa bir önceki de eklenir.
    const CHUNK = 100;
    let chunk = part ?? Math.max(1, Math.ceil(t.messages / CHUNK));
    let detail = await paced(() => api.topicChunk(t.id, chunk));
    if (!part && !detail.posts.length && detail.totalPosts) {
      chunk = Math.max(1, Math.ceil(detail.totalPosts / CHUNK));
      detail = await paced(() => api.topicChunk(t.id, chunk));
    }
    let posts = detail.posts.map((p, i) => ({ p, index: (chunk - 1) * CHUNK + i }));
    let first = chunk;
    if (!part && posts.length < 40 && chunk > 1) {
      try {
        const prev = await paced(() => api.topicChunk(t.id, chunk - 1));
        posts = [...prev.posts.map((p, i) => ({ p, index: (chunk - 2) * CHUNK + i })), ...posts];
        first = chunk - 1;
      } catch {
        // Önceki parça açılamazsa sırası gelince yeniden denenir.
      }
    }
    learnMembers(posts.map((x) => x.p));
    const lastDate = posts.reduce<string | null>((m, { p }) => (!m || p.postDate > m ? p.postDate : m), null);
    const firstDate = posts.reduce<string | null>((m, { p }) => (!m || p.postDate < m ? p.postDate : m), null);
    const older = first > 1 && firstDate ? { chunk: first - 1, before: firstDate } : null;
    const found = posts.map(({ p, index }) => ({ p, index, ...readPost(p) }));
    const reels: Reel[] = [];
    for (const { p, index, media, text } of found) {
      if (!media.length) continue;
      reels.push({
        key: `${t.id}-${p.messageId ?? 'ilk'}`,
        topicId: t.id,
        topic: detail.topic || t.topic,
        // Konuya dokununca mesajın bulunduğu 20'lik sayfa açılır.
        page: Math.floor(index / PAGE_SIZE) + 1,
        memberId: p.memberId,
        userName: p.userName,
        date: p.postDate,
        text,
        media,
      });
    }
    // x.com yanıtı yavaş: en yeni gönderininki beklenmeden istenir, sırası gelince hazır olur.
    const newest = reels.reduce<Reel | null>((m, r) => (!m || r.date > m.date ? r : m), null);
    for (const m of newest?.media ?? []) if (m.kind === 'tweet') tweetMedia(m.src);
    remember(cacheKey, { m: t.messages, reels, lastDate, older, at: Date.now() });
    return { reels, lastDate, older };
  },
  usable: async (r: Reel): Promise<Reel | null> => {
    const all = await expandTweets(r);
    const alive = await Promise.all(all.map(isAlive));
    const media = all.filter((_, i) => alive[i]);
    return media.length ? { ...r, media } : null;
  },
  wait,
  isRateLimit: (e: unknown) => e instanceof ApiError && e.status === 429,
};

/** İzlenenleri, kalınan yeri okuyup akış zincirini kurar. live: aynı oturumdaki akışın durumu. */
async function buildChain(live: ChainState | null) {
  const seen = await loadSeenReels();
  const newest = await newestSeenReel();
  let saved: ChainState | null = live;
  if (!saved) {
    try {
      const raw = await AsyncStorage.getItem(STATE_KEY);
      saved = raw ? JSON.parse(raw) : null;
    } catch {
      saved = null;
    }
  }
  // İzlenenler yeni gönderilerin arasına girmez; yeni kalmayınca sonda tekrar gelir.
  let chain: ReelChain;
  try {
    chain = new ReelChain(source, (key) => seen.has(key), saved, newest);
  } catch {
    // Kayıt okunamadıysa kayıtsız başla.
    chain = new ReelChain(source, (key) => seen.has(key), null, newest);
  }
  return { chain, seen };
}

/** Uygulama açılınca arka planda hazırlanan ilk Reels gönderileri. */
type Warm = { taken: boolean; at: number; chain: ReelChain | null; seen: Set<string>; reels: Reel[]; done: Promise<void> };
let warm: Warm | null = null;
/** Reels ekranı açıldı; arka planda ayrıca hazırlamak aynı konuları iki kez okutur. */
let opened = false;

/** Reels sekmesine geçmeden ilk birkaç gönderiyi ve resimlerini hazırlar; sekme açılınca beklemeden gösterilir. */
export function warmReels() {
  if (warm || opened) return;
  const w: Warm = { taken: false, at: Date.now(), chain: null, seen: new Set(), reels: [], done: Promise.resolve() };
  warm = w;
  w.done = (async () => {
    const { chain, seen } = await buildChain(null);
    w.chain = chain;
    w.seen = seen;
    while (!w.taken && w.reels.length < 3 && !chain.finished) {
      // Birer birer: sekme bu sırada açılırsa üçünün birden bitmesi beklenmez.
      w.reels.push(...(await chain.more(1)));
    }
    for (const r of w.reels.slice(0, 2))
      for (const m of r.media) if (m.kind === 'image') Image.prefetch(m.src).catch(() => {});
  })().catch(() => {});
}

/** Bir gönderinin görselleri yana kaydırılır; görünen video kendiliğinden başlar. */
function Carousel({
  media,
  width,
  height,
  active,
  muted,
}: {
  media: Media[];
  width: number;
  height: number;
  active: boolean;
  muted: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [viewing, setViewing] = useState<string | null>(null);
  return (
    <View style={{ width, height }}>
      {viewing && <ImageViewer src={viewing} onClose={() => setViewing(null)} />}
      <FlatList
        horizontal
        pagingEnabled
        data={media}
        extraData={[active, muted, index]}
        keyExtractor={(m, i) => `${i}-${m.src}`}
        showsHorizontalScrollIndicator={false}
        nestedScrollEnabled
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item, index: i }) =>
          item.kind === 'video' ? (
            <View style={{ width, height, justifyContent: 'center', paddingHorizontal: 8 }}>
              <Video src={item.src} active={active && i === index} muted={muted} />
            </View>
          ) : (
            <Pressable
              accessibilityRole="imagebutton"
              accessibilityLabel="Resmi büyüt"
              onPress={() => setViewing(item.src)}
              style={{ width, height }}
            >
              <Image source={{ uri: item.src }} resizeMode="contain" style={{ width, height }} />
            </Pressable>
          )
        }
      />
      {media.length > 1 && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 12, alignSelf: 'center', flexDirection: 'row', gap: 5 }}>
          {media.map((_, i) => (
            <View
              key={i}
              style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: i === index ? '#FFFFFF' : 'rgba(255,255,255,0.4)' }}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function ReelCard({
  reel,
  width,
  height,
  active,
  muted,
  onMute,
  navigation,
}: {
  reel: Reel;
  width: number;
  height: number;
  active: boolean;
  muted: boolean;
  onMute: () => void;
  navigation: any;
}) {
  const { onlineIds } = useSession();
  const [open, setOpen] = useState(false);
  const hasVideo = reel.media.some((m) => m.kind === 'video');
  const share = () => {
    Share.share({ message: `${reel.topic}\n${SITE}/forum/konu-${reel.topicId}/${reel.page}` }).catch(() => {});
  };
  const action = (icon: keyof typeof Ionicons.glyphMap, label: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({ alignItems: 'center', gap: 3, opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name={icon} size={30} color="#FFFFFF" />
      <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ width, height, backgroundColor: '#000000' }}>
      <Carousel media={reel.media} width={width} height={height} active={active} muted={muted} />
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          paddingLeft: 14,
          paddingRight: 70,
          paddingTop: 14,
          paddingBottom: 16,
          gap: 7,
          backgroundColor: 'rgba(0,0,0,0.55)',
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${reel.userName} profili`}
          onPress={() => navigation.push('Member', { id: reel.memberId })}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}
        >
          <Avatar id={reel.memberId} name={reel.userName} size={34} online={onlineIds.has(reel.memberId)} />
          <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>{reel.userName}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12 }}>{timeAgo(reel.date)}</Text>
          {reel.again && (
            <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 11, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', borderRadius: 8, paddingHorizontal: 6 }}>
              İzlendi
            </Text>
          )}
        </Pressable>
        {/* Başlık ve metin dokunmayı yakalamaz: buradan başlayan kaydırma da bir sonraki gönderiye geçer. */}
        <Text numberOfLines={2} style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: '800' }}>
          {reel.topic}
        </Text>
        {!!reel.text && (
          <Text numberOfLines={open ? 14 : 3} style={{ color: 'rgba(255,255,255,0.92)', fontSize: 14, lineHeight: 20 }}>
            {reel.text}
          </Text>
        )}
        {(reel.text.length > 120 || reel.text.split('\n').length > 3) && (
          <Pressable
            accessibilityRole="button"
            onPress={() => setOpen((o) => !o)}
            hitSlop={8}
            style={{ alignSelf: 'flex-start' }}
          >
            <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '700' }}>
              {open ? 'Daha az' : 'Devamını gör'}
            </Text>
          </Pressable>
        )}
      </View>
      <View style={{ position: 'absolute', right: 10, bottom: 28, gap: 22, alignItems: 'center' }}>
        {hasVideo && action(muted ? 'volume-mute' : 'volume-high', muted ? 'Ses aç' : 'Sessiz', onMute)}
        {action('chatbubble-ellipses-outline', 'Konu', () => navigation.push('Topic', { id: reel.topicId, page: reel.page }))}
        {action('share-social-outline', 'Paylaş', share)}
      </View>
    </View>
  );
}

export function ReelsScreen({ navigation }: any) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [height, setHeight] = useState(0);
  const [reels, setReels] = useState<Reel[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [muted, setMuted] = useState(false); // ses varsayılan açık
  const feed = useRef<ReelChain | null>(null);
  const seenRef = useRef<Set<string>>(new Set());
  const busyRef = useRef(false);
  const runs = useRef(0);
  const startedAt = useRef(0);
  const list = useRef<FlatList<Reel>>(null);

  /** first: ekran boş; ilk gönderi bulunur bulunmaz gösterilir, devamı arkadan gelir. */
  const loadMore = useCallback(async (first = false) => {
    const f = feed.current;
    if (!f || busyRef.current || f.finished) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      for (const min of first ? [1, 3] : [3]) {
        const next = await f.more(min);
        if (feed.current !== f) return;
        if (next.length) setReels((r) => [...r, ...next]);
      }
      setFinished(f.finished);
    } catch (e) {
      if (feed.current === f) setError(errorText(e));
    } finally {
      if (feed.current === f) {
        busyRef.current = false;
        setBusy(false);
      }
    }
  }, []);

  /** Akışın durumu telefona yazılır; sonraki açılışta izlenen aralık atlanır. */
  const saveState = useCallback(() => {
    const f = feed.current;
    if (!f) return null;
    const state = f.save((k) => seenRef.current.has(k));
    // Telefon büyük kaydı okuyamayabilir: sınırı aşarsa aradaki eski halkalar atılır.
    let json = JSON.stringify(state);
    while (json.length > 1_200_000 && state.segments.length > 1) {
      state.segments.splice(state.segments.length > 2 ? 1 : 0, 1);
      json = JSON.stringify(state);
    }
    if (json.length > 1_200_000) state.segments = [];
    AsyncStorage.setItem(STATE_KEY, JSON.stringify(state)).catch(() => {});
    return state;
  }, []);

  /** Her açılışta ve sekmeye dokununca en yeniden başlar; izlenen aralığa gelince önceki oturumun kaldığı yerden sürer. */
  const restart = useCallback(async () => {
    const live = saveState();
    feed.current?.stop();
    feed.current = null;
    const run = ++runs.current;
    startedAt.current = Date.now();
    opened = true;
    // Uygulama açılırken arka planda hazırlanan akış varsa onu kullan; çok bekletilmişse eskimiştir, atılır.
    const w = warm;
    if (w && !w.taken && Date.now() - w.at > STALE_MS) {
      w.taken = true;
      warm = null;
      w.done.then(() => w.chain?.stop());
    }
    if (w && !w.taken && !live) {
      w.taken = true;
      warm = null;
      busyRef.current = true;
      setBusy(true);
      setReels(w.reels.slice());
      await w.done;
      if (run !== runs.current) return;
      if (w.chain) {
        feed.current = w.chain;
        seenRef.current = w.seen;
        setReels(w.reels.slice());
        setActiveKey(null);
        setFinished(w.chain.finished);
        busyRef.current = false;
        setBusy(false);
        if (w.reels.length < 3) loadMore(!w.reels.length);
        return;
      }
      busyRef.current = false;
    }
    const built = await buildChain(live);
    if (run !== runs.current) return;
    seenRef.current = built.seen;
    feed.current = built.chain;
    busyRef.current = false;
    setReels([]);
    setActiveKey(null);
    setFinished(false);
    list.current?.scrollToOffset({ offset: 0, animated: false });
    loadMore(true);
  }, [loadMore]);

  useEffect(() => {
    restart();
    return () => {
      saveState();
      feed.current?.stop();
    };
  }, [restart, saveState]);
  useTabRefresh(restart);

  // Uygulama arka planda kalıp dönünce ya da sekmeye başka yoldan gelinince akış eskiyse en yeniden başlar.
  useEffect(() => {
    const stale = () => Date.now() - startedAt.current > STALE_MS;
    const offFocus = navigation.addListener('focus', () => {
      if (stale()) restart();
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && navigation.isFocused() && stale()) restart();
    });
    return () => {
      offFocus();
      sub.remove();
    };
  }, [navigation, restart]);

  // Ekranda en çok görünen gönderi etkin sayılır; videosu yalnızca o oynar.
  const onViewable = useRef(({ viewableItems }: { viewableItems: { item?: Reel | null }[] }) => {
    setActiveKey(viewableItems[0]?.item?.key ?? null);
  }).current;
  const firstKey = reels[0]?.key ?? null;
  const current = activeKey ?? firstKey;

  // Yalnızca ekranda bir süre kalan gönderi izlenmiş sayılır; hızla geçilenler sonra yine gelir.
  useEffect(() => {
    const r = reels.find((x) => x.key === current);
    if (!r) return;
    const timer = setTimeout(() => {
      markReelSeen(r.key, r.again ? undefined : r.date);
      feed.current?.viewed(r.key);
      saveSoon();
    }, 900);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, reels]);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveSoon = () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(saveState, 3000);
  };

  // Sıradaki iki gönderinin resimleri önceden indirilir; kaydırınca bekleme olmaz.
  const prefetched = useRef(new Set<string>());
  useEffect(() => {
    if (!current) return;
    const i = reels.findIndex((r) => r.key === current);
    if (i < 0) return;
    for (const r of reels.slice(i, i + 3)) {
      for (const m of r.media) {
        // Videolarda YouTube kapak resmi önceden iner.
        const yt = m.kind === 'video' ? youtubeId(m.src) : null;
        const src = m.kind === 'image' ? m.src : yt ? `https://img.youtube.com/vi/${yt}/hqdefault.jpg` : null;
        if (!src || prefetched.current.has(src)) continue;
        prefetched.current.add(src);
        Image.prefetch(src).catch(() => prefetched.current.delete(src));
      }
    }
  }, [current, reels]);

  // Uzun süren ilk yüklemede ne yapıldığı yazılır.
  const [slow, setSlow] = useState(false);
  const waiting = busy && !reels.length;
  useEffect(() => {
    setSlow(false);
    if (!waiting) return;
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [waiting]);

  const width = window.width;
  return (
    <View style={{ flex: 1, backgroundColor: '#000000' }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {height > 0 && reels.length > 0 && (
        <FlatList
          ref={list}
          data={reels}
          extraData={[current, muted]}
          keyExtractor={(r) => r.key}
          showsVerticalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={height}
          snapToAlignment="start"
          disableIntervalMomentum
          getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          onViewableItemsChanged={onViewable}
          onEndReachedThreshold={3}
          onEndReached={() => !finished && loadMore()}
          refreshControl={<RefreshControl refreshing={false} onRefresh={restart} tintColor="#FFFFFF" />}
          renderItem={({ item }) => (
            <ReelCard
              reel={item}
              width={width}
              height={height}
              active={item.key === current}
              muted={muted}
              onMute={() => setMuted((m) => !m)}
              navigation={navigation}
            />
          )}
          ListFooterComponent={
            busy || error ? (
              <View style={{ width, height: 90, alignItems: 'center', justifyContent: 'center' }}>
                {busy ? <Loader size={36} /> : <Button quiet title="Tekrar dene" onPress={() => loadMore()} />}
              </View>
            ) : finished ? (
              <Text style={{ color: 'rgba(255,255,255,0.6)', textAlign: 'center', padding: 24 }}>Hepsi bu kadar.</Text>
            ) : undefined
          }
        />
      )}
      {!reels.length && (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
          {busy ? (
            <>
              <Loader />
              <Text style={{ color: 'rgba(255,255,255,0.75)', textAlign: 'center', lineHeight: 22 }}>
                {slow ? 'Daha önce izlediklerin atlanıyor, yeni görseller aranıyor…' : 'En yeni görseller toplanıyor…'}
              </Text>
            </>
          ) : (
            <>
              <Text style={{ color: error ? c.danger : 'rgba(255,255,255,0.75)', textAlign: 'center', lineHeight: 22 }}>
                {error ?? 'Görsel bulunamadı.'}
              </Text>
              <Button title="Tekrar dene" onPress={restart} />
            </>
          )}
        </View>
      )}
      <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 8, left: 16 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800', textShadowColor: '#000', textShadowRadius: 6 }}>
          Reels
        </Text>
      </View>
    </View>
  );
}
