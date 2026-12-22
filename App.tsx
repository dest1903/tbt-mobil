import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer, useNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { EditProfileScreen, InvitationsScreen } from './src/screens/account';
import { ChatScreen, OnlineScreen } from './src/screens/chat';
import { AreaScreen, FeedScreen, ForumsScreen, TopicScreen } from './src/screens/forum';
import { ExportScreen } from './src/screens/export';
import { GiveMedalScreen, ManageScreen } from './src/screens/manage';
import {
  FaqScreen,
  FindMemberScreen,
  MedalsScreen,
  NotificationsScreen,
  SiteScreen,
  SubscriptionsScreen,
  TagScreen,
  TagsScreen,
} from './src/screens/more';
import { DocumentScreen, LoginScreen, MemberScreen, ProfileScreen, RulesScreen } from './src/screens/profile';
import { FamilyTreeScreen } from './src/screens/tree';
import { ReelsScreen, warmReels } from './src/screens/reels';
import { NewTopicScreen, SavedScreen, SearchScreen, TopicSearchScreen } from './src/screens/extra';
import { onAlertOpened } from './src/alerts';
import { absolute } from './src/api';
import { useOpenLink } from './src/Html';
import { SessionProvider, useSession } from './src/session';
import { ThemeProvider, useTheme } from './src/theme';
import { AppLock } from './src/lock';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

type IconName = keyof typeof Ionicons.glyphMap;
const icon =
  (name: string) =>
  ({ color, size, focused }: { color: any; size: number; focused: boolean }) => (
    <Ionicons name={(focused ? name : `${name}-outline`) as IconName} size={size} color={color} />
  );

/** Gezinme hazır olmadan açılan sayfa kaybolur. */
const NavigationReady = createContext(false);

/** Telefon bildirimine dokununca ilgili konuyu, sohbeti ya da bildirim listesini açar. */
function useAlertNavigation() {
  const navigation = useNavigation<any>();
  const open = useOpenLink();
  const latest = useRef(open);
  latest.current = open;
  const ready = useContext(NavigationReady);
  useEffect(
    () =>
      !ready
        ? undefined
        : onAlertOpened((t) => {
            if (t.url) latest.current(absolute(t.url));
            else if (t.memberId) navigation.push('Chat', { memberId: t.memberId, userName: t.userName ?? null });
            else navigation.push('Notifications');
          }),
    [navigation, ready],
  );

  // Reels sekmesi açılmadan ilk gönderileri arka planda hazırla; ilk ekranın yüklenmesini beklemek için biraz geç başlar.
  useEffect(() => {
    const t = setTimeout(warmReels, 4000);
    return () => clearTimeout(t);
  }, []);
}


function Tabs() {
  const { c } = useTheme();
  const { online } = useSession();
  useAlertNavigation();
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={{
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { height: 60 + insets.bottom, paddingTop: 4 },
        tabBarLabelStyle: { fontSize: 11 },
      }}
    >
      <Tab.Screen name="Feed" component={FeedScreen} options={{ title: 'Akış', tabBarIcon: icon('home'), headerShown: false }} />
      <Tab.Screen name="Forums" component={ForumsScreen} options={{ title: 'Forumlar', tabBarIcon: icon('albums') }} />
      <Tab.Screen name="Reels" component={ReelsScreen} options={{ title: 'Reels', tabBarIcon: icon('film'), headerShown: false }} />
      <Tab.Screen
        name="Online"
        component={OnlineScreen}
        options={{
          title: 'Online',
          tabBarIcon: icon('people'),
          tabBarBadge: online.length || undefined,
          tabBarBadgeStyle: { backgroundColor: c.button, color: c.onButton },
        }}
      />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profil', tabBarIcon: icon('person') }} />
    </Tab.Navigator>
  );
}

