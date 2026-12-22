import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useHeaderHeight } from '@react-navigation/elements';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setOpenChat } from '../alerts';
import { api, errorText, formatDate, PmItem, sinceText } from '../api';
import { Html, plainText } from '../Html';
import { richPlain, richToHtml, useRichText } from '../rich';
import { useDraft } from '../local';
import { usePolling, useSession } from '../session';
import { useTheme } from '../theme';
import { Avatar, AvatarLink, Button, ConfirmBox, Field, HeaderTitle, Loader, Row, Status, useTabRefresh } from '../ui';
import { MemberHitRow, useMemberSearch } from './more';

type Box = PmItem & { mine: boolean };
type Message = { id: number; subject: string; html: string; date: string; mine: boolean };

/** Bu oturumda silinenler; daha önce yüklenmiş sayfalardan geri gelmesinler. */
const removed = new Set<string>();
const boxKey = (m: { id: number; mine: boolean }) => `${m.mine}-${m.id}`;

async function removeMessages(items: { id: number; mine: boolean }[]) {
  for (const mine of [false, true]) {
    const part = items.filter((m) => m.mine === mine);
    await api.deletePms(
      part.map((m) => m.id),
      !mine,
    );
    part.forEach((m) => removed.add(boxKey(m)));
  }
}

async function loadBoxes(page: number, search = ''): Promise<{ items: Box[]; more: boolean }> {
  const [inbox, outbox] = await Promise.all([api.pmBox('inbox', page, search), api.pmBox('outbox', page, search)]);
  return {
    items: [...inbox.items.map((m) => ({ ...m, mine: false })), ...outbox.items.map((m) => ({ ...m, mine: true }))],
    more: page < Math.max(inbox.totalPages, outbox.totalPages),
  };
}

function LoginPrompt({ navigation, text }: any) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 18 }}>
      <Ionicons name="chatbubbles-outline" size={48} color={c.muted} />
      <Text style={{ color: c.text, fontSize: 16, textAlign: 'center', lineHeight: 23 }}>{text}</Text>
      <Button title="Giriş yap" onPress={() => navigation.navigate('Login')} />
    </View>
  );
}

