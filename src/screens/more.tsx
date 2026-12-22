import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { FlatList, Image, Linking, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { absolute, api, ApiError, errorText, formatDate, MemberHit, SITE, timeAgo } from '../api';
import { DocCard, TopicCard } from '../cards';
import { Html, useOpenLink } from '../Html';
import { useSession } from '../session';
import { useTheme } from '../theme';
import { Avatar, Button, Field, LoaderCover, Pager, Row, Segments, Status, useLoad, useToTop } from '../ui';

type Item = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  screen?: string;
  path?: string;
  member?: boolean;
  staff?: boolean;
};

// path: JSON ucu olmayan bölümler; sitenin kendi sayfası uygulama içinde, aynı oturumla açılır.
const ITEMS: Item[] = [
  { icon: 'shield-half-outline', label: 'Yönetim', screen: 'Manage', staff: true },
  { icon: 'notifications-outline', label: 'Bildirimler', screen: 'Notifications', member: true },
  { icon: 'eye-outline', label: 'Takip ettiğim konular', screen: 'Subscriptions', member: true },
  { icon: 'bookmark-outline', label: 'Kaydettiklerim (sonra oku, favoriler, açtıklarım)', screen: 'Saved' },
  { icon: 'search-outline', label: 'Forumda ara', screen: 'Search', member: true },
  { icon: 'create-outline', label: 'Profilimi düzenle', screen: 'EditProfile', member: true },
  { icon: 'download-outline', label: 'Mesajlarımı dışa aktar', screen: 'Export', member: true },
  { icon: 'mail-open-outline', label: 'Davetiyelerim', screen: 'Invitations', member: true },
  { icon: 'settings-outline', label: 'Hesap ayarları', path: '/Account/Settings', member: true },
  { icon: 'person-add-outline', label: 'Üye bul', screen: 'FindMember' },
  { icon: 'pricetags-outline', label: 'Etiketler', screen: 'Tags' },
  { icon: 'medal-outline', label: 'Madalyalar', screen: 'Medals' },
  { icon: 'stats-chart-outline', label: 'Anketler', path: '/Survey' },
  { icon: 'book-outline', label: 'Kurallar', screen: 'Rules' },
  { icon: 'help-circle-outline', label: 'Sık sorulan sorular', screen: 'Faq' },
  { icon: 'information-circle-outline', label: 'Hakkımızda', path: '/Static/About' },
  { icon: 'mail-outline', label: 'İletişim', path: '/Contact' },
  { icon: 'shield-checkmark-outline', label: 'Gizlilik ilkeleri', path: '/Static/GizlilikIlkeleri' },
];

export function MoreList({ navigation }: any) {
  const { c } = useTheme();
  const { me, staff } = useSession();
  return (
    <>
      {ITEMS.filter((i) => (me || !i.member) && (staff || !i.staff)).map((i) => (
        <Row
          key={i.label}
          onPress={() => (i.screen ? navigation.push(i.screen) : navigation.push('Site', { path: i.path, title: i.label }))}
        >
          <Ionicons name={i.icon} size={21} color={c.accent} />
          <Text style={{ color: c.text, fontSize: 16, flex: 1 }}>{i.label}</Text>
          <Ionicons name="chevron-forward" size={20} color={c.muted} />
        </Row>
      ))}
    </>
  );
}

/** Sitenin kendi sayfası; giriş çerezi paylaşıldığı için oturum açıktır. */
export function SiteScreen({ route }: any) {
  const { c } = useTheme();
  const url = SITE + route.params.path;
  if (Platform.OS === 'web') {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 32, gap: 16 }}>
        <Text style={{ color: c.text, textAlign: 'center' }}>Bu bölüm telefonda uygulamanın içinde açılır.</Text>
        <Button title="Tarayıcıda aç" onPress={() => Linking.openURL(url)} />
      </View>
    );
  }
  return (
    <WebView
      source={{ uri: url }}
      sharedCookiesEnabled
      originWhitelist={['https://*']}
      startInLoadingState
      renderLoading={() => <LoaderCover />}
      style={{ flex: 1, backgroundColor: c.bg }}
    />
  );
}

