import { Ionicons } from '@expo/vector-icons';
import { useMemo, useRef, useState } from 'react';
import { Animated, GestureResponderEvent, Modal, PanResponder, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Loader } from './ui';

const MAX_SCALE = 6;
const DOUBLE_TAP_SCALE = 2.5;

type Point = { x: number; y: number };

/** Resmi tam ekran açar: iki parmakla ya da çift dokunuşla büyür, büyükken sürüklenir. */
export function ImageViewer({ src, onClose }: { src: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [loading, setLoading] = useState(true);
  const [anim] = useState(() => ({ scale: new Animated.Value(1), x: new Animated.Value(0), y: new Animated.Value(0) }));
  const now = useRef({ scale: 1, x: 0, y: 0 });
  const start = useRef({ scale: 1, x: 0, y: 0, at: { x: 0, y: 0 }, distance: 0, touches: 0 });
  const tap = useRef({ time: 0, x: 0, y: 0 });

  const responder = useMemo(() => {
    const limit = (v: number, max: number) => Math.min(max, Math.max(-max, v));
    const clamped = (scale: number, x: number, y: number) => {
      const s = Math.min(MAX_SCALE, Math.max(1, scale));
      return { scale: s, x: limit(x, ((s - 1) * width) / 2), y: limit(y, ((s - 1) * height) / 2) };
    };
    const move = (next: { scale: number; x: number; y: number }, smooth: boolean) => {
      now.current = next;
      if (!smooth) {
        anim.scale.setValue(next.scale);
        anim.x.setValue(next.x);
        anim.y.setValue(next.y);
        return;
      }
      const to = (value: Animated.Value, toValue: number) =>
        Animated.timing(value, { toValue, duration: 180, useNativeDriver: false });
      Animated.parallel([to(anim.scale, next.scale), to(anim.x, next.x), to(anim.y, next.y)]).start();
    };
    /** Ekranın ortasına göre konum; büyütme dokunulan noktada kalır. */
    const fingers = (e: GestureResponderEvent): { at: Point; distance: number; touches: number } => {
      // Android'de ikinci parmağın bilgisi bazen yalnızca changedTouches'ta gelir.
      const all = e.nativeEvent.touches?.length ? e.nativeEvent.touches : e.nativeEvent.changedTouches;
      const t = all?.length ? all : [e.nativeEvent];
      const [a, b] = t;
      const at = b ? { x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2 } : { x: a.pageX, y: a.pageY };
      return {
        at: { x: at.x - width / 2, y: at.y - height / 2 },
        distance: b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0,
        touches: b ? 2 : 1,
      };
    };
    const zoomAt = (from: { scale: number; x: number; y: number }, at: Point, scale: number, to: Point = at) => {
      const s = Math.min(MAX_SCALE, Math.max(1, scale));
      const k = s / from.scale;
      return clamped(s, to.x - (at.x - from.x) * k, to.y - (at.y - from.y) * k);
    };
    return PanResponder.create({
      // Görüntüleyici arkadaki listenin içinde açılır; iki parmak hareketini liste kapmasın diye dokunuş baştan alınır ve bırakılmaz.
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => {
        start.current = { ...now.current, ...fingers(e) };
      },
      onPanResponderMove: (e) => {
        const f = fingers(e);
        // Parmak sayısı değişince ölçüm baştan başlar; yoksa resim sıçrar.
        if (f.touches !== start.current.touches) {
          start.current = { ...now.current, ...f };
          return;
        }
        const s = start.current;
        const scale = s.distance && f.distance ? s.scale * (f.distance / s.distance) : s.scale;
        move(zoomAt(s, s.at, scale, f.at), false);
      },
      onPanResponderRelease: (e, g) => {
        if (start.current.touches > 1 || Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8) return;
        const { at } = fingers(e);
        const last = tap.current;
        if (Date.now() - last.time < 300 && Math.hypot(at.x - last.x, at.y - last.y) < 40) {
          tap.current = { time: 0, x: 0, y: 0 };
          move(now.current.scale > 1 ? { scale: 1, x: 0, y: 0 } : zoomAt(now.current, at, DOUBLE_TAP_SCALE), true);
        } else tap.current = { time: Date.now(), ...at };
      },
    });
  }, [anim, width, height]);

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        <View style={{ flex: 1, overflow: 'hidden' }} {...responder.panHandlers}>
          <Animated.Image
            source={{ uri: src }}
            resizeMode="contain"
            accessibilityLabel="Büyük resim"
            onLoadEnd={() => setLoading(false)}
            style={{ flex: 1, transform: [{ translateX: anim.x }, { translateY: anim.y }, { scale: anim.scale }] }}
          />
        </View>
        {loading && (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}
          >
            <Loader />
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Resmi kapat"
          onPress={onClose}
          style={{
            position: 'absolute',
            top: insets.top + 10,
            right: 14,
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(0,0,0,0.6)',
          }}
        >
          <Ionicons name="close" size={26} color="#FFFFFF" />
        </Pressable>
      </View>
    </Modal>
  );
}
