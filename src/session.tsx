import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { alertsEnabled, checkAlerts, enableAlerts, forgetAlerts } from './alerts';
import { api, ApiError, errorText, Membership, OnlineUser, resetCsrf } from './api';
import { learnMembers } from './people';

type Session = {
  me: Membership | null;
  ready: boolean;
  /** Yönetim işlemleri gösterilsin mi; asıl denetimi her istekte site yapar. */
  staff: boolean;
  /** Oturumu sunucudan yeniden okur; giriş yapılmışsa true döner. */
  refresh: () => Promise<boolean>;
  logout: () => Promise<void>;
  online: OnlineUser[];
  onlineIds: Set<number>;
  onlineError: string | null;
  onlineLoaded: boolean;
  refreshOnline: () => Promise<void>;
};

const SessionContext = createContext<Session>(null as any);
export const useSession = () => useContext(SessionContext);

/** Uygulama öndeyken fn'i hemen ve sonra her ms'de bir çalıştırır. */
export function usePolling(fn: () => void, ms: number, enabled = true) {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      if (AppState.currentState !== 'background') latest.current();
    };
    tick();
    const timer = setInterval(tick, ms);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') tick();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [ms, enabled]);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Membership | null>(null);
  const [ready, setReady] = useState(false);
  const [staff, setStaff] = useState(false);
  const [online, setOnline] = useState<OnlineUser[]>([]);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineLoaded, setOnlineLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const membership = await api.membership();
      resetCsrf();
      setMe(membership);
      if ((membership.roles ?? []).some((r) => !/^(member|user|üye)$/i.test(r))) setStaff(true);
      else api.canManage().then(setStaff, () => {});
      return true;
    } catch (e) {
      // Yalnızca 401 oturumun kapandığını gösterir; ağ hatasında mevcut durumu koru.
      if (e instanceof ApiError && e.status === 401) {
        setMe(null);
        setStaff(false);
      }
      return false;
    } finally {
      setReady(true);
    }
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    if (await refresh()) throw new Error('Çıkış yapılamadı. Tekrar dene.');
    await forgetAlerts().catch(() => {});
  }, [refresh]);

  const refreshOnline = useCallback(async () => {
    try {
      const users = await api.online();
      learnMembers(users);
      setOnline(users);
      setOnlineError(null);
    } catch (e) {
      setOnlineError(errorText(e));
    } finally {
      setOnlineLoaded(true);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);
  usePolling(refreshOnline, 45000);
  const memberId = me?.memberId;
  useEffect(() => {
    // İlk girişte bildirim izni bir kez sorulur; sonra Profil'den açılıp kapatılır.
    if (memberId)
      alertsEnabled()
        .then(
          (v) => (v === null ? enableAlerts() : v),
          () => {},
        )
        .catch(() => {});
  }, [memberId]);
  usePolling(() => checkAlerts().catch(() => {}), 60000, !!memberId);

  const onlineIds = useMemo(() => new Set(online.map((u) => u.memberId)), [online]);

  return (
    <SessionContext.Provider
      value={{ me, ready, staff: staff && !!me, refresh, logout, online, onlineIds, onlineError, onlineLoaded, refreshOnline }}
    >
      {children}
    </SessionContext.Provider>
  );
}