function Navigation() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const [ready, setReady] = useState(false);
  const base = c.isDark ? DarkTheme : DefaultTheme;
  return (
    <NavigationReady.Provider value={ready}>
      <NavigationContainer
        onReady={() => setReady(true)}
        theme={{
          ...base,
          colors: { ...base.colors, primary: c.accent, background: c.bg, card: c.card, text: c.text, border: c.border },
        }}
      >
        <StatusBar style={c.isDark ? 'light' : 'dark'} />
        {Platform.OS === 'android' && <NavigationBar style={c.isDark ? 'light' : 'dark'} />}
        {/* İçerik Android tuşlarının altında kalmasın; Tabs, Topic ve Chat bu boşluğu kendi alt çubuğunda verir. */}
        <Stack.Navigator screenOptions={{ headerBackTitle: 'Geri', contentStyle: { paddingBottom: insets.bottom } }}>
          <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false, contentStyle: ownInset }} />
          <Stack.Screen name="Area" component={AreaScreen} options={({ route }: any) => ({ title: route.params.title })} />
          <Stack.Screen name="Topic" component={TopicScreen} options={{ title: 'Konu', contentStyle: ownInset }} />
          <Stack.Screen name="Document" component={DocumentScreen} options={{ title: '' }} />
          <Stack.Screen name="Member" component={MemberScreen} options={{ title: 'Üye' }} />
          <Stack.Screen
            name="Chat"
            component={ChatScreen}
            options={({ route }: any) => ({ title: route.params.userName ?? 'Silinmiş üye', contentStyle: ownInset })}
          />
          <Stack.Screen name="Rules" component={RulesScreen} options={{ title: 'Kurallar' }} />
          <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Bildirimler' }} />
          <Stack.Screen name="Subscriptions" component={SubscriptionsScreen} options={{ title: 'Takip ettiğim konular' }} />
          <Stack.Screen name="FindMember" component={FindMemberScreen} options={{ title: 'Üye bul' }} />
          <Stack.Screen name="Tags" component={TagsScreen} options={{ title: 'Etiketler' }} />
          <Stack.Screen name="Medals" component={MedalsScreen} options={{ title: 'Madalyalar' }} />
          <Stack.Screen name="Faq" component={FaqScreen} options={{ title: 'Sık sorulan sorular' }} />
          <Stack.Screen name="Tag" component={TagScreen} options={({ route }: any) => ({ title: route.params.name })} />
          <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ title: 'Profilimi düzenle' }} />
          <Stack.Screen name="Invitations" component={InvitationsScreen} options={{ title: 'Davetiyelerim' }} />
          <Stack.Screen name="Search" component={SearchScreen} options={{ title: 'Forumda ara' }} />
          <Stack.Screen name="Saved" component={SavedScreen} options={{ title: 'Kaydettiklerim' }} />
          <Stack.Screen name="TopicSearch" component={TopicSearchScreen} options={{ title: 'Konuda ara' }} />
          <Stack.Screen name="NewTopic" component={NewTopicScreen} options={{ title: 'Yeni konu' }} />
          <Stack.Screen name="FamilyTree" component={FamilyTreeScreen} options={{ title: 'Soy ağacı' }} />
          <Stack.Screen name="Export" component={ExportScreen} options={{ title: 'Mesajlarımı dışa aktar' }} />
          <Stack.Screen name="GiveMedal" component={GiveMedalScreen} options={{ title: 'Madalya ver' }} />
          <Stack.Screen name="Manage" component={ManageScreen} options={{ title: 'Yönetim' }} />
          <Stack.Screen name="Site" component={SiteScreen} options={({ route }: any) => ({ title: route.params.title })} />
          <Stack.Screen name="Login" component={LoginScreen} options={{ title: 'Giriş yap', presentation: 'modal' }} />
        </Stack.Navigator>
      </NavigationContainer>
    </NavigationReady.Provider>
  );
}

const ownInset = { paddingBottom: 0 };

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SessionProvider>
          <Navigation />
        </SessionProvider>
        <AppLock />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