export function NotificationsScreen() {
  const { c } = useTheme();
  const open = useOpenLink();
  const { data, error, loading, reload } = useLoad(api.notifications, []);
  const [read, setRead] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<string | null>(null);
  const unread = (data ?? []).filter((n) => !n.readAtUtc && !read.has(n.notificationId));

  const markAll = async () => {
    setFailed(null);
    try {
      await api.readAllNotifications();
      await reload();
    } catch (e) {
      setFailed(errorText(e));
    }
  };

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      data={data ?? []}
      keyExtractor={(n) => n.notificationId}
      refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} tintColor={c.accent} />}
      ListHeaderComponent={
        <>
          {failed && <Text style={{ color: c.danger, padding: 14 }}>{failed}</Text>}
          {unread.length > 0 && (
            <View style={{ padding: 12 }}>
              <Button quiet title="Tümünü okundu yap" onPress={markAll} />
            </View>
          )}
        </>
      }
      ListEmptyComponent={<Status loading={loading} error={error} empty="Bildirimin yok." onRetry={reload} />}
      renderItem={({ item }) => {
        const isNew = unread.includes(item);
        return (
          <Row
            onPress={() => {
              if (isNew) {
                setRead((r) => new Set(r).add(item.notificationId));
                api.readNotification(item.notificationId).catch(() => {});
              }
              if (item.actionUrl) open(absolute(item.actionUrl));
            }}
          >
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: isNew ? c.accent : 'transparent' }} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: isNew ? '700' : '500' }}>{item.title}</Text>
              {!!item.body && <Text style={{ color: c.muted, lineHeight: 20 }}>{item.body}</Text>}
              <Text style={{ color: c.muted, fontSize: 12 }}>{timeAgo(item.createdAtUtc, true)}</Text>
            </View>
          </Row>
        );
      }}
    />
  );
}

export function SubscriptionsScreen({ navigation }: any) {
  const { c } = useTheme();
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useLoad(() => api.subscriptions(page), [page]);
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      data={data?.items ?? []}
      keyExtractor={(t) => String(t.topicId)}
      ListEmptyComponent={<Status loading={loading} error={error} empty="Takip ettiğin konu yok." onRetry={reload} />}
      renderItem={({ item }) => (
        <Row onPress={() => navigation.push('Topic', { id: item.topicId })}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{item.topic}</Text>
            <Text style={{ color: c.muted, fontSize: 12 }}>Takip: {formatDate(item.registeredAt)}</Text>
          </View>
        </Row>
      )}
      ListHeaderComponent={data ? <Pager page={page} total={data.totalPages} onChange={setPage} /> : undefined}
      ListFooterComponent={data ? <Pager page={page} total={data.totalPages} onChange={setPage} /> : undefined}
    />
  );
}

export function TagsScreen({ navigation }: any) {
  const { c } = useTheme();
  const { data, error, loading, reload } = useLoad(api.popularTags, [], 'tags');
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 14 }}>
      {!data && <Status loading={loading} error={error} onRetry={reload} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {data?.map((t) => (
          <TagChip key={t.id} name={t.name} count={t.matchCount} onPress={() => navigation.push('Tag', { name: t.name })} />
        ))}
      </View>
    </ScrollView>
  );
}

export function TagChip({ name, count, onPress }: { name: string; count?: number; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: 6,
        alignItems: 'center',
        minHeight: 36,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: pressed ? c.raised : c.card,
      })}
    >
      <Text style={{ color: c.text, fontWeight: '600' }}>{name}</Text>
      {count !== undefined && <Text style={{ color: c.muted, fontSize: 12 }}>{count}</Text>}
    </Pressable>
  );
}

type TagKind = 'topic' | 'document' | 'member';

