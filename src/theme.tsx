import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SplashScreen from 'expo-splash-screen';
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Appearance, Image, Platform, Text, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type ThemeMode = 'dark' | 'dim' | 'light' | 'system';

const dark = {
  isDark: true,
  bg: '#0B1016',
  card: '#18212B',
  raised: '#243140',
  border: '#2C3A49',
  text: '#E3EAF0',
  muted: '#8FA1B2',
  accent: '#8BB4DD',
  button: '#4C6E93',
  onButton: '#FFFFFF',
  online: '#4CC38A',
  danger: '#F0817A',
};

export type Colors = typeof dark;

// Açık tema sitenin kendi renklerinden alındı.
const light: Colors = {
  isDark: false,
  bg: '#E3EEF2',
  card: '#FFFFFF',
  raised: '#EDF2F5',
  border: '#D0DCE3',
  text: '#1D2B38',
  muted: '#566A7D',
  accent: '#2B5F92',
  button: '#4C6E93',
  onButton: '#FFFFFF',
  online: '#1E9E62',
  danger: '#C0392B',
};

// Loş tema: koyu ile açığın ortası; zemin gri-mavi, yazılar yine açık renk.
const dim: Colors = {
  isDark: true,
  bg: '#28323D',
  card: '#33404D',
  raised: '#3F4E5E',
  border: '#4B5B6C',
  text: '#EEF2F5',
  muted: '#B2BFCB',
  accent: '#A8CAEB',
  button: '#55799F',
  onButton: '#FFFFFF',
  online: '#5AD39A',
  danger: '#FF9F97',
};

// Tema okunana kadar amblemli açılış ekranı kalsın; yoksa arada beyaz ekran görünür.
if (Platform.OS !== 'web') SplashScreen.preventAutoHideAsync().catch(() => {});

const KEY = 'theme-mode';
const ThemeContext = createContext<{ c: Colors; mode: ThemeMode; setMode: (m: ThemeMode) => void }>({
  c: dark,
  mode: 'dark',
  setMode: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => setModeState(v === 'light' || v === 'dim' || v === 'system' ? v : 'dark'))
      .catch(() => setModeState('dark'));
  }, []);

  // Klavye ve Android gezinme çubuğu gibi sistem parçaları da seçilen temaya uysun.
  useEffect(() => {
    if (mode && Platform.OS !== 'web') Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode === 'light' ? 'light' : 'dark');
  }, [mode]);

  // Kayıtlı tercih okunmadan çizme; yoksa açık temada koyu ekran bir an görünür.
  if (!mode) return null;

  const setMode = (m: ThemeMode) => {
    setModeState(m);
    AsyncStorage.setItem(KEY, m).catch(() => {});
  };
  const isLight = mode === 'light' || (mode === 'system' && system === 'light');
  return (
    <ThemeContext.Provider value={{ c: mode === 'dim' ? dim : isLight ? light : dark, mode, setMode }}>
      {children}
      {Platform.OS !== 'web' && <SplashCover />}
    </ThemeContext.Provider>
  );
}

const VERSION: string = require('../app.json').expo.version;

/**
 * Telefonun açılış ekranı yalnızca resim gösterebiliyor. Onun aynısı burada çizilir, altına sürüm yazılır;
 * resim çizilince telefonunki gizlenir, kısa süre sonra bu da yavaşça kaybolur.
 */
function SplashCover() {
  const [gone, setGone] = useState(false);
  const insets = useSafeAreaInsets();
  const fade = useRef(new Animated.Value(1)).current;
  const started = useRef(false);
  const shown = () => {
    if (started.current) return;
    started.current = true;
    SplashScreen.hide();
    setTimeout(() => {
      Animated.timing(fade, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => setGone(true));
    }, 700);
  };
  // Resim yüklenemezse de telefonun açılış ekranında takılı kalınmasın.
  useEffect(() => {
    const t = setTimeout(shown, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (gone) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 2000, elevation: 2000, opacity: fade, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' }}
    >
      <Image source={require('../assets/splash-icon.png')} onLoad={shown} resizeMode="contain" style={{ width: 170, height: 170 }} />
      <Text style={{ position: 'absolute', bottom: insets.bottom + 32, color: 'rgba(255,255,255,0.45)', fontSize: 12, letterSpacing: 0.5 }}>Sürüm {VERSION}</Text>
    </Animated.View>
  );
}

/** Akış ve mesaj kartlarının ortak çerçevesi: her kart zeminden ve komşusundan ayrık durur. */
export const cardFrame = (c: Colors) => ({
  backgroundColor: c.card,
  borderWidth: 1,
  borderColor: c.border,
  borderRadius: 16,
  marginHorizontal: 12,
  marginTop: 12,
  overflow: 'hidden' as const,
});

export const useTheme = () => useContext(ThemeContext);
