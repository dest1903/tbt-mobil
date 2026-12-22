import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Image, Linking, Platform, RefreshControl, ScrollView, Switch, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { alertsEnabled, disableAlerts, enableAlerts } from '../alerts';
import { absolute, api, errorText, formatDate, MemberPage, MemberTopic, sinceText, SITE } from '../api';
import { Html, RemoteImage } from '../Html';
import { LockSwitch } from '../lock';
import { useSession } from '../session';
import { ThemeMode, useTheme } from '../theme';
import { MemberManage } from './manage';
import { MoreList } from './more';
import { Avatar, Button, LoaderCover, Row, Segments, Status, useLoad, useTabRefresh, useToTop } from '../ui';

/** Yeni mesaj ve yanıtlar için telefon bildirimi. */
function AlertSwitch() {
  const { c } = useTheme();
  const focused = useIsFocused();
  const [on, setOn] = useState(false);
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    if (focused)
      alertsEnabled().then(
        (v) => setOn(!!v),
        () => {},
      );
  }, [focused]);
  const change = async (next: boolean) => {
    setOn(next);
    setDenied(false);
    try {
      if (!next) return await disableAlerts();
      const granted = await enableAlerts();
      setOn(granted);
      setDenied(!granted);
    } catch {
      setOn(!next);
    }
  };
  return (
    <Row>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: c.text, fontSize: 16 }}>Telefon bildirimi</Text>
        <Text style={{ color: denied ? c.danger : c.muted, fontSize: 13, lineHeight: 18 }}>
          {denied
            ? 'İzin kapalı. Telefonun ayarlarından TBT Mobil bildirimlerine izin ver.'
            : 'Yeni mesaj ve yanıtlar. Uygulama kapalıyken 15 dakika ya da daha geç gelebilir.'}
        </Text>
      </View>
      <Switch
        accessibilityLabel="Telefon bildirimi"
        value={on}
        onValueChange={change}
        trackColor={{ true: c.button, false: c.border }}
        thumbColor={c.onButton}
      />
    </Row>
  );
}

export function ProfileScreen({ navigation }: any) {
  const { c, mode, setMode } = useTheme();
  const { me, ready, logout, refresh } = useSession();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useTabRefresh(refresh, scroll);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signOut = async () => {
    setBusy(true);
    setError(null);
    try {
      await logout();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const label = {
    color: c.muted,
    fontSize: 14,
    fontWeight: '700' as const,
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 4,
  };
  return (
    <ScrollView ref={scroll} style={{ backgroundColor: c.bg }}>
      {!ready ? (
        <Status loading />
      ) : me?.memberId ? (
        <Row onPress={() => navigation.push('Member', { id: me.memberId })}>
          <Avatar id={me.memberId} name={me.tahribatUserName ?? '?'} size={56} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{me.tahribatUserName}</Text>
            <Text style={{ color: c.muted }}>Profilini gör</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={c.muted} />
        </Row>
      ) : (
        <View style={{ backgroundColor: c.card, padding: 20, gap: 14 }}>
          <Text style={{ color: c.text, fontSize: 16, lineHeight: 23 }}>
            {me
              ? 'Hesabın henüz bir Tahribat üyeliğine bağlı değil. Üyeliğini sitede tamamla.'
              : 'Giriş yapınca konulara yanıt yazabilir ve üyelerle mesajlaşabilirsin.'}
          </Text>
          {me ? (
            <Button
              title="Üyeliği sitede tamamla"
              onPress={() => Linking.openURL(`${SITE}/Account/Membership`).catch(() => {})}
            />
          ) : (
            <Button title="Giriş yap" onPress={() => navigation.navigate('Login')} />
          )}
        </View>
      )}

      <Text style={label}>Görünüm</Text>
      <Segments<ThemeMode>
        value={mode}
        onChange={setMode}
        options={[
          { value: 'dark', label: 'Koyu' },
          { value: 'dim', label: 'Loş' },
          { value: 'light', label: 'Açık' },
          { value: 'system', label: 'Sistem' },
        ]}
      />

      {me && Platform.OS !== 'web' && (
        <>
          <Text style={{ ...label, paddingBottom: 10 }}>Bildirim</Text>
          <AlertSwitch />
        </>
      )}

      {Platform.OS !== 'web' && (
        <>
          <Text style={{ ...label, paddingBottom: 10 }}>Güvenlik</Text>
          <LockSwitch />
        </>
      )}

      <Text style={{ ...label, paddingBottom: 10 }}>Site</Text>
      <MoreList navigation={navigation} />
      {me && (
        <View style={{ padding: 16, gap: 10 }}>
          {error && <Text style={{ color: c.danger }}>{error}</Text>}
          <Button quiet title={busy ? 'Çıkış yapılıyor' : 'Çıkış yap'} disabled={busy} onPress={signOut} />
        </View>
      )}
    </ScrollView>
  );
}

function TopicList({ title, topics, navigation }: { title: string; topics: MemberTopic[]; navigation: any }) {
  const { c } = useTheme();
  if (!topics.length) return null;
  return (
    <View>
      <Text accessibilityRole="header" style={{ color: c.muted, fontSize: 14, fontWeight: '700', padding: 16, paddingBottom: 8 }}>
        {title}
      </Text>
      {topics.map((t) => (
        <Row key={t.id} onPress={() => navigation.push('Topic', { id: t.id })}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: c.text, fontSize: 15, fontWeight: '600' }}>{t.topic}</Text>
            <Text style={{ color: c.muted, fontSize: 12 }}>{t.date}</Text>
          </View>
        </Row>
      ))}
    </View>
  );
}

