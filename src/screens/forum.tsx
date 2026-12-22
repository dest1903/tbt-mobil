import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useHeaderHeight } from '@react-navigation/elements';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Pressable,
  RefreshControl,
  SectionList,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { absolute, ActiveTopic, api, DocCategory, DocItem, errorText, formatDate, PAGE_SIZE, Post, SITE, toHtml } from '../api';
import { ActiveTopicCard, Byline, Card, DocCard, Stat, TopicCard, TopicFlags } from '../cards';
import { Html, plainText } from '../Html';
import { learnFromForum, learnMembers } from '../people';
import { ChatsScreen } from './chat';
import { TopicManage } from './manage';
import { TagChip } from './more';
import { useSession } from '../session';
import { useTheme } from '../theme';
import {
  Avatar,
  Button,
  ConfirmBox,
  HeaderTitle,
  Loader,
  MoreFooter,
  Pager,
  Row,
  Segments,
  Status,
  useLoad,
  usePaged,
  useScrollJump,
  useTabRefresh,
  useToTop,
} from '../ui';
import { richToHtml, useRichText } from '../rich';
import { readPos, ReadPos, saveReadPos, toggleLater, useDraft, useLater } from '../local';

type FeedKind = 'latest' | 'popular' | 'replied' | 'chats' | 'news' | 'docs' | 'files';

/**
 * Kaydırdıkça genişleyen süre (saat): önce son bir hafta, liste bitince son bir ay.
 * Site yalnızca 1, 24, 168 ve 720 değerlerini kabul ediyor; başka değer verilince kısa bir varsayılan liste dönüyor.
 */
const FEED_WINDOWS = [168, 720];

/** Sitedeki yazı türleri. */
const DOC_TYPES: Partial<Record<FeedKind, number>> = { news: 2, docs: 3, files: 4 };

const FEED_KEY = 'feed-kind';
const KINDS: { value: FeedKind; label: string }[] = [
  { value: 'latest', label: 'Son konular' },
  { value: 'popular', label: 'Popüler' },
  { value: 'chats', label: 'Sohbet' },
  { value: 'replied', label: 'Çok yanıtlanan' },
  { value: 'news', label: 'Haberler' },
  { value: 'docs', label: 'Dökümanlar' },
  { value: 'files', label: 'Dosyalar' },
];

/** Site son yazılana göre sıralı verir; sıralama kararlı olduğundan sabitler öne alınırken bu sıra korunur. */
function sortTopics(topics: ActiveTopic[], kind: FeedKind) {
  if (kind === 'popular') return [...topics].sort((a, b) => b.hits - a.hits);
  if (kind === 'replied') return [...topics].sort((a, b) => b.messages - a.messages);
  return [...topics].sort((a, b) => Number(b.isStatic) - Number(a.isStatic));
}