/** Sohbet listesinin üstünde yana kayan online üyeler; dokununca sohbet açılır. */
function OnlineStrip({ navigation }: any) {
  const { c } = useTheme();
  const { me, online } = useSession();
  const users = online.filter((u) => u.memberId !== me?.memberId);
  if (!users.length) return null;
  return (
    <View style={{ backgroundColor: c.card, borderBottomWidth: 1, borderBottomColor: c.border, paddingTop: 12 }}>
      <Text style={{ color: c.muted, fontSize: 13, fontWeight: '700', paddingHorizontal: 16 }}>Online ({users.length})</Text>
      <FlatList
        horizontal
        data={users}
        keyExtractor={(u) => String(u.memberId)}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 10 }}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.userName} ile sohbet et`}
            onPress={() => navigation.push('Chat', { memberId: item.memberId, userName: item.userName })}
            style={({ pressed }) => ({ width: 74, alignItems: 'center', gap: 5, opacity: pressed ? 0.6 : 1 })}
          >
            <Avatar id={item.memberId} name={item.userName} size={54} online />
            <Text numberOfLines={1} style={{ color: c.text, fontSize: 12, maxWidth: 68 }}>
              {item.userName}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}
const snippets = new Map<number, Promise<string>>();
const withoutRe = (subject: string) => subject.replace(/^(\s*(re|ynt|cvp)\s*:\s*)+/i, '').trim();

/** Listede konu yerine son mesajın metni. Kutular metni vermediği için mesaj başına bir kez istenir. */
function Snippet({ item }: { item: Box }) {
  const [text, setText] = useState<string | null>(null);
  // Mesajı açmak onu okundu yapabilir; okunmamış gelen mesajın metni bu yüzden istenmez.
  const unread = !item.mine && !item.isRead;
  useEffect(() => {
    let alive = true;
    setText(null);
    if (unread) return;
    let p = snippets.get(item.id);
    if (!p) {
      p = api.pm(item.id).then((d) => plainText(d.chain.find((m) => m.id === item.id)?.message ?? ''));
      p.catch(() => snippets.delete(item.id));
      snippets.set(item.id, p);
    }
    p.then(
      (t) => alive && setText(t),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [item.id, unread]);
  return <>{unread ? 'Yeni mesaj' : text || withoutRe(item.subject)}</>;
}

type Chat = Box & { unread: number };

/** Kutulardaki mesajları kişi başına tek satırda toplar; en yeni üstte. */
function toChats(items: Box[]): Chat[] {
  const byMember = new Map<number, Chat>();
  const seen = new Set<string>(removed);
  for (const m of items) {
    if (seen.has(boxKey(m))) continue;
    seen.add(boxKey(m));
    const old = byMember.get(m.otherMemberId);
    const unread = (old?.unread ?? 0) + (!m.mine && !m.isRead ? 1 : 0);
    byMember.set(m.otherMemberId, { ...(old && old.postDate > m.postDate ? old : m), unread });
  }
  return [...byMember.values()].sort((a, b) => b.postDate.localeCompare(a.postDate));
}

function ChatRow({ item, navigation }: { item: Chat; navigation: any }) {
  const { c } = useTheme();
  const { onlineIds } = useSession();
  const name = item.otherUserName ?? 'Silinmiş üye';
  return (
    <Row onPress={() => navigation.push('Chat', { memberId: item.otherMemberId, userName: item.otherUserName })}>
      <AvatarLink id={item.otherMemberId} name={name} size={48} online={onlineIds.has(item.otherMemberId)} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Text numberOfLines={1} style={{ flex: 1, color: c.text, fontSize: 16, fontWeight: '700' }}>
            {name}
          </Text>
          <Text style={{ color: c.muted, fontSize: 12 }}>{formatDate(item.postDate)}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              color: item.unread ? c.text : c.muted,
              fontWeight: item.unread ? '600' : '400',
              fontSize: 14,
            }}
          >
            {item.mine ? 'Sen: ' : ''}
            <Snippet item={item} />
          </Text>
          {item.unread > 0 && (
            <View
              style={{
                minWidth: 22,
                height: 22,
                borderRadius: 11,
                paddingHorizontal: 6,
                backgroundColor: c.button,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: c.onButton, fontSize: 12, fontWeight: '700' }}>{item.unread}</Text>
            </View>
          )}
        </View>
      </View>
    </Row>
  );
}

/** Yazılan harflere uyan üyeler ve içinde geçen sohbetler. */
function ChatSearch({ query, navigation }: { query: string; navigation: any }) {
  const { c } = useTheme();
  const { me } = useSession();
  const q = query.trim();
  const hits = useMemberSearch(q);
  const [found, setFound] = useState<{ q: string; chats: Chat[]; error: string | null } | null>(null);
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      loadBoxes(1, q).then(
        (r) => alive && setFound({ q, chats: toChats(r.items), error: null }),
        (e) => alive && setFound({ q, chats: [], error: errorText(e) }),
      );
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q]);
  const title = (text: string) => (
    <Text accessibilityRole="header" style={{ color: c.muted, fontSize: 13, fontWeight: '700', padding: 16, paddingBottom: 8 }}>
      {text}
    </Text>
  );
  const members = hits.members.filter((m) => m.memberId !== me?.memberId);
  const chats = found?.chats ?? [];
  const loading = hits.loading || found?.q !== q;
  return (
    <FlatList
      style={{ flex: 1 }}
      data={chats}
      keyExtractor={(m) => String(m.otherMemberId)}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <>
          {members.length > 0 && title('Üyeler')}
          {members.map((m) => (
            <MemberHitRow
              key={m.memberId}
              member={m}
              onPress={() => navigation.push('Chat', { memberId: m.memberId, userName: m.userName })}
            />
          ))}
          {chats.length > 0 && title('Sohbetler')}
        </>
      }
      ListEmptyComponent={
        members.length && !loading ? undefined : (
          <Status loading={loading} error={hits.error ?? found?.error} empty="Üye ya da sohbet bulunamadı." />
        )
      }
      renderItem={({ item }) => <ChatRow item={item} navigation={navigation} />}
    />
  );
}

/** Gelen ve giden kutusunu kişi başına tek sohbette toplar. */
export function ChatsScreen({ navigation }: any) {
  const { c } = useTheme();
  const { me, ready } = useSession();
  const [query, setQuery] = useState('');
  const focused = useIsFocused();
  const [pages, setPages] = useState<Record<number, Box[]>>({});
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (page: number) => {
    setLoading(true);
    try {
      const r = await loadBoxes(page);
      setPages((p) => ({ ...p, [page]: r.items }));
      setMore((m) => (page === 1 ? m || r.more : r.more));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);
  usePolling(() => load(1), 30000, focused && !!me);

  const chats = useMemo(() => toChats(Object.values(pages).flat()), [pages]);

  if (!ready) return <Status loading />;
  if (!me) return <LoginPrompt navigation={navigation} text="Sohbetlerini görmek için giriş yap." />;

  const loadedPages = Object.keys(pages).length;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 10 }}>
        <View style={{ flex: 1 }}>
          <Field
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            accessibilityLabel="Üye veya sohbet ara"
            placeholder="Üye veya sohbet ara"
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tüm mesajları dışa aktar"
          onPress={() => navigation.push('Export')}
          style={({ pressed }) => ({
            width: 46,
            height: 46,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: c.border,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? c.raised : c.card,
          })}
        >
          <Ionicons name="download-outline" size={22} color={c.accent} />
        </Pressable>
      </View>
      {query.trim().length >= 2 ? (
        <ChatSearch query={query} navigation={navigation} />
      ) : (
        <FlatList
          style={{ flex: 1, backgroundColor: c.bg }}
          data={chats}
          keyExtractor={(m) => String(m.otherMemberId)}
          refreshControl={<RefreshControl refreshing={false} onRefresh={() => load(1)} tintColor={c.accent} />}
          ListHeaderComponent={
            <>
              <OnlineStrip navigation={navigation} />
              {error && chats.length ? <Text style={{ color: c.danger, padding: 14 }}>{error}</Text> : null}
            </>
          }
          ListEmptyComponent={
            <Status
              loading={loading || (!loadedPages && !error)}
              error={error}
              empty="Henüz mesajın yok. Online sekmesinden birine yazabilirsin."
              onRetry={() => load(1)}
            />
          }
          renderItem={({ item }) => <ChatRow item={item} navigation={navigation} />}
          ListFooterComponent={
            more && chats.length ? (
              <View style={{ padding: 16 }}>
                <Button
                  quiet
                  title={loading ? 'Yükleniyor' : 'Daha eski sohbetler'}
                  disabled={loading}
                  onPress={() => load(loadedPages + 1)}
                />
              </View>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

/** Siteden anlamlı bir başlıkla yazılmış mesajda başlık kaybolmasın: metinde yoksa ilk satır olur. */
function MessageBody({ message, color, linkColor }: { message: Message; color?: string; linkColor?: string }) {
  const { c } = useTheme();
  const subject = message.subject.trim();
  const show = !!subject && withoutRe(subject) === subject && !plainText(message.html).startsWith(subject);
  return (
    <>
      {show && <Text style={{ color: color ?? c.text, fontSize: 15, fontWeight: '700' }}>{subject}</Text>}
      <Html html={message.html} color={color} linkColor={linkColor} />
    </>
  );
}

const BATCH = 12;

export function ChatScreen({ route, navigation }: any) {
  const { memberId, userName } = route.params as { memberId: number; userName: string | null };
  const { c } = useTheme();
  const { me, onlineIds } = useSession();
  const online = onlineIds.has(memberId);
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const [messages, setMessages] = useState<Map<number, Message>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  /** Silme onayı bekleyen: tek mesaj ya da sohbetin tamamı. */
  const [deleting, setDeleting] = useState<Message | 'all' | null>(null);
  const rich = useRichText(text, setText);
  const draft = useDraft(`chat:${memberId}`, text, setText);
  const [lastSeen, setLastSeen] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    // Başlıkta çevrimdışı süresi; gelmezse yalnızca "Çevrimdışı" yazar.
    api.member(memberId).then(
      (m) => alive && setLastSeen(m.lastLoginDate),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [memberId]);

  const known = useRef(new Set<number>()); // metni indirilmiş mesajlar
  const queue = useRef(new Map<number, Box>()); // kutuda görülen, metni henüz indirilmemiş mesajlar
  const boxPage = useRef(0);
  const boxMore = useRef(true);
  const busy = useRef(false);

  const enqueue = (items: Box[]) => {
    for (const m of items) if (m.otherMemberId === memberId && !known.current.has(m.id)) queue.current.set(m.id, m);
  };

  /** Kuyruktaki en yeni mesajların metnini indirir; zincirdeki eski mesajlar da birlikte gelir. */
  const drain = async (limit: number) => {
    let left = limit;
    while (left-- > 0 && queue.current.size) {
      const next = [...queue.current.values()].reduce((a, b) => (a.postDate > b.postDate ? a : b));
      const detail = await api.pm(next.id);
      const found: Message[] = detail.chain
        .filter((m) => m.fromMemberId === memberId || m.toMemberId === memberId)
        .map((m) => ({ id: m.id, subject: m.subject, html: m.message, date: m.postDate, mine: m.fromMemberId !== memberId }));
      known.current.add(next.id);
      queue.current.delete(next.id);
      for (const m of found) {
        known.current.add(m.id);
        queue.current.delete(m.id);
      }
      setMessages((old) => {
        const map = new Map(old);
        // Zincir, silinmiş mesajı yine getirebilir.
        found.forEach((m) => !removed.has(boxKey(m)) && map.set(m.id, m));
        return map;
      });
    }
  };

  const guarded = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await work();
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      busy.current = false;
      setMore(queue.current.size > 0 || boxMore.current);
      setLoaded(true);
    }
  };

  const nextBoxPage = async () => {
    const r = await loadBoxes(boxPage.current + 1);
    boxPage.current += 1;
    boxMore.current = r.more;
    enqueue(r.items);
  };

  const poll = () =>
    guarded(async () => {
      if (boxPage.current === 0) {
        // İlk açılış: bu kişiyle mesaj bulunana dek birkaç sayfa geriye bak.
        for (let i = 0; i < 4 && boxMore.current && !queue.current.size; i++) await nextBoxPage();
        await drain(BATCH);
      } else {
        const before = new Set(queue.current.keys());
        enqueue((await loadBoxes(1)).items);
        await drain([...queue.current.keys()].filter((k) => !before.has(k)).length);
      }
    });
  usePolling(poll, 10000, focused && !!me);
  useEffect(() => {
    if (!focused) return;
    setOpenChat(memberId);
    return () => setOpenChat(0);
  }, [focused, memberId]);

  const older = async () => {
    setLoadingOlder(true);
    await guarded(async () => {
      for (let i = 0; i < 4 && boxMore.current && !queue.current.size; i++) await nextBoxPage();
      await drain(BATCH);
    });
    setLoadingOlder(false);
  };

  const hasMessages = messages.size > 0;
  useLayoutEffect(() => {
    const name = userName ?? 'Silinmiş üye';
    navigation.setOptions({
      headerRight: hasMessages
        ? () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sohbeti sil"
              hitSlop={10}
              onPress={() => setDeleting('all')}
            >
              <Ionicons name="trash-outline" size={22} color={c.muted} />
            </Pressable>
          )
        : undefined,
      headerTitle: () => (
        <HeaderTitle
          kind={online ? 'Online' : lastSeen ? ` çevrimdışı` : 'Çevrimdışı'}
          title={name}
          onPress={userName ? () => navigation.push('Member', { id: memberId }) : undefined}
          avatar={<Avatar id={memberId} name={name} size={36} online={online} />}
        />
      ),
    });
  }, [navigation, memberId, userName, online, hasMessages, c, lastSeen]);

  const remove = async () => {
    if (deleting === 'all') {
      const items: Box[] = [];
      for (let page = 1, next = true; next; page++) {
        const r = await loadBoxes(page);
        items.push(...r.items.filter((m) => m.otherMemberId === memberId && !removed.has(boxKey(m))));
        next = r.more;
      }
      await removeMessages(items);
      navigation.goBack();
    } else if (deleting) {
      await removeMessages([deleting]);
      setMessages((old) => {
        const map = new Map(old);
        map.delete(deleting.id);
        return map;
      });
      setDeleting(null);
    }
  };

  const list = useMemo(() => [...messages.values()].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id), [messages]);

  const submit = async () => {
    const body = text.trim();
    if (!body || sending || !userName) return;
    setSending(body);
    setText('');
    draft.clear();
    rich.closePanel();
    setSendError(null);
    const last = list[0];
    const subject = last
      ? /^(re|ynt|cvp)\s*:/i.test(last.subject)
        ? last.subject
        : `Re: ${last.subject}`
      : richPlain(body).slice(0, 50);
    try {
      await api.sendPm(userName, subject, richToHtml(body), last?.id ?? null);
    } catch (e) {
      // Yazdığı kaybolmasın: metni kutuya geri koy.
      setText((t) => t || body);
      setSendError(`Gönderilemedi: ${errorText(e)}`);
      setSending(null);
      return;
    }
    // Süren bir yoklama varsa bitmesini bekle, sonra yeni mesajı çek.
    for (let i = 0; i < 20 && busy.current; i++) await new Promise((r) => setTimeout(r, 250));
    await poll();
    setSending(null);
  };

  if (!me) return <LoginPrompt navigation={navigation} text={`${userName ?? 'Bu üye'} ile sohbet etmek için giriş yap.`} />;

  const bubble = (key: string, mine: boolean, content: React.ReactNode, footer: string, onDelete?: () => void) => (
    <View
      key={key}
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        maxWidth: '84%',
        backgroundColor: mine ? c.button : c.card,
        borderRadius: 16,
        borderBottomRightRadius: mine ? 4 : 16,
        borderBottomLeftRadius: mine ? 16 : 4,
        paddingHorizontal: 13,
        paddingVertical: 9,
        marginHorizontal: 12,
        marginVertical: 4,
        gap: 4,
      }}
    >
      {content}
      <View style={{ flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', gap: 10 }}>
        <Text style={{ color: mine ? '#DCE7F2' : c.muted, fontSize: 11 }}>{footer}</Text>
        {onDelete && (
          <Pressable accessibilityRole="button" accessibilityLabel="Mesajı sil" hitSlop={10} onPress={onDelete}>
            <Ionicons name="trash-outline" size={13} color={mine ? '#DCE7F2' : c.muted} />
          </Pressable>
        )}
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior="padding" keyboardVerticalOffset={headerHeight}>
      {list.length || sending ? (
        <FlatList
          inverted
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingVertical: 8 }}
          data={list}
          keyExtractor={(m) => String(m.id)}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) =>
            bubble(
              String(item.id),
              item.mine,
              <MessageBody
                message={item}
                color={item.mine ? c.onButton : undefined}
                linkColor={item.mine ? '#DCE7F2' : undefined}
              />,
              formatDate(item.date),
              () => setDeleting(item),
            )
          }
          ListHeaderComponent={
            sending
              ? bubble(
                  'sending',
                  true,
                  <Html html={richToHtml(sending)} color={c.onButton} linkColor="#DCE7F2" />,
                  'Gönderiliyor',
                )
              : undefined
          }
          ListFooterComponent={
            more && list.length ? (
              <View style={{ padding: 12, alignItems: 'center' }}>
                {loadingOlder ? <Loader size={32} /> : <Button quiet title="Daha eski mesajlar" onPress={older} />}
              </View>
            ) : undefined
          }
        />
      ) : (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Status loading={!loaded} error={error} empty={`${userName ?? 'Bu üye'} ile ilk mesajını yaz.`} onRetry={poll} />
        </View>
      )}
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
        {deleting && (
          <ConfirmBox
            key={deleting === 'all' ? 'all' : deleting.id}
            question={
              deleting === 'all'
                ? 'Bu sohbetteki bütün mesajlar silinsin mi? Geri alınamaz.'
                : 'Bu mesaj silinsin mi? Geri alınamaz.'
            }
            action="Sil"
            onClose={() => setDeleting(null)}
            onConfirm={remove}
          />
        )}
        {(sendError || (error && list.length > 0)) && <Text style={{ color: c.danger }}>{sendError ?? error}</Text>}
        {!!userName && rich.toolbar}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <TextInput
            {...rich.inputProps}
            onChangeText={setText}
            multiline
            editable={!!userName}
            placeholder={userName ? 'Mesaj yaz' : 'Bu üyeye mesaj gönderilemez'}
            placeholderTextColor={c.muted}
            style={{
              flex: 1,
              minHeight: 44,
              maxHeight: 130,
              color: c.text,
              backgroundColor: c.raised,
              borderRadius: 22,
              paddingHorizontal: 16,
              paddingVertical: 11,
              fontSize: 15,
            }}
          >
            {rich.styled}
          </TextInput>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gönder"
            onPress={submit}
            // İlk yükleme bitmeden gönderme: yanıt yanlışlıkla yeni konuşma olarak gider.
            disabled={!text.trim() || !!sending || !loaded}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: c.button,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: !text.trim() || sending || !loaded ? 0.45 : 1,
            }}
          >
            <Ionicons name="send" size={19} color={c.onButton} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export function OnlineScreen({ navigation }: any) {
  const { c } = useTheme();
  const { me, online, onlineError, onlineLoaded, refreshOnline } = useSession();
  const [query, setQuery] = useState('');
  const q = query.trim().toLocaleLowerCase('tr-TR');
  const users = online.filter((u) => !q || u.userName.toLocaleLowerCase('tr-TR').includes(q));
  const listRef = useRef<FlatList<any>>(null);
  useTabRefresh(refreshOnline, listRef);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={`${online.length} online üye içinde ara`}
        placeholderTextColor={c.muted}
        style={{
          margin: 10,
          minHeight: 44,
          color: c.text,
          backgroundColor: c.card,
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: 10,
          paddingHorizontal: 14,
          fontSize: 15,
        }}
      />
      <FlatList
        ref={listRef}
        style={{ flex: 1 }}
        data={users}
        keyExtractor={(u) => String(u.memberId)}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={false} onRefresh={refreshOnline} tintColor={c.accent} />}
        ListEmptyComponent={
          <Status
            loading={!onlineLoaded}
            error={onlineError}
            empty={q ? 'Bu isimde online üye yok.' : 'Şu an online üye görünmüyor.'}
            onRetry={refreshOnline}
          />
        }
        renderItem={({ item }) => {
          const self = item.memberId === me?.memberId;
          return (
            <Row
              onPress={() =>
                self
                  ? navigation.push('Member', { id: item.memberId })
                  : navigation.push('Chat', { memberId: item.memberId, userName: item.userName })
              }
            >
              <AvatarLink id={item.memberId} name={item.userName} online />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{item.userName}</Text>
                <Text style={{ color: c.muted, fontSize: 13 }}>
                  {item.lastActivity} önce{item.device ? ` · ${item.device}` : ''}
                </Text>
              </View>
              {!self && <Ionicons name="chatbubble-ellipses-outline" size={22} color={c.accent} />}
            </Row>
          );
        }}
      />
    </View>
  );
}
