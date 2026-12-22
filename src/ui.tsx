import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Animated,
  Easing,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { avatarUrl, errorText } from './api';
import { useTheme } from './theme';

/** Yükleme göstergesi: yavaşça büyüyüp küçülen TBT amblemi. */
export function Loader({ size = 64 }: { size?: number }) {
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const half = (toValue: number) =>
      Animated.timing(pulse, {
        toValue,
        duration: 650,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: Platform.OS !== 'web',
      });
    const loop = Animated.loop(Animated.sequence([half(1), half(0)]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.Image
      source={require('../assets/emblem.png')}
      accessibilityLabel="Yükleniyor"
      style={{
        width: size,
        height: size,
        opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
        transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.06] }) }],
      }}
    />
  );
}

/** Site sayfası açılırken WebView'in üstünü kaplar. */
export function LoaderCover() {
  const { c } = useTheme();
  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.bg,
      }}
    >
      <Loader />
    </View>
  );
}

// --- Son görülen listeler: açılışta beklemeden gösterilir, arkada yenilenir ---

const CACHE = 'list-cache:';
async function readCache<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function writeCache(key: string, value: unknown) {
  try {
    AsyncStorage.setItem(CACHE + key, JSON.stringify(value)).catch(() => {});
  } catch {
    // Kaydedilemeyen liste önemli değil.
  }
}

