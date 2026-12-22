import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { api, ApiError } from '../api';
import { memberIdOf } from '../people';
import { useTheme } from '../theme';
import { Avatar, Loader, Status, useLoad } from '../ui';

type Person = { name: string; sponsor: string | null; sponsored: string[] };

// --- Kefil bilgisi yalnızca üye sayfasında var; her üye bir kez istenir ve telefonda bir hafta saklanır. ---

const STORE_KEY = 'family-tree-v1';
const STORE_MS = 7 * 24 * 3600000;
const GAP_MS = 350;
/** Bir ağaç ekranında en fazla bu kadar üye sayfası istenir; kalanlar "devamı" olarak gösterilir. */
const MAX_FETCH = 700;

const saved = new Map<string, { at: number; p: Person }>();
const savedReady = AsyncStorage.getItem(STORE_KEY)
  .then((raw) => {
    const now = Date.now();
    for (const [k, v] of raw ? (JSON.parse(raw) as [string, { at: number; p: Person }][]) : [])
      if (now - v.at < STORE_MS) saved.set(k, v);
  })
  .catch(() => {});
let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    AsyncStorage.setItem(STORE_KEY, JSON.stringify([...saved].slice(-4000))).catch(() => {});
  }, 3000);
}

const cache = new Map<string, Promise<Person>>();
const keyOf = (name: string) => name.toLocaleLowerCase('tr-TR');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Telefonda kayıtlıysa istek atılmaz; fresh: siteden gelmesi gerekti mi. */
async function person(name: string): Promise<Person & { fresh: boolean }> {
  await savedReady;
  const key = keyOf(name);
  const hit = saved.get(key);
  if (hit) return { ...hit.p, fresh: false };
  let p = cache.get(key);
  if (!p) {
    p = api.memberPage(name).then((m) => {
      const sponsor = m.facts.find((f) => f.name === 'Kefili')?.value;
      const result = { name, sponsor: sponsor && sponsor !== 'Yok' ? sponsor : null, sponsored: m.sponsored };
      saved.set(key, { at: Date.now(), p: result });
      persist();
      return result;
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return { ...(await p), fresh: true };
}

/** Üyeden yukarı doğru kefiller; en eskisi başta. */
async function lineage(member: string) {
  const self = await person(member);
  const chain: string[] = [member];
  const known: Person[] = [self];
  let broken = false;
  let next: string | null = self.sponsor;
  while (next && !chain.some((n) => keyOf(n) === keyOf(next!))) {
    const name: string = next;
    try {
      const p = await person(name);
      if (p.fresh) await wait(GAP_MS); // Site art arda çok isteği keser.
      chain.unshift(name);
      known.push(p);
      next = p.sponsor;
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 404) throw e;
      // Kefilin sayfası açılmıyor (silinmiş olabilir); ağaç onun adıyla başlar.
      chain.unshift(name);
      broken = true;
      next = null;
    }
  }
  return { chain, known, broken };
}

// --- Ağacın yerleşimi: soldan sağa kuşaklar, alt alta kardeşler ---

type Node = {
  key: string;
  name: string;
  depth: number;
  /** Üye sayfası okundu mu; okunmadıysa altında kimler olduğu bilinmiyor. */
  loaded: boolean;
  failed: boolean;
  children: Node[];
  /** Bilinen torunlar dahil, kendisi hariç. */
  total: number;
  x: number;
  y: number;
};

const BASE = { w: 158, h: 46, gapX: 34, gapY: 10 };

function build(root: string, people: Map<string, Person | 'failed'>, chain: string[], order: 'site' | 'size') {
  const seen = new Set<string>();
  const make = (name: string, depth: number): Node => {
    const key = keyOf(name);
    seen.add(key);
    const p = people.get(key);
    const names = p && p !== 'failed' ? [...p.sponsored] : [];
    // Silinmiş kefilin sayfası yok; zincirdeki çocuğu yine de altına bağlanır.
    const below = chain[chain.findIndex((n) => keyOf(n) === key) + 1];
    if (below && chain.some((n) => keyOf(n) === key) && !names.some((n) => keyOf(n) === keyOf(below))) names.unshift(below);
    const children = names.filter((n) => !seen.has(keyOf(n))).map((n) => make(n, depth + 1));
    if (order === 'size') children.sort((a, b) => b.total - a.total);
    return {
      key,
      name,
      depth,
      loaded: !!p && p !== 'failed',
      failed: p === 'failed',
      children,
      total: children.reduce((s, ch) => s + 1 + ch.total, 0),
      x: 0,
      y: 0,
    };
  };
  return make(root, 0);
}

/** Yapraklar sırayla alt alta dizilir, her üye çocuklarının ortasında durur. */
function place(root: Node, s: typeof BASE) {
  let row = 0;
  const all: Node[] = [];
  const walk = (n: Node) => {
    all.push(n);
    n.x = n.depth * (s.w + s.gapX);
    if (!n.children.length) n.y = row++ * (s.h + s.gapY);
    else {
      n.children.forEach(walk);
      n.y = (n.children[0].y + n.children[n.children.length - 1].y) / 2;
    }
  };
  walk(root);
  const depth = Math.max(...all.map((n) => n.depth));
  return { all, width: (depth + 1) * (s.w + s.gapX), height: Math.max(row, 1) * (s.h + s.gapY) };
}

/** Kökten başlayıp her kuşakta en kalabalık dala giden yol. */
function crowdedPath(root: Node) {
  const path = [root];
  let n = root;
  while (n.children.length) {
    n = n.children.reduce((a, b) => (b.total > a.total ? b : a));
    path.push(n);
  }
  return path;
}

export function FamilyTreeScreen({ route, navigation }: any) {
  const { c } = useTheme();
  const { userName } = route.params as { userName: string };
  const { data, error, loading, reload } = useLoad(() => lineage(userName), [userName]);
  const [people, setPeople] = useState<Map<string, Person | 'failed'>>(new Map());
  const [fetching, setFetching] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [capped, setCapped] = useState(false);
  const [zoom, setZoom] = useState(1);
  const vertical = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const horizontal = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const centered = useRef(false);

  // Zincirdeki üyeler hazır; geri kalan herkes arka planda sırayla okunur.
  useEffect(() => {
    if (!data) return;
    let alive = true;
    const map = new Map<string, Person | 'failed'>();
    for (const p of data.known) map.set(keyOf(p.name), p);
    if (data.broken) map.set(keyOf(data.chain[0]), 'failed');
    setPeople(new Map(map));
    setDone(false);
    setCapped(false);
    centered.current = false;

    // Önce üyenin kendi altı, sonra kökten bütün soy.
    const nextName = () => {
      for (const start of [userName, data.chain[0]]) {
        const queue = [start];
        const seen = new Set<string>();
        while (queue.length) {
          const name = queue.shift()!;
          const key = keyOf(name);
          if (seen.has(key)) continue;
          seen.add(key);
          const p = map.get(key);
          if (!p) return name;
          if (p !== 'failed') queue.push(...p.sponsored);
          const below = data.chain[data.chain.findIndex((n) => keyOf(n) === key) + 1];
          if (below && data.chain.some((n) => keyOf(n) === key)) queue.push(below);
        }
      }
      return null;
    };

    (async () => {
      let fetched = 0;
      let flushAt = Date.now();
      while (alive) {
        const name = nextName();
        if (!name) break;
        if (fetched >= MAX_FETCH) {
          setCapped(true);
          break;
        }
        setFetching(name);
        try {
          const p = await person(name);
          map.set(keyOf(name), p);
          if (p.fresh) {
            fetched++;
            await wait(GAP_MS);
          }
        } catch (e) {
          if (e instanceof ApiError && e.status === 429) {
            await wait(30000);
            continue;
          }
          map.set(keyOf(name), 'failed');
        }
        // Telefondan gelenlerde her adımda çizmek yavaşlatır; arada bir çiz.
        if (alive && Date.now() - flushAt > 400) {
          flushAt = Date.now();
          setPeople(new Map(map));
        }
      }
      if (alive) {
        setPeople(new Map(map));
        setFetching(null);
        setDone(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [data, userName]);

  const s = useMemo(
    () => ({ w: BASE.w * zoom, h: BASE.h * zoom, gapX: BASE.gapX * zoom, gapY: BASE.gapY * zoom }),
    [zoom],
  );
  const tree = useMemo(() => {
    if (!data) return null;
    // Yüklenirken sıra oynamasın; bitince kalabalık dallar üste gelir.
    const root = build(data.chain[0], people, data.chain, done ? 'size' : 'site');
    const { all, width, height } = place(root, s);
    const path = crowdedPath(root);
    return { root, all, width, height, path, onPath: new Set(path.map((n) => n.key)) };
  }, [data, people, s, done]);

  // İlk çizimde üyenin kendisi ekranın ortasına gelsin.
  const selfKey = keyOf(userName);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!tree || centered.current || !box.h) return;
    const self = tree.all.find((n) => n.key === selfKey);
    if (!self) return;
    centered.current = true;
    const pad = 16;
    setTimeout(() => {
      vertical.current?.scrollTo({ y: Math.max(0, self.y + pad - box.h / 2 + s.h / 2), animated: false });
      horizontal.current?.scrollTo({ x: Math.max(0, self.x + pad - 12), animated: false });
    }, 50);
  }, [tree, box, selfKey, s]);

  // Ağaçta üye arama: eşleşenler sarı çerçeveyle işaretlenir, "sonraki" ile sırayla ortalanır.
  const [query, setQuery] = useState('');
  const [hit, setHit] = useState(0);
  const q = query.trim().toLocaleLowerCase('tr-TR');
  const matches = useMemo(
    () => (tree && q.length >= 2 ? tree.all.filter((n) => n.name.toLocaleLowerCase('tr-TR').includes(q)) : []),
    [tree, q],
  );
  const focus = (n: Node) => {
    vertical.current?.scrollTo({ y: Math.max(0, n.y + 16 - box.h / 2 + s.h / 2), animated: true });
    horizontal.current?.scrollTo({ x: Math.max(0, n.x + 16 - 12), animated: true });
  };
  useEffect(() => {
    setHit(0);
    if (matches[0]) focus(matches[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  // Haritanın ekranda görünen kısmı resim olarak paylaşılır; uzaklaştırınca daha çoğu sığar.
  const frame = useRef<React.ComponentRef<typeof View>>(null);
  const [sharing, setSharing] = useState(false);
  const shareImage = async () => {
    if (!frame.current || sharing) return;
    setSharing(true);
    try {
      const uri = await captureRef(frame as any, { format: 'png', result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `${userName} soy ağacı` });
    } catch {
      // Paylaşım penceresi kapatıldı ya da resim alınamadı.
    } finally {
      setSharing(false);
    }
  };

  if (!data || !tree) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Status loading={loading} error={error} onRetry={reload} />
      </View>
    );
  }

  const chainKeys = new Set(data.chain.map(keyOf));
  const matchKeys = new Set(matches.map((m) => m.key));
  const hot = '#E59A3A';
  const pad = 16;
  const lines: React.ReactNode[] = [];
  const line = (key: string, x: number, y: number, w: number, h: number, color: string, z = 0) =>
    lines.push(
      <View key={key} style={{ position: 'absolute', left: x + pad, top: y + pad, width: w, height: h, backgroundColor: color, zIndex: z }} />,
    );
  const t = Math.max(1.5, 2 * zoom);
  for (const n of tree.all) {
    if (!n.children.length) continue;
    const midX = n.x + s.w + s.gapX / 2;
    const cy = n.y + s.h / 2;
    const ys = [cy, ...n.children.map((k) => k.y + s.h / 2)];
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    line(`${n.key}-o`, n.x + s.w, cy - t / 2, s.gapX / 2, t, c.border);
    line(`${n.key}-v`, midX - t / 2, top, t, bottom - top + t / 2, c.border);
    for (const k of n.children) {
      const hotEdge = tree.onPath.has(n.key) && tree.onPath.has(k.key);
      line(`${k.key}-i`, midX, k.y + s.h / 2 - t / 2, s.gapX / 2, t, hotEdge ? hot : c.border, hotEdge ? 1 : 0);
      if (hotEdge) {
        // Kalabalık soyun dikey parçası diğer çizgilerin üstünde, turuncu.
        const ky = k.y + s.h / 2;
        line(`${n.key}-ho`, n.x + s.w, cy - t / 2, s.gapX / 2, t, hot, 1);
        line(`${n.key}-hv`, midX - t / 2, Math.min(cy, ky), t, Math.abs(ky - cy) + t / 2, hot, 1);
      }
    }
  }

  const total = tree.root.total + 1;
  const pathNames = tree.path.map((n) => n.name);
  const summary = (
    <View style={{ padding: 12, gap: 6, backgroundColor: c.card, borderBottomWidth: 1, borderBottomColor: c.border }}>
      <Text style={{ color: c.text, fontSize: 13, lineHeight: 19 }}>
        <Text style={{ fontWeight: '700' }}>{data.chain[0]}</Text> soyunda {total.toLocaleString('tr-TR')} üye
        {data.broken ? ' (soyun başının sayfası açılmıyor)' : ''}. {userName}, {data.chain.length}. kuşakta.
      </Text>
      {pathNames.length > 1 && (
        <Text style={{ color: c.muted, fontSize: 12, lineHeight: 17 }}>
          <Text style={{ color: hot, fontWeight: '700' }}>En kalabalık soy: </Text>
          {pathNames.join(' → ')}
        </Text>
      )}
      <Text style={{ color: c.muted, fontSize: 12 }}>
        Haritayı iki yöne kaydır. Üyeye dokununca profili, basılı tutunca kendi soy ağacı açılır.
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Ağaçta üye ara"
          placeholderTextColor={c.muted}
          accessibilityLabel="Ağaçta üye ara"
          style={{
            flex: 1,
            minHeight: 38,
            color: c.text,
            backgroundColor: c.raised,
            borderRadius: 8,
            paddingHorizontal: 10,
            fontSize: 14,
          }}
        />
        {q.length >= 2 && (
          <Text style={{ color: matches.length ? c.text : c.danger, fontSize: 12 }}>
            {matches.length ? `${hit + 1}/${matches.length}` : 'Yok'}
          </Text>
        )}
        {matches.length > 1 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sonraki eşleşme"
            hitSlop={8}
            onPress={() => {
              const next = (hit + 1) % matches.length;
              setHit(next);
              focus(matches[next]);
            }}
          >
            <Ionicons name="chevron-down-circle-outline" size={26} color={c.accent} />
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="Görünen kısmı resim olarak paylaş" hitSlop={8} onPress={shareImage}>
          {sharing ? <Loader size={24} /> : <Ionicons name="share-social-outline" size={24} color={c.accent} />}
        </Pressable>
      </View>
      {!done ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Loader size={18} />
          <Text style={{ color: c.muted, fontSize: 12, flex: 1 }} numberOfLines={1}>
            Soy okunuyor{fetching ? `: ${fetching}` : ''} · {people.size} üye
          </Text>
        </View>
      ) : capped ? (
        <Text style={{ color: c.muted, fontSize: 12 }}>Soy çok büyük; ilk {MAX_FETCH} üyenin altı okundu.</Text>
      ) : null}
    </View>
  );

  const zoomButton = (icon: 'add' | 'remove', label: string, next: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        centered.current = false;
        setZoom(Math.min(1.5, Math.max(0.5, Math.round(next * 10) / 10)));
      }}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.button,
        opacity: pressed ? 0.75 : 1,
        elevation: 4,
      })}
    >
      <Ionicons name={icon} size={24} color={c.onButton} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {summary}
      <View
        ref={frame}
        collapsable={false}
        style={{ flex: 1, backgroundColor: c.bg }}
        onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      >
        <ScrollView ref={vertical} style={{ flex: 1 }} contentContainerStyle={{ minHeight: '100%' }}>
          <ScrollView ref={horizontal} horizontal showsHorizontalScrollIndicator>
            <View style={{ width: tree.width + pad * 2, height: tree.height + pad * 2 }}>
              {lines}
              {tree.all.map((n) => {
                const self = n.key === selfKey;
                const onPath = tree.onPath.has(n.key);
                const ancestor = chainKeys.has(n.key) && !self;
                const found = matchKeys.has(n.key);
                const note = n.failed
                  ? 'Sayfası açılmıyor'
                  : !n.loaded
                    ? fetching && keyOf(fetching) === n.key
                      ? 'Okunuyor…'
                      : '…'
                    : n.children.length
                      ? `${n.children.length} kefil${n.total > n.children.length ? ` · ${n.total} soy` : ''}`
                      : 'Kefil olmamış';
                return (
                  <Pressable
                    key={n.key}
                    accessibilityRole="button"
                    accessibilityLabel={`${n.name} profili, ${note}`}
                    onPress={() => navigation.push('Member', { userName: n.name })}
                    onLongPress={() => !self && navigation.push('FamilyTree', { userName: n.name })}
                    style={({ pressed }) => ({
                      position: 'absolute',
                      zIndex: 2,
                      left: n.x + pad,
                      top: n.y + pad,
                      width: s.w,
                      height: s.h,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 7 * zoom,
                      paddingHorizontal: 7 * zoom,
                      borderRadius: 10 * zoom,
                      borderWidth: self || onPath || found ? 2 : 1,
                      borderColor: found ? '#F2D04B' : self ? c.accent : onPath ? hot : ancestor ? c.accent : c.border,
                      backgroundColor: self ? c.raised : c.card,
                      opacity: pressed ? 0.6 : 1,
                    })}
                  >
                    <Avatar id={memberIdOf(n.name)} name={n.name} size={Math.round(28 * zoom)} />
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={{ color: self ? c.accent : c.text, fontSize: 13 * zoom, fontWeight: '700' }}
                      >
                        {n.name}
                      </Text>
                      <Text numberOfLines={1} style={{ color: n.failed ? c.danger : c.muted, fontSize: 10.5 * zoom }}>
                        {note}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </ScrollView>
        <View style={{ position: 'absolute', right: 14, bottom: 14, gap: 10 }}>
          {zoomButton('add', 'Yakınlaştır', zoom + 0.1)}
          {zoomButton('remove', 'Uzaklaştır', zoom - 0.1)}
        </View>
      </View>
    </View>
  );
}
