import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import { useEffect, useRef, useState } from 'react';
import { AppState, Image, Platform, Pressable, Switch, Text, View } from 'react-native';
import { useTheme } from './theme';
import { Row } from './ui';

// İsteğe bağlı uygulama kilidi: açıksa uygulama açılırken ve bir süre arka planda kaldıktan sonra
// parmak izi, yüz ya da telefonun ekran kilidi sorulur. Varsayılan kapalı.

const KEY = 'app-lock-v1';
/** Bu kadar kısa arka plana gidişlerde (resim seçme, paylaşma) yeniden sorulmaz. */
const GRACE_MS = 30 * 1000;

let enabled: boolean | null = null;
const ready = AsyncStorage.getItem(KEY)
  .then((v) => {
    enabled = v === '1';
  })
  .catch(() => {
    enabled = false;
  });
const listeners = new Set<(on: boolean) => void>();

export async function lockEnabled() {
  await ready;
  return !!enabled;
}

function setEnabled(on: boolean) {
  enabled = on;
  AsyncStorage.setItem(KEY, on ? '1' : '0').catch(() => {});
  listeners.forEach((l) => l(on));
}

/** Kilidi açar; telefonun ekran kilidi (PIN, desen) de kabul edilir ki parmak izi okunmazsa kişi dışarıda kalmasın. */
let authing = false;
async function authenticate() {
  authing = true;
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: 'TBT Mobil kilidini aç',
      cancelLabel: 'Vazgeç',
      disableDeviceFallback: false,
    });
    return r.success;
  } catch {
    return false;
  } finally {
    authing = false;
  }
}

/** Uygulamanın üstünü kilitliyken kapatan perde. Kökte, her şeyin üstünde çizilir. */
export function AppLock() {
  const { c } = useTheme();
  const [locked, setLocked] = useState(false);
  const [checked, setChecked] = useState(false);
  const busy = useRef(false);
  const away = useRef<number | null>(null);

  const unlock = async () => {
    if (busy.current) return;
    busy.current = true;
    const ok = await authenticate();
    busy.current = false;
    if (ok) setLocked(false);
  };

  useEffect(() => {
    if (Platform.OS === 'web') return void setChecked(true);
    lockEnabled().then((on) => {
      setChecked(true);
      if (on) {
        setLocked(true);
        unlock();
      }
    });
    const off = (on: boolean) => !on && setLocked(false);
    listeners.add(off);
    const sub = AppState.addEventListener('change', (s) => {
      // PIN ile açarken telefonun kilit ekranı öne gelir; bu arka plana gidiş sayılmaz.
      if (s === 'background') away.current = busy.current || authing ? null : Date.now();
      else if (s === 'active') {
        const gone = away.current;
        away.current = null;
        if (enabled && gone !== null && Date.now() - gone > GRACE_MS) {
          setLocked(true);
          unlock();
        }
      }
    });
    return () => {
      listeners.delete(off);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ayar okunana kadar içerik bir an bile görünmesin.
  if (checked && !locked) return null;
  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 1000,
        elevation: 1000,
        backgroundColor: c.bg,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 22,
        padding: 32,
      }}
    >
      {checked && (
        <>
          <Image source={require('../assets/emblem.png')} style={{ width: 84, height: 84 }} resizeMode="contain" />
          <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>TBT Mobil kilitli</Text>
          <Pressable
            accessibilityRole="button"
            onPress={unlock}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              paddingHorizontal: 22,
              paddingVertical: 13,
              borderRadius: 24,
              backgroundColor: c.button,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Ionicons name="finger-print" size={22} color={c.onButton} />
            <Text style={{ color: c.onButton, fontSize: 16, fontWeight: '700' }}>Kilidi aç</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

/** Ayarlardaki aç/kapa düğmesi. Açmadan önce bir kez doğrulanır ki kilit gerçekten açılabilsin. */
export function LockSwitch() {
  const { c } = useTheme();
  const [on, setOn] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    lockEnabled().then(setOn);
  }, []);
  const change = async (next: boolean) => {
    setNote(null);
    if (next) {
      const level = await LocalAuthentication.getEnrolledLevelAsync().catch(() => LocalAuthentication.SecurityLevel.NONE);
      if (level === LocalAuthentication.SecurityLevel.NONE) {
        setNote('Telefonda ekran kilidi ya da parmak izi tanımlı değil. Önce telefonun ayarlarından ekle.');
        return;
      }
    }
    // Kapatmak da doğrulama ister; yoksa telefonu eline alan biri kilidi kapatabilir.
    if (!(await authenticate())) return;
    setOn(next);
    setEnabled(next);
  };
  return (
    <Row>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: c.text, fontSize: 16 }}>Uygulama kilidi</Text>
        <Text style={{ color: note ? c.danger : c.muted, fontSize: 13, lineHeight: 18 }}>
          {note ?? 'Açılışta ve 30 saniyeden uzun arka planda kalınca parmak izi, yüz ya da ekran kilidi sorulur.'}
        </Text>
      </View>
      <Switch
        accessibilityLabel="Uygulama kilidi"
        value={on}
        onValueChange={change}
        trackColor={{ true: c.button, false: c.border }}
        thumbColor={c.onButton}
      />
    </Row>
  );
}