export function FeedScreen({ navigation }: any) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [kind, setKindState] = useState<FeedKind>('latest');
  useEffect(() => {
    AsyncStorage.getItem(FEED_KEY)
      .then((v) => KINDS.some((k) => k.value === v) && setKindState(v as FeedKind))
      .catch(() => {});
  }, []);
  const setKind = (k: FeedKind) => {
    setKindState(k);
    AsyncStorage.setItem(FEED_KEY, k).catch(() => {});
  };
  const docType = DOC_TYPES[kind];
  const [category, setCategory] = useState(0);
  const [categories, setCategories] = useState<DocCategory[]>([]);
  useEffect(() => {
    setCategories([]);
    if (!docType) return;
    let alive = true;
    // Kategoriler gelmezse liste yine tümünü gösterir.
    api.docCategories(docType).then(
      (list) => alive && setCategories(list),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [docType]);
  const toTop = useToTop();

  const feed = usePaged<ActiveTopic | DocItem>(
    async (page) => {
      if (kind === 'chats') return { items: [], pages: 1 };
      if (kind === 'latest' || kind === 'popular' || kind === 'replied') {
        const [topics, forum] = await Promise.all([
          api.activeTopics(FEED_WINDOWS[page - 1]),
          page === 1 ? api.forum().catch(() => []) : Promise.resolve([]),
        ]);
        learnFromForum(forum, topics);
        return { items: sortTopics(topics, kind), pages: FEED_WINDOWS.length };
      }
      const type = DOC_TYPES[kind]!;
      const r = await (category ? api.docsIn(category, type, page) : api.docs(type, page));
      return { items: r.items, pages: r.totalPages };
    },
    (i) => ('title' in i ? `d${i.id}` : `t${i.id}`),
    [kind, category],
    `feed:${kind}:${category ?? ''}`,
  );
  const topicKind = kind === 'latest' || kind === 'popular' || kind === 'replied';
  useTabRefresh(feed.reload, toTop.list.ref);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Segments
        scroll
        value={kind}
        onChange={(k) => {
          setKind(k);
          setCategory(0);
        }}
        options={KINDS}
      />
      {categories.length > 1 && (
        <Segments
          scroll
          value={category}
          onChange={(id) => {
            setCategory(id);
          }}
          options={[
            { value: 0, label: 'Tümü' },
            ...categories.map((k) => ({ value: k.id, label: `${k.name} (${k.totalCount})` })),
          ]}
        />
      )}
      {kind === 'chats' ? (
        <ChatsScreen navigation={navigation} />
      ) : (
        <View style={{ flex: 1 }}>
          <FlatList
            {...toTop.list}
            style={{ flex: 1 }}
            data={feed.items ?? []}
            keyExtractor={(i) => ('title' in i ? `d${i.id}` : `t${i.id}`)}
            initialNumToRender={9}
            windowSize={7}
            renderItem={({ item }) => ('title' in item ? <DocCard doc={item} /> : <ActiveTopicCard topic={item} />)}
            refreshControl={
              <RefreshControl refreshing={feed.loading && !!feed.items} onRefresh={feed.reload} tintColor={c.accent} />
            }
            onEndReachedThreshold={0.6}
            onEndReached={() => feed.loadMore()}
            ListEmptyComponent={
              <Status
                loading={feed.loading}
                error={feed.error}
                empty={docType ? 'Burada yazı yok.' : 'Bu aralıkta konu yok.'}
                onRetry={feed.reload}
              />
            }
            ListFooterComponent={
              feed.items?.length ? (
                <MoreFooter
                  loading={feed.loadingMore}
                  more={feed.more}
                  error={feed.error}
                  onRetry={() => feed.loadMore(true)}
                  end={topicKind ? 'Son bir ayın konuları bu kadar. Daha eskiler Forumlar sekmesinde.' : 'Hepsi bu kadar.'}
                />
              ) : undefined
            }
          />
          {toTop.button}
        </View>
      )}
    </View>
  );
}

export function ForumsScreen({ navigation }: any) {
  const { c } = useTheme();
  const { data, error, loading, reload } = useLoad(api.forum, [], 'forum');
  const toTop = useToTop();
  useTabRefresh(reload, toTop.list.ref);
  return (
    <View style={{ flex: 1 }}>
      <SectionList
        {...toTop.list}
        style={{ backgroundColor: c.bg }}
        sections={(data ?? []).map((cat) => ({ title: cat.topic, data: cat.areas }))}
        keyExtractor={(a) => String(a.id)}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} tintColor={c.accent} />}
        ListEmptyComponent={<Status loading={loading} error={error} empty="Bölüm bulunamadı." onRetry={reload} />}
        renderSectionHeader={({ section }) => (
          <Text
            accessibilityRole="header"
            style={{
              color: c.muted,
              backgroundColor: c.bg,
              fontWeight: '700',
              fontSize: 14,
              paddingHorizontal: 16,
              paddingTop: 18,
              paddingBottom: 8,
            }}
          >
            {section.title}
          </Text>
        )}
        renderItem={({ item }) => (
          <Row onPress={() => navigation.push('Area', { id: item.id, title: item.topic })}>
            {item.icon ? (
              <Image source={{ uri: absolute(item.icon) }} style={{ width: 32, height: 32 }} />
            ) : (
              <View style={{ width: 32 }} />
            )}
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: '600' }}>{item.topic}</Text>
              <Text style={{ color: c.muted, fontSize: 13 }}>
                {item.folderCount.toLocaleString('tr-TR')} konu · {item.messageCount.toLocaleString('tr-TR')} cevap
              </Text>
            </View>
            {item.locked && <Ionicons name="lock-closed" size={16} color={c.muted} />}
          </Row>
        )}
      />
      {toTop.button}
    </View>
  );
}

