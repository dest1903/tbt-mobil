import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { api, errorText, formatDate, Invitation, Profile } from '../api';
import { useSession } from '../session';
import { useTheme } from '../theme';
import { AvatarLink, Button, ConfirmBox, Field, Row, Segments, Status, useLoad } from '../ui';

const toDay = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');

/** "05.03.1990" → "1990-03-05T00:00:00"; geçersiz tarihte null. */
function fromDay(text: string) {
  const m = text.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!m) return null;
  const [d, mo, y] = m.slice(1).map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d || y < 1900 || date.getTime() > Date.now()) return null;
  return `${date.toISOString().slice(0, 10)}T00:00:00`;
}

export function EditProfileScreen({ navigation }: any) {
  const { c } = useTheme();
  const { data, error, loading, reload } = useLoad(api.profile, []);
  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {data ? (
        <ProfileForm initial={data} navigation={navigation} />
      ) : (
        <Status loading={loading} error={error} onRetry={reload} />
      )}
    </ScrollView>
  );
}

function ProfileForm({ initial, navigation }: { initial: Profile; navigation: any }) {
  const { c } = useTheme();
  const [form, setForm] = useState(initial);
  const [birth, setBirth] = useState(toDay(initial.birthDate));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const set = (patch: Partial<Profile>) => setForm((f) => ({ ...f, ...patch }));

  const tagsOf = async () => (await api.memberPage(initial.userName)).tags;
  const save = async () => {
    const birthDate = birth === toDay(initial.birthDate) ? initial.birthDate : fromDay(birth);
    if (!birthDate) return setNotice('Doğum tarihini gün.ay.yıl olarak yaz. Örnek: 05.03.1990');
    if (!form.firstName.trim() || !form.lastName.trim()) return setNotice('Ad ve soyad boş olamaz.');
    setBusy(true);
    setNotice(null);
    try {
      // API uzmanlık etiketlerini okurken vermiyor; kayıtta kaybolurlarsa üye bilsin.
      const before = await tagsOf().catch(() => []);
      await api.saveProfile({ ...form, birthDate });
      const after = before.length ? await tagsOf().catch(() => before) : before;
      if (after.length < before.length) {
        setNotice(`Kaydedildi, ama site uzmanlık etiketlerini sildi. Siteden yeniden ekle: ${before.join(', ')}`);
        return;
      }
      navigation.goBack();
    } catch (e) {
      setNotice(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Field label="Ad" value={form.firstName} onChangeText={(firstName) => set({ firstName })} />
      <Field label="Soyad" value={form.lastName} onChangeText={(lastName) => set({ lastName })} />
      <Field
        label="Doğum tarihi (gün.ay.yıl)"
        value={birth}
        onChangeText={setBirth}
        keyboardType="numbers-and-punctuation"
        placeholder="05.03.1990"
      />
      <Field
        label="Telefon"
        value={form.phone ?? ''}
        onChangeText={(phone) => set({ phone: phone || null })}
        keyboardType="phone-pad"
      />
      <View>
        <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>Cinsiyet</Text>
        <View style={{ marginHorizontal: -10 }}>
          {/* Adlar sitenin profilde gösterdiği adlardır. */}
          <Segments
            value={Number(form.sex)}
            onChange={(sex) => set({ sex })}
            options={[
              { value: 1, label: 'Erkek' },
              { value: 2, label: 'Dişi' },
              { value: 3, label: 'Homo' },
            ]}
          />
        </View>
      </View>
      <Field
        label="Hakkında"
        value={form.info ?? ''}
        onChangeText={(info) => set({ info: info || null })}
        multiline
        style={{ minHeight: 110 }}
      />
      <Field
        label="İmza"
        value={form.signature ?? ''}
        onChangeText={(signature) => set({ signature: signature || null })}
        multiline
        style={{ minHeight: 70 }}
      />
      {notice && <Text style={{ color: c.danger, lineHeight: 20 }}>{notice}</Text>}
      <Button title={busy ? 'Kaydediliyor' : 'Kaydet'} disabled={busy} onPress={save} />
    </>
  );
}

function inviteState(i: Invitation) {
  if (i.acceptedUtc) return `Kabul edildi${i.acceptedUserName ? `: ${i.acceptedUserName}` : ''}`;
  if (i.revokedUtc) return 'İptal edildi';
  if (new Date(i.expiresUtc.slice(0, 19) + 'Z').getTime() < Date.now()) return 'Süresi doldu';
  return null;
}

export function InvitationsScreen() {
  const { c } = useTheme();
  const { onlineIds } = useSession();
  const { data, error, loading, reload } = useLoad(api.invitations, []);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad: boolean } | null>(null);
  const [revoking, setRevoking] = useState<number | null>(null);

  const send = async () => {
    const to = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(to)) return setNotice({ text: 'Geçerli bir e-posta yaz.', bad: true });
    setBusy(true);
    setNotice(null);
    try {
      await api.invite(to);
      setEmail('');
      setNotice({ text: `Davetiye gönderildi: ${to}`, bad: false });
      await reload();
    } catch (e) {
      setNotice({ text: errorText(e), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const title = (text: string) => (
    <Text accessibilityRole="header" style={{ color: c.muted, fontSize: 14, fontWeight: '700', padding: 16, paddingBottom: 8 }}>
      {text}
    </Text>
  );
  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Status loading={loading} error={error} onRetry={reload} />
      </View>
    );
  }
  const left = Number(data.availableInvitations);
  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={{ paddingBottom: 30 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={{ padding: 16, gap: 12, backgroundColor: c.card, borderBottomWidth: 1, borderBottomColor: c.border }}>
        <Text style={{ color: c.text, fontSize: 16 }}>{left > 0 ? `${left} davetiye hakkın var.` : 'Davetiye hakkın yok.'}</Text>
        {left > 0 && (
          <>
            <Field
              label="Davet edeceğin kişinin e-postası"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Button title={busy ? 'Gönderiliyor' : 'Davetiye gönder'} disabled={busy || !email.trim()} onPress={send} />
          </>
        )}
        {notice && <Text style={{ color: notice.bad ? c.danger : c.online }}>{notice.text}</Text>}
      </View>

      {data.invitations.length > 0 && title('Gönderdiklerim')}
      {data.invitations.map((i) => {
        const state = inviteState(i);
        return (
          <View key={i.id}>
            <Row>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: c.text, fontSize: 15, fontWeight: '600' }}>{i.invitedEmail}</Text>
                <Text style={{ color: c.muted, fontSize: 13 }}>
                  {state ?? `Bekliyor · son gün ${formatDate(i.expiresUtc, true)}`}
                </Text>
              </View>
              {!state && <Button quiet title="İptal et" onPress={() => setRevoking(i.id)} />}
            </Row>
            {revoking === i.id && (
              <View style={{ padding: 12 }}>
                <ConfirmBox
                  question={`${i.invitedEmail} adresine giden davetiye iptal edilsin mi?`}
                  action="Davetiyeyi iptal et"
                  onClose={() => setRevoking(null)}
                  onConfirm={async () => {
                    await api.revokeInvitation(i.id);
                    setRevoking(null);
                    await reload();
                  }}
                />
              </View>
            )}
          </View>
        );
      })}

      {data.sponsoredMembers.length > 0 && title('Kefil olduğum üyeler')}
      {data.sponsoredMembers.map((m) => (
        <Row key={m.memberId}>
          <AvatarLink id={m.memberId} name={m.userName} online={onlineIds.has(m.memberId)} />
          <Text style={{ color: c.text, fontSize: 16, fontWeight: '600', flex: 1 }}>{m.userName}</Text>
        </Row>
      ))}
    </ScrollView>
  );
}