export function MemberScreen({ route, navigation }: any) {
  const { c } = useTheme();
  const { me, staff, onlineIds } = useSession();
  const { id, userName: name } = route.params;
  const { data, error, loading, reload } = useLoad(() => (id ? api.member(id) : api.memberByName(name)), [id, name]);
  const [page, setPage] = useState<MemberPage | null>(null);
  const userName = data?.userName;
  useEffect(() => {
    if (!userName) return;
    let alive = true;
    // Ayrıntılar gelmezse profil temel bilgilerle yetinir.
    api.memberPage(userName).then(
      (p) => alive && setPage(p),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [userName]);

  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Status loading={loading} error={error} onRetry={reload} />
      </View>
    );
  }
  const online = onlineIds.has(data.memberId);
  const facts = page?.facts.length
    ? // Sayfadaki saat sunucu saatidir; API değeri telefon saatine çevrilir.
      page.facts.map((f) => (f.name.startsWith('Son giriş') ? { ...f, value: formatDate(data.lastLoginDate) || f.value } : f))
    : [
        { name: 'Kayıt', value: formatDate(data.membershipStarted).slice(0, 10) },
        { name: 'Son giriş', value: formatDate(data.lastLoginDate) },
        { name: 'Login sayısı', value: data.loginCount.toLocaleString('tr-TR') },
      ].filter((f) => f.value);
  const section = { backgroundColor: c.card, padding: 16, gap: 10, borderBottomWidth: 1, borderBottomColor: c.border };
  const heading = { color: c.muted, fontSize: 14, fontWeight: '700' as const };
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={{ ...section, padding: 20, gap: 16 }}>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <Avatar id={data.memberId} name={data.userName} size={84} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: c.text, fontSize: 22, fontWeight: '700' }}>{data.userName}</Text>
            {!!page?.title && <Text style={{ color: c.accent, fontSize: 14, fontWeight: '600' }}>{page.title}</Text>}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: online ? c.online : c.muted }} />
              <Text style={{ color: online ? c.online : c.muted, flexShrink: 1 }}>
                {online
                  ? 'Online'
                  : data.lastLoginDate
                    ? `${sinceText(data.lastLoginDate)} çevrimdışı`
                    : 'Çevrimdışı'}
              </Text>
            </View>
            {!online && !!data.lastLoginDate && (
              <Text style={{ color: c.muted, fontSize: 12 }}>Son görülme: {formatDate(data.lastLoginDate, false, true)}</Text>
            )}
          </View>
        </View>
        {data.memberId !== me?.memberId && (
          <Button
            title="Sohbet et"
            onPress={() => navigation.push('Chat', { memberId: data.memberId, userName: data.userName })}
          />
        )}
        {!!page?.photo && <RemoteImage wide src={absolute(page.photo)} label={`${data.userName} profil resmini büyüt`} />}
      </View>

      <Row onPress={() => navigation.push('FamilyTree', { userName: data.userName })}>
        <Ionicons name="git-network-outline" size={22} color={c.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: c.text, fontSize: 16 }}>Soy ağacı</Text>
          {!!page && (
            <Text style={{ color: c.muted, fontSize: 13 }}>
              Kefili: {page.facts.find((f) => f.name === 'Kefili')?.value ?? 'Yok'}
              {page.sponsored.length > 0 ? ` · ${page.sponsored.length} üyeye kefil` : ''}
            </Text>
          )}
        </View>
        <Ionicons name="chevron-forward" size={20} color={c.muted} />
      </Row>

      {staff && data.memberId !== me?.memberId && <MemberManage memberId={data.memberId} userName={data.userName} />}

      {!!page?.medals.length && (
        <View style={section}>
          <Text style={heading}>Madalyalar</Text>
          {page.medals.map((m, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Image source={{ uri: m.image }} resizeMode="contain" style={{ width: 24, height: 24 }} />
              <Text style={{ color: c.text, flex: 1 }}>{m.name}</Text>
            </View>
          ))}
        </View>
      )}

      {(!!data.info || !!data.signature) && (
        <View style={section}>
          {!!data.info && (
            <>
              <Text style={heading}>Hakkında</Text>
              <Html html={data.info} />
            </>
          )}
          {!!data.signature && (
            <>
              <Text style={heading}>İmza</Text>
              <Html html={data.signature} />
            </>
          )}
        </View>
      )}

      {!!page?.tags.length && (
        <View style={section}>
          <Text style={heading}>İlgi ve uzmanlık</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {page.tags.map((t) => (
              <Text
                key={t}
                style={{ color: c.text, backgroundColor: c.raised, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 }}
              >
                {t}
              </Text>
            ))}
          </View>
        </View>
      )}

      <View style={section}>
        <Text style={heading}>Üye bilgileri</Text>
        {facts.map((f) => (
          <View key={f.name} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
            <Text style={{ color: c.muted, flexShrink: 1 }}>{f.name}</Text>
            {f.name === 'Kefili' && f.value !== 'Yok' ? (
              <Text
                onPress={() => navigation.push('Member', { userName: f.value })}
                style={{ color: c.accent, fontWeight: '600', textAlign: 'right' }}
              >
                {f.value}
              </Text>
            ) : (
              <Text style={{ color: c.text, flexShrink: 1, textAlign: 'right' }}>{f.value}</Text>
            )}
          </View>
        ))}
      </View>

      {page && <TopicList title="Son açtığı konular" topics={page.opened} navigation={navigation} />}
      {page && <TopicList title="Son yazdığı konular" topics={page.replied} navigation={navigation} />}
    </ScrollView>
  );
}