/** Veriyi yükler; deps değişince yeniden yükler, geç gelen eski yanıtı yok sayar. */export function useLoad<T>(load: () => Promise<T>, deps: unknown[], cacheKey?: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const run = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(async () => {
    const id = ++run.current;
    setLoading(true);
    setError(null);
    try {
      const result = await load();
      if (id === run.current) {
        setData(result);
        if (cacheKey) writeCache(cacheKey, result);
      }
    } catch (e) {
      if (id === run.current) setError(errorText(e));
    } finally {
      if (id === run.current) setLoading(false);
    }
  }, deps);

  useEffect(() => {
    setData(null);
    const id = run.current + 1;
    reload();
    // Önceki açılıştan kalan veri, yenisi gelene kadar gösterilir.
    if (cacheKey)
      readCache<T>(cacheKey).then((cached) => {
        if (cached != null) setData((d) => (d === null && run.current === id ? cached : d));
      });
    return () => {
      run.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload]);

  return { data, error, loading, reload };
}

/**
 * Kaydırdıkça yüklenen liste: ilk sayfa gelir, liste sonuna yaklaşınca loadMore sıradakini ekler.
 * Sayfalar arasında aynı kayıt iki kez görünmez.
 */
export function usePaged<T>(
  load: (page: number) => Promise<{ items: T[]; pages: number }>,
  keyOf: (item: T) => string | number,
  deps: unknown[],
  /** Verilirse ilk sayfa telefonda saklanır; sonraki açılışta beklemeden gösterilir. */
  cacheKey?: string,
) {
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const state = useRef({ run: 0, page: 0, pages: 1, busy: false, failed: false, items: [] as T[] });
  const [more, setMore] = useState(false);

  const fetchPage = async (page: number, reset: boolean) => {
    const s = state.current;
    const id = reset ? ++s.run : s.run;
    s.busy = true;
    s.failed = false;
    if (reset) setLoading(true);
    else setLoadingMore(true);
    setError(null);
    try {
      const r = await load(page);
      if (id !== s.run) return;
      const base = reset ? [] : s.items;
      const seen = new Set(base.map(keyOf));
      const fresh = r.items.filter((x) => !seen.has(keyOf(x)));
      s.items = [...base, ...fresh];
      s.page = page;
      s.pages = r.pages;
      setItems(s.items);
      setMore(page < r.pages);
      if (cacheKey && page === 1) writeCache(cacheKey, { items: r.items.slice(0, 80), pages: r.pages });
    } catch (e) {
      if (id === s.run) {
        s.failed = true;
        setError(errorText(e));
      }
    } finally {
      if (id === s.run) {
        s.busy = false;
        setLoading(false);
        setLoadingMore(false);
      }
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(() => fetchPage(1, true), deps);
  useEffect(() => {
    setItems(null);
    state.current.items = [];
    const id = state.current.run + 1;
    reload();
    if (cacheKey)
      readCache<{ items: T[]; pages: number }>(cacheKey).then((cached) => {
        const s = state.current;
        // Gerçek veri gelmediyse önceki açılıştakini göster; yenisi gelince yerini alır.
        if (!cached || s.run !== id || s.items.length) return;
        setItems(cached.items);
      });
    return () => {
      state.current.run++;
    };
  }, [reload]);

  /** retry: hata sonrası kullanıcı istedi; kendiliğinden tekrar denenmez. */
  const loadMore = (retry = false) => {
    const s = state.current;
    if (s.busy || s.page >= s.pages || (s.failed && !retry)) return;
    fetchPage(s.page + 1, false);
  };

  return { items, error, loading, loadingMore, more, loadMore, reload };
}

/** Kaydırmalı listenin sonu: yükleniyorsa amblem, hata varsa tekrar dene. */
export function MoreFooter({
  loading,
  more,
  error,
  onRetry,
  end,
}: {
  loading: boolean;
  more: boolean;
  error?: string | null;
  onRetry: () => void;
  end?: string;
}) {
  const { c } = useTheme();
  if (loading) return <View style={{ padding: 18, alignItems: 'center' }}><Loader size={36} /></View>;
  if (error)
    return (
      <View style={{ padding: 16, gap: 10, alignItems: 'center' }}>
        <Text style={{ color: c.danger, textAlign: 'center' }}>{error}</Text>
        <Button quiet title="Tekrar dene" onPress={onRetry} />
      </View>
    );
  if (!more && end) return <Text style={{ color: c.muted, textAlign: 'center', padding: 18, fontSize: 13 }}>{end}</Text>;
  return <View style={{ height: 18 }} />;
}

/**
 * Alt menüdeki sekmeye dokununca sayfa yenilenir; sekme zaten açıksa önce en üste kayar (Instagram'daki gibi).
 * scrollRef verilmezse yalnızca yeniler.
 */
export function useTabRefresh(refresh: () => void, scrollRef?: { current: any }) {
  const navigation = useNavigation<any>();
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    const tabs = navigation.getState?.()?.type === 'tab' ? navigation : null;
    if (!tabs) return;
    return tabs.addListener('tabPress', () => {
      if (navigation.isFocused()) {
        const list = scrollRef?.current;
        if (list?.scrollToOffset) list.scrollToOffset({ offset: 0, animated: true });
        else if (list?.scrollTo) list.scrollTo({ y: 0, animated: true });
        else list?.scrollToLocation?.({ sectionIndex: 0, itemIndex: 0, viewOffset: 100, animated: true });
      }
      latest.current();
    });
  }, [navigation, scrollRef]);
}

export function Avatar({ id, name, size = 44, online }: { id: number; name: string; size?: number; online?: boolean }) {
  const { c } = useTheme();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [id]);
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          overflow: 'hidden',
          backgroundColor: c.raised,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Baş harf altta durur; resim yüklenince üstünü kaplar. */}
        <Text style={{ color: c.accent, fontWeight: '700', fontSize: size * 0.42 }}>{name.charAt(0).toUpperCase()}</Text>
        {id > 0 && !failed && (
          <Image
            source={{ uri: avatarUrl(id) }}
            onError={() => setFailed(true)}
            style={{ position: 'absolute', top: 0, left: 0, width: size, height: size }}
          />
        )}
      </View>
      {online && (
        <View
          accessibilityLabel="Online"
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: 13,
            height: 13,
            borderRadius: 7,
            backgroundColor: c.online,
            borderWidth: 2,
            borderColor: c.card,
          }}
        />
      )}
    </View>
  );
}

/** Üst çubukta iki satır: neredeyim (küçük) ve adı (büyük). */
export function HeaderTitle({
  kind,
  title,
  avatar,
  onPress,
}: {
  kind: string;
  title: string;
  avatar?: ReactNode;
  onPress?: () => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? `${title} profilini aç` : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 270 }}
    >
      {avatar}
      <View style={{ flexShrink: 1 }}>
        <Text numberOfLines={1} style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>
          {title}
        </Text>
        <Text numberOfLines={1} style={{ color: c.muted, fontSize: 12 }}>
          {kind}
        </Text>
      </View>
    </Pressable>
  );
}

