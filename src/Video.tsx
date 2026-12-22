import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Platform, Pressable, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { SITE } from './api';
import { useTheme } from './theme';

/** YouTube adresinden video kimliği: watch?v=, youtu.be/, shorts/, embed/. */
export function youtubeId(url: string) {
  return (
    url.match(/^https?:\/\/(?:www\.|m\.)?youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)([\w-]{11})/i)?.[1] ??
    url.match(/^https?:\/\/youtu\.be\/([\w-]{11})/i)?.[1] ??
    null
  );
}

const isFile = (url: string) => /\.(mp4|webm|m4v|mov|ogg|ogv)(\?.*)?$/i.test(url);

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Oynatıcının sayfası; site adresiyle açılır, YouTube gömülü videoyu kaynağı belli olmayınca oynatmıyor. */
function page(src: string, muted = false) {
  const id = youtubeId(src);
  const body = id
    ? `<iframe src="https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0&enablejsapi=1${muted ? '&mute=1' : ''}&origin=${encodeURIComponent(SITE)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`
    : isFile(src)
      ? `<video src="${attr(src)}" controls autoplay playsinline loop${muted ? ' muted' : ''}></video>`
      : `<iframe src="${attr(src)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
  return (
    '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<style>html,body{margin:0;height:100%;background:#000}iframe,video{border:0;width:100%;height:100%}</style>' +
    `</head><body>${body}</body></html>`
  );
}

/**
 * Mesajdaki video. Listede onlarca oynatıcı birden açılmasın diye önce kapak resmi görünür,
 * dokununca oynatıcı yüklenir ve video başlar.
 */
export function Video({
  src,
  active,
  muted = false,
}: {
  src: string;
  /** Verilirse kapak beklenmez: true iken kendiliğinden oynar, false olunca durur (Reels). */
  active?: boolean;
  /** Oynarken sesi kısar; değişince oynatıcı yeniden yüklenmeden uygulanır. */
  muted?: boolean;
}) {
  const { c } = useTheme();
  const [tapped, setTapped] = useState(false);
  const playing = active === undefined ? tapped : active;
  const id = youtubeId(src);
  const web = useRef<React.ComponentRef<typeof WebView>>(null);
  // Sayfa oynatma başladığı andaki ses durumuyla kurulur; sonraki değişiklikler betikle iletilir.
  const startMuted = useRef(muted);
  if (!playing) startMuted.current = muted;
  useEffect(() => {
    if (!playing) return;
    web.current?.injectJavaScript(
      `(function(){var v=document.querySelector('video');if(v){v.muted=${muted};if(!${muted})v.play();}` +
        `var f=document.querySelector('iframe');if(f&&f.contentWindow){f.contentWindow.postMessage(JSON.stringify({event:'command',func:'${muted ? 'mute' : 'unMute'}',args:[]}),'*');` +
        `f.contentWindow.postMessage(JSON.stringify({event:'command',func:'playVideo',args:[]}),'*');}})();true;`,
    );
  }, [muted, playing]);
  const open = () => Linking.openURL(id ? `https://www.youtube.com/watch?v=${id}` : src).catch(() => {});

  // Web önizlemesinde WebView yok.
  if (Platform.OS === 'web') {
    return (
      <Text style={{ color: c.accent, textDecorationLine: 'underline' }} onPress={open}>
        Videoyu aç
      </Text>
    );
  }

  return (
    <View style={{ gap: 4 }}>
      <View style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 10, overflow: 'hidden', backgroundColor: '#000' }}>
        {playing ? (
          <WebView
            ref={web}
            source={{ html: page(src, startMuted.current), baseUrl: SITE }}
            originWhitelist={['*']}
            allowsFullscreenVideo
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            javaScriptEnabled
            domStorageEnabled
            // Oynatıcının içindeki bağlantılar uygulamanın içinde değil, tarayıcıda açılsın.
            setSupportMultipleWindows={false}
            onShouldStartLoadWithRequest={(r) => {
              if (r.isTopFrame === false || r.url === 'about:blank' || r.url.startsWith(SITE)) return true;
              if (/^https?:/i.test(r.url)) Linking.openURL(r.url).catch(() => {});
              return false;
            }}
            style={{ flex: 1, backgroundColor: '#000' }}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Videoyu oynat"
            onPress={() => setTapped(true)}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
          >
            {id && (
              <Image
                source={{ uri: `https://img.youtube.com/vi/${id}/hqdefault.jpg` }}
                resizeMode="cover"
                style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
              />
            )}
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(0,0,0,0.65)',
              }}
            >
              <Ionicons name="play" size={34} color="#FFFFFF" style={{ marginLeft: 4 }} />
            </View>
          </Pressable>
        )}
      </View>
      <Text style={{ color: c.muted, fontSize: 12 }} onPress={open}>
        {id ? "YouTube'da aç" : 'Tarayıcıda aç'}
      </Text>
    </View>
  );
}