export function DocumentScreen({ route, navigation }: any) {
  const { c } = useTheme();
  const { id } = route.params;
  const { data, error, loading, reload } = useLoad(() => api.doc(id), [id]);
  const toTop = useToTop();
  useLayoutEffect(() => {
    if (data) navigation.setOptions({ title: data.categoryName });
  }, [data, navigation]);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        {...toTop.list}
        style={{ backgroundColor: c.card }}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} tintColor={c.accent} />}
      >
        {data ? (
          <>
            <Text accessibilityRole="header" style={{ color: c.text, fontSize: 22, lineHeight: 29, fontWeight: '700' }}>
              {data.title}
            </Text>
            <Text style={{ color: c.muted }}>
              <Text
                onPress={() =>
                  navigation.push('Member', data.authorMemberId ? { id: data.authorMemberId } : { userName: data.userName })
                }
                style={{ color: c.accent, fontWeight: '700' }}
              >
                {data.userName}
              </Text>{' '}
              · {formatDate(data.postDate)} · {data.hit} görüntülenme
            </Text>
            <Html html={data.html} size={16} />
            {!!data.sourceLink && /^(https?:|\/)/i.test(data.sourceLink) && (
              <Button quiet title="Kaynağı aç" onPress={() => Linking.openURL(absolute(data.sourceLink!)).catch(() => {})} />
            )}
          </>
        ) : (
          <Status loading={loading} error={error} onRetry={reload} />
        )}
      </ScrollView>
      {toTop.button}
    </View>
  );
}

