import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { api, errorText, SITE, TopicDetails } from '../api';
import { Stat } from '../cards';
import { useTheme } from '../theme';
import { Button, ConfirmBox, Field, Row, Status, useLoad } from '../ui';

type IconName = keyof typeof Ionicons.glyphMap;
type Item = { icon: IconName; label: string; path: string };

// Bu bölümlerin JSON ucu yok; sitenin kendi yönetim sayfası aynı oturumla uygulama içinde açılır.
// Kimin hangi sayfayı kullanabileceğine her zaman site karar verir.
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'Üyeler',
    items: [
      { icon: 'ban-outline', label: 'Banlı üyeler', path: '/Account/Banned' },
      { icon: 'people-outline', label: 'Üye yönetimi', path: '/Mgmt/UserMgmt' },
      { icon: 'key-outline', label: 'Yetkiler', path: '/Account/Perms' },
      { icon: 'ribbon-outline', label: 'Moderatörlük ve haklar', path: '/Account/Entitlements' },
      { icon: 'mail-unread-outline', label: 'Doğrulanmamış üyeler', path: '/Mgmt/Unverified' },
      { icon: 'copy-outline', label: 'Çift üyelikler', path: '/Mgmt/DuplicateMember' },
      { icon: 'medal-outline', label: 'Madalya yönetimi', path: '/Madals' },
    ],
  },
  {
    title: 'Forum',
    items: [
      { icon: 'flag-outline', label: 'Şikâyetler', path: '/Mgmt/Complaints' },
      { icon: 'trash-outline', label: 'Silinen konular', path: '/Forum/DeleteFolderLog' },
      { icon: 'albums-outline', label: 'Kategori ekle', path: '/Forum/AddCategory' },
      { icon: 'folder-open-outline', label: 'Bölüm ekle', path: '/Forum/AddTopFolder' },
    ],
  },
  {
    title: 'İçerik',
    items: [
      { icon: 'create-outline', label: 'Site içeriği', path: '/Mgmt/Content' },
      { icon: 'document-attach-outline', label: 'Haber / döküman ekle', path: '/DocAdd' },
      { icon: 'stats-chart-outline', label: 'Anket ekle', path: '/Mgmt/Surveys/Add' },
      { icon: 'chatbox-ellipses-outline', label: 'Msys', path: '/Mgmt/Msys' },
    ],
  },
  {
    title: 'Sistem',
    items: [
      { icon: 'construct-outline', label: 'Yönetim ana sayfası', path: '/Mgmt' },
      { icon: 'globe-outline', label: 'Whois', path: '/Mgmt/Whois' },
      { icon: 'list-outline', label: 'Değişiklik günlüğü', path: '/Mgmt/ChangeLog' },
      { icon: 'analytics-outline', label: 'İstatistikler', path: '/tbtanalytics' },
      { icon: 'send-outline', label: 'E-posta testi', path: '/Mgmt/MailTest' },
      { icon: 'cloud-upload-outline', label: 'Dosya taşıma', path: '/Mgmt/MigrateFiles' },
      { icon: 'finger-print-outline', label: 'Kimlik bilgim', path: '/Mgmt/MyIdentity' },
    ],
  },
];

function SiteRows({ items }: { items: Item[] }) {
  const { c } = useTheme();
  const navigation = useNavigation<any>();
  return (
    <>
      {items.map((i) => (
        <Row key={i.path} onPress={() => navigation.push('Site', { path: i.path, title: i.label })}>
          <Ionicons name={i.icon} size={21} color={c.accent} />
          <Text style={{ color: c.text, fontSize: 16, flex: 1 }}>{i.label}</Text>
          <Ionicons name="chevron-forward" size={20} color={c.muted} />
        </Row>
      ))}
    </>
  );
}

function GroupTitle({ title }: { title: string }) {
  const { c } = useTheme();
  return (
    <Text accessibilityRole="header" style={{ color: c.muted, fontSize: 14, fontWeight: '700', padding: 16, paddingBottom: 8 }}>
      {title}
    </Text>
  );
}

export function ManageScreen() {
  const { c } = useTheme();
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 30 }}>
      {GROUPS.map((g) => (
        <View key={g.title}>
          <GroupTitle title={g.title} />
          <SiteRows items={g.items} />
        </View>
      ))}
    </ScrollView>
  );
}