export function TagScreen({ route, navigation }: any) {
  const { c } = useTheme();
  const { onlineIds } = useSession();
  const { name } = route.params;
  const [kind, setKind] = useState<TagKind>('topic');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useLoad(() => api.tag(name, kind, page), [name, kind, page]);
  // Sayılar sekme değişip yeni liste yüklenirken kaybolmasın.
  const [counts, setCounts] = useState<Record<TagKind, number> | null>(null);
  useEffect(() => {
    if (data)
      setCounts({ topic: data.topics.totalCount, document: data.documents.totalCount, member: data.memberPage.totalCount });
  }, [data]);
  const toTop = useToTop();
  const list = data && { topic: data.topics, document: data.documents, member: data.memberPage }[kind];
  const label = (text: string, k: TagKind) => (counts ? `${text} (${counts[k]})` : text);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Segments<TagKind>
        value={kind}
        onChange={(k) => {
          setKind(k);
          setPage(1);
        }}
        options={[
          { value: 'topic', label: label('Konular', 'topic') },
          { value: 'document', label: label('Yazılar', 'document') },
          { value: 'member', label: label('Üyeler', 'member') },
        ]}
      />
      <View style={{ flex: 1 }}>
        <FlatList<any>
          {...toTop.list}
          style={{ flex: 1 }}
          data={list?.items ?? []}
          keyExtractor={(i) => String(i.id ?? i.memberId)}
          initialNumToRender={9}
          windowSize={5}
          ListEmptyComponent={
            <Status
              loading={loading}
              error={error}
              empty={`Bu etikette ${{ topic: 'konu', document: 'yazı', member: 'üye' }[kind]} yok.`}
              onRetry={reload}
            />
          }
          renderItem={({ item }) =>
            kind === 'topic' ? (
              <TopicCard topic={{ ...item, memberId: item.ownerMemberId, userName: item.ownerUserName }} />
            ) : kind === 'document' ? (
              <DocCard doc={item} />
            ) : (
              <Row onPress={() => navigation.push('Member', { id: item.memberId })}>
                <Avatar id={item.memberId} name={item.userName} online={onlineIds.has(item.memberId)} />
                <Text style={{ color: c.text, fontSize: 16, fontWeight: '600', flex: 1 }}>{item.userName}</Text>
              </Row>
            )
          }
          ListHeaderComponent={list ? <Pager page={page} total={list.totalPages} onChange={setPage} /> : undefined}
          ListFooterComponent={list ? <Pager page={page} total={list.totalPages} onChange={setPage} /> : undefined}
        />
        {toTop.button}
      </View>
    </View>
  );
}

const medalImage = (file: string) => ({ uri: `${SITE}/img/icon/Madal/${file}` });

export function MedalsScreen({ navigation }: any) {
  const { c } = useTheme();
  const [tab, setTab] = useState<'medals' | 'history'>('medals');
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Segments
        value={tab}
        onChange={setTab}
        options={[
          { value: 'medals', label: 'Madalyalar' },
          { value: 'history', label: 'Kimlere verildi' },
        ]}
      />
      {tab === 'medals' ? <MedalList /> : <MedalHistory navigation={navigation} />}
    </View>
  );
}

function MedalList() {
  const { c } = useTheme();
  const { data, error, loading, reload } = useLoad(api.medals, []);
  return (
    <FlatList
      style={{ flex: 1 }}
      data={data ?? []}
      keyExtractor={(m) => String(m.id)}
      ListEmptyComponent={<Status loading={loading} error={error} empty="Madalya yok." onRetry={reload} />}
      renderItem={({ item }) => (
        <Row>
          <Image source={medalImage(item.bigPicture)} resizeMode="contain" style={{ width: 52, height: 52 }} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{item.name}</Text>
            <Text style={{ color: c.muted, lineHeight: 20 }}>{item.description}</Text>
          </View>
        </Row>
      )}
    />
  );
}

function MedalHistory({ navigation }: any) {
  const { c } = useTheme();
  const { data, error, loading, reload } = useLoad(api.medalHistory, []);
  const toTop = useToTop();
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        {...toTop.list}
        style={{ flex: 1 }}
        data={data ?? []}
        keyExtractor={(m) => String(m.historyId)}
        ListEmptyComponent={<Status loading={loading} error={error} empty="Henüz madalya verilmemiş." onRetry={reload} />}
        renderItem={({ item }) => (
          <Row onPress={() => navigation.push('Member', { id: item.memberId })}>
            <Avatar id={item.memberId} name={item.userName} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{item.userName}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Image source={medalImage(item.smallPicture)} resizeMode="contain" style={{ width: 18, height: 18 }} />
                <Text style={{ color: c.accent, fontSize: 13, flex: 1 }}>
                  {item.medalName} · {formatDate(item.postDate).split(' ')[0]}
                </Text>
              </View>
              {!!item.reason && <Text style={{ color: c.muted, fontSize: 13, lineHeight: 19 }}>{item.reason}</Text>}
            </View>
          </Row>
        )}
      />
      {toTop.button}
    </View>
  );
}