export function AreaScreen({ route, navigation }: any) {
  const { me } = useSession();
  const { c } = useTheme();
  const { id } = route.params;
  const list = usePaged(
    async (page) => {
      const r = await api.topics(id, page);
      return { items: r.items, pages: r.totalPages };
    },
    (t) => t.id,
    [id],
    `area:${id}`,
  );
  const toTop = useToTop();
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        {...toTop.list}
        style={{ backgroundColor: c.bg }}
        data={list.items ?? []}
        keyExtractor={(t) => String(t.id)}
        onEndReachedThreshold={0.6}
        onEndReached={() => list.loadMore()}
        ListHeaderComponent={
          <>
            {me && (
              <View style={{ padding: 12 }}>
                <Button
                  title="Yeni konu aç"
                  onPress={() => navigation.push('NewTopic', { areaId: id, areaTitle: route.params.title })}
                />
              </View>
            )}
          </>
        }
        initialNumToRender={6}
        windowSize={5}
        renderItem={({ item }) => <TopicCard topic={item} />}
        refreshControl={
          <RefreshControl refreshing={list.loading && !!list.items} onRefresh={list.reload} tintColor={c.accent} />
        }
        ListEmptyComponent={
          <Status loading={list.loading} error={list.error} empty="Bu bölümde konu yok." onRetry={list.reload} />
        }
        ListFooterComponent={
          list.items?.length ? (
            <MoreFooter
              loading={list.loadingMore}
              more={list.more}
              error={list.error}
              onRetry={() => list.loadMore(true)}
              end="Bu bölümdeki bütün konular bu kadar."
            />
          ) : undefined
        }
      />
      {toTop.button}
    </View>
  );
}