/** Üye profilinde yetkiliye görünen işlemler. */
export function MemberManage({ memberId, userName }: { memberId: number; userName: string }) {
  const { c } = useTheme();
  const navigation = useNavigation<any>();
  return (
    <View>
      <GroupTitle title="Yönetim" />
      <Row onPress={() => navigation.push('GiveMedal', { userName })}>
        <Ionicons name="medal-outline" size={21} color={c.accent} />
        <Text style={{ color: c.text, fontSize: 16, flex: 1 }}>Madalya ver</Text>
        <Ionicons name="chevron-forward" size={20} color={c.muted} />
      </Row>
      <SiteRows
        items={[
          { icon: 'ban-outline', label: 'Banla / ban durumu', path: `/Account/Ban?memberId=${memberId}` },
          { icon: 'key-outline', label: 'Yetkileri', path: `/Account/Perms?memberId=${memberId}` },
          {
            icon: 'ribbon-outline',
            label: 'Moderatörlük ve hakları',
            path: `/Account/Entitlements?memberName=${encodeURIComponent(userName)}`,
          },
          { icon: 'medal-outline', label: 'Madalyalarını düzenle', path: `/Madals?MemberId=${memberId}` },
          { icon: 'create-outline', label: 'Profilini düzenle', path: `/Account/EditProfile?memberId=${memberId}` },
          { icon: 'lock-closed-outline', label: 'Şifresini değiştir', path: `/Account/MemberPassword/${memberId}` },
        ]}
      />
    </View>
  );
}

export function GiveMedalScreen({ route, navigation }: any) {
  const { c } = useTheme();
  const { userName } = route.params;
  const { data, error, loading, reload } = useLoad(api.medals, []);
  const [medalId, setMedalId] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const give = async () => {
    if (medalId === null) return;
    setBusy(true);
    setFailed(null);
    try {
      await api.giveMedal(medalId, userName, reason.trim());
      navigation.goBack();
    } catch (e) {
      setFailed(errorText(e));
      setBusy(false);
    }
  };
  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={{ paddingBottom: 30 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <GroupTitle title={`${userName} için madalya seç`} />
      {!data && <Status loading={loading} error={error} onRetry={reload} />}
      {data?.map((m) => (
        <Row key={m.id} onPress={() => setMedalId(m.id)}>
          <Image
            source={{ uri: `${SITE}/img/icon/Madal/${m.bigPicture}` }}
            resizeMode="contain"
            style={{ width: 36, height: 36 }}
          />
          <Text style={{ color: c.text, fontSize: 16, flex: 1 }}>{m.name}</Text>
          <Ionicons
            name={medalId === m.id ? 'radio-button-on' : 'radio-button-off'}
            size={22}
            color={medalId === m.id ? c.accent : c.muted}
          />
        </Row>
      ))}
      <View style={{ padding: 16, gap: 12 }}>
        <Field label="Neden veriliyor?" value={reason} onChangeText={setReason} multiline />
        {failed && <Text style={{ color: c.danger }}>{failed}</Text>}
        <Button
          title={busy ? 'Veriliyor' : 'Madalyayı ver'}
          disabled={busy || medalId === null || !reason.trim()}
          onPress={give}
        />
      </View>
    </ScrollView>
  );
}

/** Konu başlığının altında yetkiliye görünen işlemler. */
export function TopicManage({ topic, reload }: { topic: TopicDetails; reload: () => Promise<void> }) {
  const { c } = useTheme();
  const navigation = useNavigation<any>();
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await job();
      await reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 20, opacity: busy ? 0.5 : 1 }}>
        <Stat
          icon={topic.locked ? 'lock-open-outline' : 'lock-closed-outline'}
          label={topic.locked ? 'Kilidi aç' : 'Kilitle'}
          a11y="Yönetim:"
          onPress={() => run(() => api.lockTopic(topic.id, !topic.locked))}
        />
        <Stat
          icon={topic.staticPost ? 'pin' : 'pin-outline'}
          label={topic.staticPost ? 'Sabitten çıkar' : 'Sabitle'}
          a11y="Yönetim:"
          onPress={() => run(() => api.pinTopic(topic.id, !topic.staticPost))}
        />
        <Stat
          icon="create-outline"
          label="Düzenle"
          a11y="Yönetim: konuyu"
          onPress={() => navigation.push('Site', { path: `/Forum/EditTopic?ForumFolderId=${topic.id}`, title: 'Konuyu düzenle' })}
        />
        <Stat icon="trash-outline" label="Konuyu sil" a11y="Yönetim:" onPress={() => setDeleting(true)} />
      </View>
      {error && <Text style={{ color: c.danger }}>{error}</Text>}
      {deleting && (
        <ConfirmBox
          question="Konu, bütün yanıtlarıyla silinsin mi?"
          action="Sil"
          reason="Silme gerekçesi"
          onClose={() => setDeleting(false)}
          onConfirm={async (reason) => {
            await api.deleteTopic(topic.id, reason);
            navigation.goBack();
          }}
        />
      )}
    </View>
  );
}
