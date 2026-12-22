import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { api } from './api';

// Sitede telefona anlık bildirim gönderen bir uç yok. Uygulama kapalıyken telefon bu görevi arada bir çalıştırır
// (en sık 15 dakikada bir; pil tasarrufunda daha seyrek) ve yeni bildirim varsa telefonda gösterir.

const TASK = 'tbt-yeni-bildirim';
const CHANNEL = 'yeni';
const SEEN_KEY = 'alerts-seen-v1';
const ENABLED_KEY = 'alerts-enabled';
const MAX_SEEN = 400;

export type AlertTarget = { url?: string; memberId?: number; userName?: string; list?: boolean };
type Alert = { key: string; title: string; body: string; target: AlertTarget };

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

TaskManager.defineTask(TASK, async () => {
  try {
    await checkAlerts();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Açık olan sohbetin karşı tarafı; onun mesajı zaten ekranda görünür. */
let openChat = 0;
export const setOpenChat = (memberId: number) => {
  openChat = memberId;
};

async function unreadAlerts(): Promise<Alert[]> {
  const [notes, inbox] = await Promise.all([api.notifications(), api.pmBox('inbox', 1)]);
  return [
    ...notes
      .filter((n) => !n.readAtUtc)
      .map((n) => ({
        key: `n${n.notificationId}`,
        title: n.title,
        body: n.body,
        target: n.actionUrl ? { url: n.actionUrl } : { list: true },
      })),
    ...inbox.items
      .filter((m) => !m.isRead)
      .map((m) => ({
        key: `m${m.id}`,
        title: m.otherUserName ?? 'Yeni mesaj',
        body: 'Sana mesaj yazdı',
        target: { memberId: m.otherMemberId, userName: m.otherUserName ?? undefined },
      })),
  ];
}

// Grup adı her bildirimde ayrı: Android birkaç bildirimi kendi toplarsa gruba dokununca konu ya da sohbet açılmaz.
const show = (key: string, title: string, body: string, target: AlertTarget) =>
  Notifications.scheduleNotificationAsync({
    content: { title, body, data: target, sound: 'default', threadIdentifier: key },
    trigger: { channelId: CHANNEL },
  });

let running: Promise<void> | null = null;

/** Daha önce haber verilmemiş okunmamışları bildirir. Aynı anda tek denetim çalışır. */
export function checkAlerts() {
  running ??= check().finally(() => {
    running = null;
  });
  return running;
}

async function check() {
  if ((await AsyncStorage.getItem(ENABLED_KEY)) !== '1') return;
  const alerts = await unreadAlerts();
  const saved = await AsyncStorage.getItem(SEEN_KEY);
  const seen: string[] = saved ? JSON.parse(saved) : [];
  const known = new Set(seen);
  const fresh = alerts.filter((a) => !known.has(a.key));
  if (saved && !fresh.length) return;
  await AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...seen, ...fresh.map((a) => a.key)].slice(-MAX_SEEN)));
  // İlk denetimde eskiden kalan okunmamışlar bildirim yağmuru olmasın.
  if (!saved) return;
  const wanted = fresh.filter((a) => !(openChat && a.target.memberId === openChat));
  if (wanted.length > 3) {
    const names = [...new Set(wanted.map((a) => a.title))].slice(0, 3).join(', ');
    await show(wanted[0].key, `${wanted.length} yeni bildirim`, names, { list: true });
  } else {
    for (const a of wanted) await show(a.key, a.title, a.body, a.target);
  }
}

/** null: üye daha önce seçim yapmadı. */
export async function alertsEnabled(): Promise<boolean | null> {
  const v = await AsyncStorage.getItem(ENABLED_KEY);
  return v === null ? null : v === '1';
}

/** İzin ister ve arka plan denetimini kurar. İzin verilmezse false döner. */
export async function enableAlerts() {
  // Android 13 izin penceresini ancak bir kanal varsa gösterir.
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Yeni mesaj ve yanıtlar',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  const { granted } = await Notifications.requestPermissionsAsync();
  await AsyncStorage.setItem(ENABLED_KEY, granted ? '1' : '0');
  if (!granted) return false;
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
  await checkAlerts().catch(() => {});
  return true;
}

export async function disableAlerts() {
  await AsyncStorage.setItem(ENABLED_KEY, '0');
  if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK);
}

/** Çıkışta çağrılır: sonraki hesap önceki hesabın kaydıyla karışmasın. */
export async function forgetAlerts() {
  await AsyncStorage.removeItem(SEEN_KEY);
  await Notifications.dismissAllNotificationsAsync();
}

let opener: ((target: AlertTarget) => void) | null = null;
let waiting: AlertTarget | null = null;
let lastOpened = '';

function opened(r: Notifications.NotificationResponse | null) {
  if (!r || r.notification.request.identifier === lastOpened) return;
  lastOpened = r.notification.request.identifier;
  Notifications.clearLastNotificationResponse();
  const target = (r.notification.request.content.data ?? {}) as AlertTarget;
  if (opener) opener(target);
  else waiting = target;
}
// Arka plan görevi çalışırken dokunulursa olay ekran kurulmadan gelir; kaçmasın diye en baştan dinlenir.
Notifications.addNotificationResponseReceivedListener(opened);

/** Bildirime dokununca çağrılır; uygulama kapalıyken dokunulanı da verir. */
export function onAlertOpened(open: (target: AlertTarget) => void) {
  opener = open;
  opened(Notifications.getLastNotificationResponse());
  if (waiting) {
    const target = waiting;
    waiting = null;
    open(target);
  }
  return () => {
    opener = null;
  };
}