export function FaqScreen() {
  const { c } = useTheme();
  const { data, error, loading, reload } = useLoad(api.faq, []);
  const [openId, setOpenId] = useState<number | null>(null);
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      data={data ?? []}
      extraData={openId}
      keyExtractor={(f) => String(f.id)}
      ListEmptyComponent={<Status loading={loading} error={error} empty="Soru yok." onRetry={reload} />}
      renderItem={({ item }) => (
        <View>
          <Row onPress={() => setOpenId(openId === item.id ? null : item.id)}>
            <Text style={{ color: c.text, fontSize: 15, fontWeight: '600', flex: 1, lineHeight: 21 }}>{item.question}</Text>
            <Ionicons name={openId === item.id ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted} />
          </Row>
          {openId === item.id && (
            <View style={{ padding: 16, backgroundColor: c.raised }}>
              <Html html={item.answer} />
            </View>
          )}
        </View>
      )}
    />
  );
}

/** Yazdıkça üye önerir. Site bu aramayı yalnızca giriş yapana açar ve en az iki harf ister. */
export function useMemberSearch(query: string) {
  const { me } = useSession();
  const q = query.trim();
  const enabled = !!me && q.length >= 2;
  const [result, setResult] = useState<{ q: string; members: MemberHit[]; error: string | null } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const timer = setTimeout(() => {
      api.searchMembers(q).then(
        (members) => alive && setResult({ q, members, error: null }),
        (e) => alive && setResult({ q, members: [], error: errorText(e) }),
      );
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q, enabled]);
  // Yeni sonuç gelene kadar eskiler kalır; liste her harfte boşalıp dolmaz.
  return {
    enabled,
    loading: enabled && result?.q !== q,
    members: enabled ? (result?.members ?? []) : [],
    error: result?.error ?? null,
  };
}

export function MemberHitRow({ member, onPress }: { member: MemberHit; onPress: () => void }) {
  const { c } = useTheme();
  const { onlineIds } = useSession();
  return (
    <Row onPress={onPress}>
      <Avatar id={member.memberId} name={member.userName} online={onlineIds.has(member.memberId)} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{member.userName}</Text>
        {!!member.noun && <Text style={{ color: c.muted, fontSize: 13 }}>{member.noun}</Text>}
      </View>
    </Row>
  );
}

export function FindMemberScreen({ navigation }: any) {
  const { c } = useTheme();
  const { me } = useSession();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hits = useMemberSearch(name);
  const search = async () => {
    const q = name.trim();
    if (!q || busy) return;
    setBusy(true);
    setError(null);
    try {
      const m = await api.memberByName(q);
      navigation.push('Member', { id: m.memberId });
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? `"${q}" adında üye yok. Adı tam yazmalısın.` : errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ padding: 16, gap: 12 }}>
        <Field
          value={name}
          onChangeText={setName}
          onSubmitEditing={search}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          placeholder={me ? 'Kullanıcı adı (en az 2 harf)' : 'Kullanıcı adının tamamı'}
        />
        {error && <Text style={{ color: c.danger }}>{error}</Text>}
        {!me && <Button title={busy ? 'Aranıyor' : 'Profili aç'} disabled={busy || !name.trim()} onPress={search} />}
      </View>
      {hits.enabled && (
        <FlatList
          style={{ flex: 1 }}
          data={hits.members}
          keyExtractor={(m) => String(m.memberId)}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Status loading={hits.loading} error={hits.error} empty="Bu harflerle üye bulunamadı." />}
          renderItem={({ item }) => (
            <MemberHitRow member={item} onPress={() => navigation.push('Member', { id: item.memberId })} />
          )}
        />
      )}
    </View>
  );
}