/** Sitenin kendi alıntı biçimi; web tarafında da alıntı olarak görünür. */
const quoteHtml = (p: Post) => {
  const name = toHtml(p.userName).replace(/"/g, '&quot;');
  return (
    `<div class="bunuyazdidiv" data-user="${name}" data-userid="${p.memberId}">` +
    `<span class="bunuyazdi">${name} bunu yazdı</span><div class="bunuyazdi">${p.html}</div></div>`
  );
};

/** İmza, mesajın devamı sanılmasın diye çizgiyle ayrılır ve başına "İmza" yazılır. */
function Signature({ html }: { html: string }) {
  const { c } = useTheme();
  const text = plainText(html);
  if (!text) return null;
  return (
    <View style={{ marginTop: 6, gap: 3, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8 }}>
      <Text style={{ color: c.muted, fontSize: 11, fontWeight: '700' }}>İmza</Text>
      <Text numberOfLines={2} style={{ color: c.muted, fontSize: 12, lineHeight: 17, fontStyle: 'italic' }}>
        {text}
      </Text>
    </View>
  );
}

const MAX_PICTURES = 5;

export function TopicScreen({ route, navigation }: any) {
  const { c } = useTheme();
  const { me, staff, onlineIds } = useSession();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { id, page: startPage = 1 } = route.params;
  const [page, setPage] = useState<number>(startPage);
  // Konu içi aramadan bir sonuca dokununca o sayfaya geçilir.
  useEffect(() => {
    if (route.params.page) setPage(route.params.page);
  }, [route.params.page]);
  const { data, error, loading, reload } = useLoad(() => api.topic(id, page), [id, page]);
  const [prefs, setPrefs] = useState<{ isFavorite: boolean; isSubscribed: boolean } | null>(null);
  const [text, setText] = useState('');
  const draft = useDraft(`topic:${id}`, text, setText);
  const later = useLater();
  const saved = later.some((l) => l.id === id);
  // Sayfa verilmeden açıldıysa ve daha önce okunduysa "kaldığın yer" önerilir.
  const [resume, setResume] = useState<ReadPos | null>(null);
  useEffect(() => {
    let alive = true;
    if (!route.params.page) readPos(id).then((p) => alive && setResume(p));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => {
    // Yalnızca görülen mesajlar okunmuş sayılır; sonraki sayfalar yeni kalır.
    if (data) saveReadPos(id, page, Math.min(data.totalPosts, page * PAGE_SIZE));
  }, [data, id, page]);
  const [quote, setQuote] = useState<Post | null>(null);
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  // Açılış mesajının numarası yoktur; 0 onu gösterir.
  const [reporting, setReporting] = useState<number | null>(null);
  const [reported, setReported] = useState<Set<number>>(new Set());
  const [pictures, setPictures] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const jump = useScrollJump();
  // "Kaldığın yer"e dokununca gidilecek mesaj: sayfası ve sayfadaki sırası. Yeni mesajların başı işaretlenir.
  const [focus, setFocus] = useState<{ page: number; index: number; fresh: boolean; stale: unknown } | null>(null);
  const scrolled = useRef<string | null>(null);
  const shown = useRef(0);
  shown.current = data?.posts.length ?? 0;
  /** Listede o mesaja kaydırır; liste henüz çizilmediyse ya da boşsa sessizce vazgeçer. */
  const scrollTo = (index: number, animated = true) => {
    if (index < 0 || index >= shown.current) return;
    try {
      jump.list.ref.current?.scrollToIndex?.({ index, viewPosition: 0, viewOffset: 8, animated });
    } catch {
      // Liste o an yeniden kuruluyordu.
    }
  };
  useEffect(() => {
    // Sayfa değişirken bir an eski sayfanın verisi durur; yenisi gelmeden kaydırılmaz.
    if (!focus || !data || focus.page !== page || loading || data === focus.stale) return;
    const key = `${focus.page}-${focus.index}`;
    if (scrolled.current === key) return;
    scrolled.current = key;
    const index = Math.min(focus.index, data.posts.length - 1);
    // Liste çizilsin diye biraz beklenir; mesaj ekranın üstünde durur.
    setTimeout(() => scrollTo(index), 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, data, page, loading]);
  const [notice, setNotice] = useState<string | null>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const rich = useRichText(text, setText);
  // Yanıt kutusu dokununca büyür; boşken tek satırlık bir düğme gibi durur ve listeye yer bırakır.
  const [editing, setEditing] = useState(false);
  const openEditor = () => {
    setEditing(true);
    setTimeout(() => input.current?.focus(), 80);
  };

  useLayoutEffect(() => {
    if (data) learnMembers(data.posts);
    if (!data) return;
    // Telefonun paylaşım penceresi: Telegram, WhatsApp, X ve yüklü diğer uygulamalar.
    const share = () => {
      Share.share({ message: `${data.topic}\n${SITE}/forum/konu-${id}/1` }).catch(() => {});
    };
    navigation.setOptions({
      headerTitle: () => <HeaderTitle title="Forum konusu" kind={data.areaTitle} />,
      headerRight: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Konuda ara"
            hitSlop={8}
            onPress={() => navigation.push('TopicSearch', { id, topic: data.topic })}
          >
            <Ionicons name="search-outline" size={23} color={c.accent} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={saved ? 'Sonra oku listesinden çıkar' : 'Sonra oku listesine ekle'}
            hitSlop={8}
            onPress={() => toggleLater({ id, topic: data.topic, page })}
          >
            <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={23} color={c.accent} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Konuyu paylaş" hitSlop={8} onPress={share}>
            <Ionicons name="share-social-outline" size={23} color={c.accent} />
          </Pressable>
        </View>
      ),
    });
  }, [data, navigation, id, c, saved, page]);

  useEffect(() => {
    if (me) api.preferences(id).then(setPrefs, () => setPrefs(null));
    else setPrefs(null);
  }, [id, me]);

  const toggle = async (kind: 'favorite' | 'subscription') => {
    if (!prefs) return;
    const key = kind === 'favorite' ? 'isFavorite' : 'isSubscribed';
    const next = !prefs[key];
    setPrefs({ ...prefs, [key]: next });
    try {
      await api.setPreference(id, kind, next);
    } catch (e) {
      setPrefs((p) => p && { ...p, [key]: !next });
      setNotice(errorText(e));
    }
  };

  const addPictures = async () => {
    setNotice(null);
    setUploading(true);
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: MAX_PICTURES - pictures.length,
        quality: 0.7,
      });
      for (const a of (picked.assets ?? []).slice(0, MAX_PICTURES - pictures.length)) {
        const type = a.mimeType ?? 'image/jpeg';
        const name = a.fileName ?? `resim.${type.split('/')[1]}`;
        const location = await api.uploadPicture({ uri: a.uri, name, type, file: a.file });
        setPictures((p) => [...p, location]);
      }
    } catch (e) {
      setNotice(`Resim eklenemedi: ${errorText(e)}`);
    } finally {
      setUploading(false);
    }
  };

  const canSend = (!!text.trim() || pictures.length > 0) && !sending && !uploading;
  const submit = async () => {
    if (!canSend) return;
    setSending(true);
    setNotice(null);
    try {
      const images = pictures.map((src) => `<p><img src="${src.replace(/"/g, '&quot;')}" alt=""></p>`).join('');
      const body = text.trim() ? richToHtml(text) : '';
      const messageId = await api.reply(id, `${quote ? quoteHtml(quote) : ''}${body}${images}`);
      setText('');
      setEditing(false);
      draft.clear();
      rich.closePanel();
      setPictures([]);
      setQuote(null);
      const target = await api.messagePage(id, messageId).catch(() => page);
      if (Number(target) === page) await reload();
      else setPage(Number(target));
    } catch (e) {
      setNotice(errorText(e));
    } finally {
      setSending(false);
    }
  };

  // Açılış mesajının messageId değeri yoktur ve yalnızca ilk sayfada gelir.
  const ownerId = data?.posts.find((p) => p.messageId === null)?.memberId;
  const closed = data && (data.locked || data.areaLocked);
  const pages = data ? Math.max(1, Math.ceil(data.totalPosts / PAGE_SIZE)) : 1;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <View style={{ flex: 1 }}>
        <FlatList
          {...jump.list}
          key={page}
          extraData={focus}
          // Alttaki sayfa düğmeleri yukarı/aşağı düğmelerinin arkasında kalmasın.
          contentContainerStyle={{ paddingBottom: 76 }}
          style={{ flex: 1 }}
          data={data?.posts ?? []}
          keyExtractor={(p) => String(p.messageId ?? 'ilk')}
          refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} tintColor={c.accent} />}
          ListEmptyComponent={<Status loading={loading} error={error} empty="Bu sayfada mesaj yok." onRetry={reload} />}
          ListHeaderComponent={
            data ? (
              <>
                <View
                  style={{ backgroundColor: c.card, padding: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: c.border }}
                >
                  <TopicFlags isStatic={data.staticPost} locked={data.locked || data.areaLocked} isPrivate={data.privatePost} />
                  <Text accessibilityRole="header" style={{ color: c.text, fontSize: 20, lineHeight: 27, fontWeight: '700' }}>
                    {data.topic}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 22, flexWrap: 'wrap' }}>
                    <Stat icon="chatbubble-outline" label={data.totalPosts} a11y="Mesaj" />
                    {prefs && (
                      <>
                        <Stat
                          icon={prefs.isFavorite ? 'bookmark' : 'bookmark-outline'}
                          label="Favori"
                          active={prefs.isFavorite}
                          onPress={() => toggle('favorite')}
                          a11y="Favori"
                        />
                        <Stat
                          icon={prefs.isSubscribed ? 'notifications' : 'notifications-outline'}
                          label="Takip"
                          active={prefs.isSubscribed}
                          onPress={() => toggle('subscription')}
                          a11y="Takip"
                        />
                      </>
                    )}
                  </View>
                  {staff && <TopicManage topic={data} reload={reload} />}
                </View>
                {resume && (() => {
                  const fresh = data.totalPosts - resume.total;
                  const target = Math.min(pages, Math.max(1, fresh > 0 ? Math.ceil((resume.total + 1) / PAGE_SIZE) : resume.page));
                  if (target === page && fresh <= 0) return null;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setResume(null);
                        // İlk okunmamış mesaj; yeni yoksa kalınan sayfanın başı.
                        const index = fresh > 0 ? resume.total - (target - 1) * PAGE_SIZE : 0;
                        scrolled.current = null;
                        setFocus({ page: target, index: Math.max(0, index), fresh: fresh > 0, stale: target === page ? null : data });
                        setPage(target);
                      }}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        margin: 12,
                        marginBottom: 0,
                        padding: 12,
                        borderRadius: 12,
                        backgroundColor: pressed ? c.raised : c.card,
                        borderWidth: 1,
                        borderColor: c.accent,
                      })}
                    >
                      <Ionicons name="bookmark-outline" size={20} color={c.accent} />
                      <Text style={{ color: c.text, flex: 1, fontWeight: '600' }}>
                        {fresh > 0 ? `${fresh} okunmamış mesaj · kaldığın yerden devam et` : `Kaldığın yerden devam et (sayfa ${target})`}
                      </Text>
                      <Pressable accessibilityRole="button" accessibilityLabel="Kapat" hitSlop={10} onPress={() => setResume(null)}>
                        <Ionicons name="close" size={18} color={c.muted} />
                      </Pressable>
                    </Pressable>
                  );
                })()}
                <Pager page={page} total={pages} onChange={setPage} />
              </>
            ) : undefined
          }
          onScrollToIndexFailed={(info) => {
            // Mesaj boyları değişken: önce tahmini yere gidilir, çizilince tam yerine kaydırılır.
            jump.list.ref.current?.scrollToOffset?.({ offset: info.averageItemLength * info.index, animated: false });
            setTimeout(() => scrollTo(info.index), 300);
          }}
          renderItem={({ item, index }) => {
            const profile = () => navigation.push('Member', { id: item.memberId });
            const firstNew = !!focus?.fresh && focus.page === page && index === focus.index;
            return (
              <>
                {firstNew && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginTop: 12 }}>
                    <View style={{ flex: 1, height: 1, backgroundColor: c.accent }} />
                    <Text style={{ color: c.accent, fontSize: 12, fontWeight: '700' }}>Yeni mesajlar</Text>
                    <View style={{ flex: 1, height: 1, backgroundColor: c.accent }} />
                  </View>
                )}
                <Card>
                  <View style={{ flex: 1, gap: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
                      <Pressable onPress={profile} accessibilityRole="button" accessibilityLabel={`${item.userName} profili`}>
                        <Avatar id={item.memberId} name={item.userName} size={40} online={onlineIds.has(item.memberId)} />
                      </Pressable>
                      <View style={{ flex: 1 }}>
                        <Byline
                          name={item.userName}
                          extra={[
                            item.memberId === ownerId && 'Konu sahibi',
                            item.isBanned ? 'Banlı' : item.noun,
                            formatDate(item.postDate),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          onPress={profile}
                        />
                      </View>
                    </View>
                    <Html html={item.html} />
                    {!!item.signature && <Signature html={item.signature} />}
                    {me && (
                      <View style={{ flexDirection: 'row', gap: 26 }}>
                        {!closed && (
                          <Stat
                            icon="arrow-undo-outline"
                            label="Yanıtla"
                            a11y={`${item.userName} mesajını alıntıla:`}
                            onPress={() => {
                              setQuote(item);
                              openEditor();
                            }}
                          />
                        )}
                        {item.memberId !== me.memberId && (
                          <Stat
                            icon="paper-plane-outline"
                            label="Mesaj"
                            a11y={`${item.userName} ile sohbet:`}
                            onPress={() => navigation.push('Chat', { memberId: item.memberId, userName: item.userName })}
                          />
                        )}
                        {item.memberId !== me.memberId && (
                          <Stat
                            icon={reported.has(item.messageId ?? 0) ? 'flag' : 'flag-outline'}
                            active={reported.has(item.messageId ?? 0)}
                            a11y={reported.has(item.messageId ?? 0) ? 'Şikâyet edildi' : `${item.userName} mesajını şikâyet et`}
                            onPress={reported.has(item.messageId ?? 0) ? undefined : () => setReporting(item.messageId ?? 0)}
                          />
                        )}
                        {staff && item.messageId !== null && (
                          <>
                            <Stat
                              icon="create-outline"
                              a11y={`${item.userName} mesajını düzenle`}
                              onPress={() =>
                                navigation.push('Site', {
                                  path: `/Forum/EditPost?topicId=${id}&messageId=${item.messageId}&page=${page}&pageSize=${PAGE_SIZE}`,
                                  title: 'Mesajı düzenle',
                                })
                              }
                            />
                            <Stat
                              icon="trash-outline"
                              a11y={`${item.userName} mesajını sil`}
                              onPress={() => setDeleting(item.messageId)}
                            />
                          </>
                        )}
                      </View>
                    )}
                    {reporting === (item.messageId ?? 0) && (
                      <ConfirmBox
                        question={`${item.userName} adlı üyenin bu mesajı yönetime şikâyet edilsin mi?`}
                        action="Şikâyet et"
                        reason="Şikâyet sebebi"
                        onClose={() => setReporting(null)}
                        onConfirm={async (reason) => {
                          await api.report(id, item.messageId, reason);
                          setReported((r) => new Set(r).add(item.messageId ?? 0));
                          setReporting(null);
                        }}
                      />
                    )}
                    {item.messageId !== null && deleting === item.messageId && (
                      <ConfirmBox
                        action="Sil"
                        reason="Silme gerekçesi"
                        question={`${item.userName} adlı üyenin bu mesajı silinsin mi?`}
                        onClose={() => setDeleting(null)}
                        onConfirm={async (reason) => {
                          await api.deleteMessage(id, item.messageId!, reason);
                          setDeleting(null);
                          await reload();
                        }}
                      />
                    )}
                  </View>
                </Card>
                {item.messageId === null && data && (
                  <Text
                    style={{
                      color: c.muted,
                      fontSize: 14,
                      fontWeight: '700',
                      paddingHorizontal: 14,
                      paddingTop: 16,
                      paddingBottom: 8,
                    }}
                  >
                    {data.totalPosts > 1 ? `${data.totalPosts - 1} yanıt` : 'Henüz yanıt yok'}
                  </Text>
                )}
              </>
            );
          }}
          ListFooterComponent={
            data ? (
              <>
                <Pager page={page} total={pages} onChange={setPage} />
                {data.tags.length > 0 && (
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      gap: 7,
                      paddingHorizontal: 14,
                      paddingTop: 12,
                      paddingBottom: 18,
                    }}
                  >
                    {data.tags.map((tag) => (
                      <TagChip key={tag} name={tag} onPress={() => navigation.push('Tag', { name: tag })} />
                    ))}
                  </View>
                )}
              </>
            ) : undefined
          }
        />
        {jump.buttons}
      </View>
      {data && (
        <View
          style={{
            backgroundColor: c.card,
            borderTopWidth: 1,
            borderTopColor: c.border,
            padding: 10,
            paddingBottom: 10 + insets.bottom,
            gap: 8,
          }}
        >
          {notice && <Text style={{ color: c.danger }}>{notice}</Text>}
          {closed ? (
            <Text style={{ color: c.muted, textAlign: 'center' }}>Bu konu kilitli, yanıt yazılamaz.</Text>
          ) : !me ? (
            <Button title="Yanıtlamak için giriş yap" onPress={() => navigation.navigate('Login')} />
          ) : (
            <>
              {quote && (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ color: c.muted, flex: 1 }}>{quote.userName} alıntılanıyor</Text>
                  <Stat icon="close" a11y="Alıntıyı kaldır" onPress={() => setQuote(null)} />
                </View>
              )}
              {pictures.length > 0 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {pictures.map((src, i) => (
                    <Pressable
                      key={src}
                      accessibilityRole="button"
                      accessibilityLabel={`${i + 1}. resmi kaldır`}
                      onPress={() => setPictures((p) => p.filter((x) => x !== src))}
                    >
                      <Image
                        source={{ uri: absolute(src) }}
                        style={{ width: 56, height: 56, borderRadius: 8, backgroundColor: c.raised }}
                      />
                      <View style={{ position: 'absolute', top: 2, right: 2, borderRadius: 10, backgroundColor: c.card }}>
                        <Ionicons name="close-circle" size={20} color={c.danger} />
                      </View>
                    </Pressable>
                  ))}
                </View>
              )}
              {!(editing || text.trim() || quote || pictures.length) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Yanıt yaz"
                  onPress={openEditor}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    borderRadius: 10,
                    paddingHorizontal: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    backgroundColor: pressed ? c.border : c.raised,
                  })}
                >
                  <Ionicons name="create-outline" size={20} color={c.accent} />
                  <Text style={{ color: c.muted, fontSize: 15, flex: 1 }}>
                    {draft.restored ? 'Yarım kalan yanıtına devam et' : 'Herkese açık yanıt yaz'}
                  </Text>
                </Pressable>
              ) : (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={{ color: c.text, fontWeight: '700', flex: 1 }}>Yanıt</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Yanıt kutusunu küçült"
                      hitSlop={10}
                      onPress={() => {
                        input.current?.blur();
                        rich.closePanel();
                        setEditing(false);
                      }}
                    >
                      <Ionicons name="chevron-down" size={22} color={c.muted} />
                    </Pressable>
                  </View>
                  {rich.toolbar}
                  <TextInput
                    ref={input}
                    {...rich.inputProps}
                    onChangeText={setText}
                    multiline
                    placeholder="Herkese açık yanıt"
                    placeholderTextColor={c.muted}
                    textAlignVertical="top"
                    style={{
                      minHeight: 110,
                      maxHeight: 240,
                      color: c.text,
                      backgroundColor: c.raised,
                      borderRadius: 10,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      fontSize: 15,
                      lineHeight: 21,
                    }}
                  >
                    {rich.styled}
                  </TextInput>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Resim ekle"
                      disabled={uploading || sending || pictures.length >= MAX_PICTURES}
                      onPress={addPictures}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        height: 44,
                        paddingHorizontal: 8,
                        opacity: pressed || pictures.length >= MAX_PICTURES ? 0.5 : 1,
                      })}
                    >
                      {uploading ? <Loader size={24} /> : <Ionicons name="image-outline" size={24} color={c.accent} />}
                      <Text style={{ color: c.accent, fontWeight: '600' }}>Resim</Text>
                    </Pressable>
                    <View style={{ flex: 1 }} />
                    <Button title={sending ? 'Gidiyor' : 'Yanıtla'} disabled={!canSend} onPress={submit} />
                  </View>
                </>
              )}
            </>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