/** Dokununca üyenin profilini açan avatar. */
export function AvatarLink(props: { id: number; name: string; size?: number; online?: boolean }) {
  const navigation = useNavigation<any>();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${props.name} profilini aç`}
      hitSlop={4}
      onPress={() => navigation.push('Member', props.id ? { id: props.id } : { userName: props.name })}
    >
      <Avatar {...props} />
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  disabled,
  quiet,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  quiet?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingHorizontal: 18,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: quiet ? c.raised : c.button,
        opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
      })}
    >
      <Text style={{ color: quiet ? c.text : c.onButton, fontWeight: '600', fontSize: 15 }}>{title}</Text>
    </Pressable>
  );
}

/** Başlıklı yazı kutusu. */
export function Field({ label, style, ...props }: TextInputProps & { label?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label && <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>{label}</Text>}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        {...props}
        style={[
          {
            minHeight: 46,
            color: c.text,
            backgroundColor: c.raised,
            borderWidth: 1,
            borderColor: c.border,
            borderRadius: 10,
            paddingHorizontal: 14,
            paddingVertical: 10,
            fontSize: 15,
            textAlignVertical: props.multiline ? 'top' : 'center',
          },
          style,
        ]}
      />
    </View>
  );
}

/** Onay kutusu. reason verilirse gerekçe yazılmadan onaylanamaz. */
export function ConfirmBox({
  question,
  action,
  reason: placeholder,
  onConfirm,
  onClose,
}: {
  question: string;
  action: string;
  reason?: string;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 10, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: c.danger, backgroundColor: c.card }}>
      <Text style={{ color: c.text, fontWeight: '700', lineHeight: 20 }}>{question}</Text>
      {placeholder && <Field value={reason} onChangeText={setReason} placeholder={placeholder} multiline />}
      {error && <Text style={{ color: c.danger }}>{error}</Text>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button quiet title="Vazgeç" disabled={busy} onPress={onClose} />
        <Button title={busy ? 'Bekle…' : action} disabled={busy || (!!placeholder && !reason.trim())} onPress={run} />
      </View>
    </View>
  );
}

/** Uzun listelerde sağ altta duran "üste git" düğmesi. list listeye yayılır, button listenin yanına konur. */
export function useToTop() {
  const { c } = useTheme();
  const ref = useRef<any>(null);
  const [shown, setShown] = useState(false);
  const top = () => {
    const list = ref.current;
    if (list?.scrollToOffset) list.scrollToOffset({ offset: 0, animated: true });
    else (list?.scrollTo ? list : list?.getScrollResponder?.())?.scrollTo({ y: 0, animated: true });
  };
  return {
    list: {
      ref,
      scrollEventThrottle: 100,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => setShown(e.nativeEvent.contentOffset.y > 300),
    },
    button: shown && (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Üste git"
        onPress={top}
        style={({ pressed }) => ({
          position: 'absolute',
          right: 14,
          bottom: 14,
          width: 46,
          height: 46,
          borderRadius: 23,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.button,
          borderWidth: 1,
          borderColor: c.border,
          elevation: 4,
          opacity: pressed ? 0.75 : 1,
        })}
      >
        <Ionicons name="arrow-up" size={24} color={c.onButton} />
      </Pressable>
    ),
  };
}

/**
 * Uzun sayfalarda sağ altta duran gezinme düğmeleri: en üstteyken "aşağı in", ortadayken ikisi,
 * en alttayken "yukarı çık". list listeye yayılır, buttons listenin yanına konur.
 */
export function useScrollJump() {
  const { c } = useTheme();
  const ref = useRef<any>(null);
  const [state, setState] = useState({ up: false, down: false });
  const metrics = useRef({ y: 0, content: 0, frame: 0 });
  const update = () => {
    const { y, content, frame } = metrics.current;
    const next = { up: y > 200, down: content - frame - y > 200 };
    setState((s) => (s.up === next.up && s.down === next.down ? s : next));
  };
  const top = () => {
    const list = ref.current;
    if (list?.scrollToOffset) list.scrollToOffset({ offset: 0, animated: true });
    else list?.scrollTo?.({ y: 0, animated: true });
  };
  const bottom = () => ref.current?.scrollToEnd?.({ animated: true });
  const button = (icon: 'arrow-up' | 'arrow-down', label: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.button,
        borderWidth: 1,
        borderColor: c.border,
        elevation: 4,
        opacity: pressed ? 0.75 : 0.92,
      })}
    >
      <Ionicons name={icon} size={22} color={c.onButton} />
    </Pressable>
  );
  return {
    list: {
      ref,
      scrollEventThrottle: 100,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const n = e.nativeEvent;
        metrics.current = { y: n.contentOffset.y, content: n.contentSize.height, frame: n.layoutMeasurement.height };
        update();
      },
      onContentSizeChange: (_w: number, h: number) => {
        metrics.current.content = h;
        update();
      },
      onLayout: (e: { nativeEvent: { layout: { height: number } } }) => {
        metrics.current.frame = e.nativeEvent.layout.height;
        update();
      },
    },
    buttons: (state.up || state.down) && (
      <View style={{ position: 'absolute', right: 14, bottom: 14, gap: 10 }}>
        {state.up && button('arrow-up', 'Yukarı çık', top)}
        {state.down && button('arrow-down', 'Aşağı in', bottom)}
      </View>
    ),
  };
}

export function Row({ onPress, children }: { onPress?: () => void; children: ReactNode }) {
  const { c } = useTheme();
  const style = (pressed: boolean) => ({
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 11,
    backgroundColor: pressed ? c.raised : c.card,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  });
  // Basılamayan satır düz View olmalı; devre dışı Pressable içindeki düğmeleri de kapatır.
  if (!onPress) return <View style={style(false)}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => style(pressed)}>
      {children}
    </Pressable>
  );
}

/** Liste boşken yükleniyor / hata / boş durumunu gösterir. */
export function Status({
  loading,
  error,
  empty,
  onRetry,
}: {
  loading?: boolean;
  error?: string | null;
  empty?: string;
  onRetry?: () => void;
}) {
  const { c } = useTheme();
  return (
    <View style={{ padding: 32, alignItems: 'center', gap: 16 }}>
      {loading ? (
        <Loader />
      ) : (
        <Text style={{ color: error ? c.danger : c.muted, fontSize: 15, textAlign: 'center', lineHeight: 22 }}>
          {error ?? empty}
        </Text>
      )}
      {!loading && error && onRetry && <Button title="Tekrar dene" onPress={onRetry} />}
    </View>
  );
}

export function Segments<T extends string | number>({
  options,
  value,
  onChange,
  scroll,
}: {
  options: { value: T; label: string }[];
  /** Sığmayan sekmeler için yana kaydırma. */
  scroll?: boolean;
  value: T;
  onChange: (v: T) => void;
}) {
  const { c } = useTheme();
  const buttons = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable
        key={o.value}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        onPress={() => onChange(o.value)}
        style={{
          flex: scroll ? undefined : 1,
          paddingHorizontal: scroll ? 16 : 4,
          minHeight: 40,
          borderRadius: 8,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: on ? c.button : c.card,
          borderWidth: 1,
          borderColor: on ? c.button : c.border,
        }}
      >
        <Text numberOfLines={1} style={{ color: on ? c.onButton : c.text, fontWeight: '600', fontSize: 13 }}>
          {o.label}
        </Text>
      </Pressable>
    );
  });
  const row = { flexDirection: 'row' as const, gap: 6, padding: 10 };
  if (!scroll) return <View style={{ ...row, backgroundColor: c.bg }}>{buttons}</View>;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, flexShrink: 0, backgroundColor: c.bg }}
      contentContainerStyle={row}
    >
      {buttons}
    </ScrollView>
  );
}

/** İlk, önceki, sonraki, son sayfa. Listelerin hem başında hem sonunda durur. */
export function Pager({ page, total, onChange }: { page: number; total: number; onChange: (p: number) => void }) {
  const { c } = useTheme();
  if (total <= 1) return null;
  const go = (icon: keyof typeof Ionicons.glyphMap, label: string, to: number, off: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={() => onChange(to)}
      style={({ pressed }) => ({
        width: 52,
        height: 40,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.raised,
        opacity: off ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name={icon} size={20} color={c.text} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 }}>
      {go('play-skip-back', 'İlk sayfa', 1, page <= 1)}
      {go('chevron-back', 'Önceki sayfa', page - 1, page <= 1)}
      <Text style={{ color: c.text, minWidth: 64, textAlign: 'center' }}>
        {page} / {total}
      </Text>
      {go('chevron-forward', 'Sonraki sayfa', page + 1, page >= total)}
      {go('play-skip-forward', 'Son sayfa', total, page >= total)}
    </View>
  );
}