export function RulesScreen() {
  const { c } = useTheme();
  const { data, error, loading, reload } = useLoad(api.rules, []);
  const toTop = useToTop();
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        {...toTop.list}
        style={{ backgroundColor: c.card }}
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
      >
        {!data && <Status loading={loading} error={error} onRetry={reload} />}
        {data?.map((cat) => (
          <View key={cat.id} style={{ gap: 12 }}>
            <Text accessibilityRole="header" style={{ color: c.text, fontSize: 19, fontWeight: '700', marginTop: 8 }}>
              {cat.name}
            </Text>
            {cat.rules.map((r, i) => (
              <View key={r.id} style={{ flexDirection: 'row', gap: 10 }}>
                <Text style={{ color: c.muted, minWidth: 24, lineHeight: 22 }}>{i + 1}.</Text>
                <View style={{ flex: 1 }}>
                  <Html html={r.html} />
                </View>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
      {toTop.button}
    </View>
  );
}

/** Sitenin kendi giriş sayfası. Şifre uygulamaya hiç uğramaz; oturum çerezi API istekleriyle paylaşılır. */
export function LoginScreen({ navigation }: any) {
  const { c } = useTheme();
  const { refresh } = useSession();
  const checking = useRef(false);
  const [message, setMessage] = useState<string | null>(null);

  const check = async (url: string) => {
    const path = url.match(/^https:\/\/www\.tahribat\.com(\/[^?#]*)/i)?.[1];
    if (!path || /^\/Account\/(Login|ForgotPassword|PasswordReset|Register|Invitation)/i.test(path) || checking.current) return;
    checking.current = true;
    setMessage('Giriş kontrol ediliyor…');
    // iOS çerezleri WebView'den biraz gecikmeyle aktarır; birkaç kez dene.
    for (let i = 0; i < 5; i++) {
      if (await refresh()) {
        navigation.goBack();
        return;
      }
      await new Promise((r) => setTimeout(r, 600));
    }
    checking.current = false;
    setMessage('Oturum açılamadı. Sayfadan tekrar giriş yapmayı dene.');
  };

  if (Platform.OS === 'web') {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Status empty="Giriş yalnızca telefon uygulamasında çalışır." />
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {message && <Text style={{ color: c.text, padding: 12 }}>{message}</Text>}
      <WebView
        source={{ uri: `${SITE}/Account/Login` }}
        sharedCookiesEnabled
        startInLoadingState
        renderLoading={() => <LoaderCover />}
        thirdPartyCookiesEnabled
        // iOS'ta çıkıştan sonra WebView'de kalan eski oturum çerezi geri gelmesin.
        incognito={Platform.OS === 'ios'}
        originWhitelist={['https://*']}
        onLoadEnd={(e) => check(e.nativeEvent.url)}
        style={{ flex: 1 }}
      />
    </View>
  );
}
