import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInputSelectionChangeEvent, View } from 'react-native';
import { Html } from './Html';
import { MemberHitRow, useMemberSearch } from './screens/more';
import { useTheme } from './theme';

// Yazı kutusu düz metin tutar; biçim, sohbet uygulamalarındaki gibi işaretlerle yazılır ve gönderirken HTML'e çevrilir:
// **kalın**  *italik*  __altı çizili__  ~~üstü çizili~~  `kod`  [metin](https://adres)
// Satır başında: "- " madde, "> " alıntı, "# " başlık. @kullanıcı, üyenin profiline bağlantı olur.

/** Kullanıcı adında geçebilen harfler. */
const NAME = '[A-Za-z0-9_.\\-ğüşıöçĞÜŞİÖÇ]';
const MENTION = new RegExp(`(^|[\\s(])@(${NAME}{2,30})`, 'g');
const MENTION_AT_CARET = new RegExp(`(^|\\s)@(${NAME}{2,30})$`);

const mentionLink = (_: string, pre: string, name: string) => {
  // Cümle sonundaki nokta ada dahil değildir.
  const clean = name.replace(/[.\-]+$/, '');
  return `${pre}<a href="https://www.tahribat.com/Members/${encodeURIComponent(clean)}">@${clean}</a>${name.slice(clean.length)}`;
};

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(line: string) {
  // Kod içindeki işaretler biçime dönüşmesin: önce ayrılır, en sonda yerine konur.
  const codes: string[] = [];
  let s = escape(line).replace(/`([^`\n]+)`/g, (_, code) => `\u0000${codes.push(code) - 1}\u0000`);
  s = s
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
    .replace(MENTION, mentionLink)
    .replace(/\*\*([^\s*](?:[^*\n]*[^\s*])?)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^\s_](?:[^_\n]*[^\s_])?)__/g, '<u>$1</u>')
    .replace(/~~([^\s~](?:[^~\n]*[^\s~])?)~~/g, '<s>$1</s>')
    .replace(/(^|[^*\w])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?![*\w])/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
}

/** Yazılan metni sitenin beklediği HTML'e çevirir. */
export function richToHtml(text: string) {
  const lines = text.trim().split(/\r?\n/);
  const out: string[] = [];
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) out.push(`<p>${para.join('<br>')}</p>`);
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*[-•]\s+/.test(line)) {
      flushPara();
      const items: string[] = [];
      while (i < lines.length && /^\s*[-•]\s+/.test(lines[i])) items.push(`<li>${inline(lines[i++].replace(/^\s*[-•]\s+/, ''))}</li>`);
      i--;
      out.push(`<ul>${items.join('')}</ul>`);
    } else if (/^\s*>\s?/.test(line)) {
      flushPara();
      const quoted: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) quoted.push(inline(lines[i++].replace(/^\s*>\s?/, '')));
      i--;
      out.push(`<blockquote>${quoted.join('<br>')}</blockquote>`);
    } else if (/^#{1,3}\s+/.test(line)) {
      flushPara();
      out.push(`<h3>${inline(line.replace(/^#{1,3}\s+/, ''))}</h3>`);
    } else if (!line.trim()) {
      flushPara();
    } else {
      para.push(inline(line));
    }
  }
  flushPara();
  return out.join('');
}

type Seg = { text: string; style?: object };

const INLINE = new RegExp(
  [
    '\\*\\*[^\\s*](?:[^*\\n]*[^\\s*])?\\*\\*',
    '__[^\\s_](?:[^_\\n]*[^\\s_])?__',
    '~~[^\\s~](?:[^~\\n]*[^\\s~])?~~',
    '`[^`\\n]+`',
    '\\*[^\\s*](?:[^*\\n]*[^\\s*])?\\*',
    '\\[[^\\]\\n]+\\]\\(https?:\\/\\/[^\\s)]+\\)',
    `@${NAME}{2,30}`,
  ].join('|'),
  'g',
);

/**
 * Yazı kutusunun içindeki metni biçimiyle gösterir: **kalın** kalın, *italik* italik görünür; işaretler soluk kalır.
 * Parçaların birleşimi metnin kendisidir, böylece imleç ve seçim bozulmaz.
 */
export function richSegments(text: string, colors: { muted: string; accent: string; raised: string }): Seg[] {
  const mark = { color: colors.muted, fontWeight: '400' as const };
  const out: Seg[] = [];
  const lines = text.split('\n');
  lines.forEach((line, li) => {
    let rest = line;
    let lineStyle: object | undefined;
    const prefix = rest.match(/^(\s*[-•]\s+|\s*>\s?|#{1,3}\s+)/)?.[0];
    if (prefix) {
      out.push({ text: prefix, style: { color: colors.accent, fontWeight: '700' } });
      rest = rest.slice(prefix.length);
      if (prefix.startsWith('#')) lineStyle = { fontWeight: '800', fontSize: 18 };
      else if (prefix.trim().startsWith('>')) lineStyle = { fontStyle: 'italic', color: colors.muted };
    }
    let last = 0;
    for (const m of rest.matchAll(INLINE)) {
      const s = m[0];
      const at = m.index ?? 0;
      // E-posta içindeki @ etiket sayılmaz.
      if (s.startsWith('@') && at > 0 && !/[\s(]/.test(rest[at - 1])) continue;
      if (s.startsWith('*') && !s.startsWith('**') && at > 0 && /[\w*]/.test(rest[at - 1])) continue;
      if (at > last) out.push({ text: rest.slice(last, at), style: lineStyle });
      const wrap = (n: number, style: object) => {
        out.push({ text: s.slice(0, n), style: mark });
        out.push({ text: s.slice(n, s.length - n), style: { ...lineStyle, ...style } });
        out.push({ text: s.slice(s.length - n), style: mark });
      };
      if (s.startsWith('**')) wrap(2, { fontWeight: '800' });
      else if (s.startsWith('__')) wrap(2, { textDecorationLine: 'underline' });
      else if (s.startsWith('~~')) wrap(2, { textDecorationLine: 'line-through' });
      else if (s.startsWith('`')) wrap(1, { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', backgroundColor: colors.raised });
      else if (s.startsWith('*')) wrap(1, { fontStyle: 'italic' });
      else if (s.startsWith('[')) {
        const close = s.indexOf('](');
        out.push({ text: '[', style: mark });
        out.push({ text: s.slice(1, close), style: { ...lineStyle, color: colors.accent, textDecorationLine: 'underline' } });
        out.push({ text: s.slice(close), style: { ...mark, fontSize: 12 } });
      } else out.push({ text: s, style: { ...lineStyle, color: colors.accent, fontWeight: '700' } });
      last = at + s.length;
    }
    if (last < rest.length) out.push({ text: rest.slice(last), style: lineStyle });
    if (li < lines.length - 1) out.push({ text: '\n' });
  });
  return out;
}

/** İşaretleri atılmış tek satır; mesaj başlığı gibi yerler için. */
export const richPlain = (text: string) =>
  text
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/^\s*([-•>]|#{1,3})\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

const EMOJIS = (
  '😀 😁 😂 🤣 😊 😍 😘 😎 🤔 🤨 😐 🙄 😏 😴 😅 😬 😢 😭 😡 🤬 🤯 😱 🥳 🤓 😇 🙃 😉 🤗 🤫 🤐 ' +
  '👍 👎 👏 🙌 🙏 💪 👌 ✌️ 🤝 👋 🫡 🤦 🤷 👀 🔥 💯 ❤️ 💔 ⭐ ✨ ⚡ 🎉 🎁 ☕ 🍺 🍕 💻 📱 🖥️ ⌨️ 🐛 🛠️ ⚙️ 🔒 🔑 📌 ✅ ❌ ⚠️ ❓ ❗ 🚀 💡 📷 🎮 🎵 ⚽ 🇹🇷'
).split(' ');

type Sel = { start: number; end: number };

/**
 * Yazı kutusuna biçim araç çubuğu, emoji paneli ve önizleme ekler.
 * inputProps yazı kutusuna yayılır; toolbar kutunun üstüne, preview istenen yere konur.
 */
export function useRichText(text: string, setText: (t: string) => void) {
  const { c } = useTheme();
  const sel = useRef<Sel>({ start: text.length, end: text.length });
  const [forced, setForced] = useState<Sel | undefined>();
  const [panel, setPanel] = useState<'emoji' | 'preview' | null>(null);
  const [caret, setCaret] = useState(text.length);
  // İmleçten geriye "@ab" yazılmışsa üye önerilir.
  const mention = text.slice(0, Math.min(caret, text.length)).match(MENTION_AT_CARET)?.[2] ?? '';
  const hits = useMemberSearch(mention);

  const apply = (next: string, selection: Sel) => {
    setText(next);
    sel.current = selection;
    setCaret(selection.end);
    setForced(selection);
  };
  const pickMember = (name: string) => {
    const end = Math.min(caret, text.length);
    const start = end - mention.length;
    const value = `${name} `;
    apply(text.slice(0, start) + value + text.slice(end), { start: start + value.length, end: start + value.length });
  };
  const current = () => {
    const { start, end } = sel.current;
    const s = Math.min(start, text.length);
    return { s, e: Math.min(Math.max(end, s), text.length) };
  };
  const wrap = (left: string, right: string, placeholder: string) => {
    const { s, e } = current();
    const inner = text.slice(s, e) || placeholder;
    apply(text.slice(0, s) + left + inner + right + text.slice(e), {
      start: s + left.length,
      end: s + left.length + inner.length,
    });
  };
  const prefix = (mark: string) => {
    const { s, e } = current();
    const lineStart = text.lastIndexOf('\n', s - 1) + 1;
    const block = text.slice(lineStart, e);
    const marked = block
      .split('\n')
      .map((l) => (l.startsWith(mark) ? l : mark + l))
      .join('\n');
    apply(text.slice(0, lineStart) + marked + text.slice(e), { start: lineStart + marked.length, end: lineStart + marked.length });
  };
  const insert = (value: string) => {
    const { s, e } = current();
    apply(text.slice(0, s) + value + text.slice(e), { start: s + value.length, end: s + value.length });
  };

  const tool = (
    label: string,
    content: React.ReactNode,
    onPress: () => void,
    active = false,
  ) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => ({
        minWidth: 36,
        height: 34,
        paddingHorizontal: 6,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? c.button : pressed ? c.raised : 'transparent',
      })}
    >
      {typeof content === 'string' ? (
        <Text style={{ color: active ? c.onButton : c.text, fontSize: 15 }}>{content}</Text>
      ) : (
        content
      )}
    </Pressable>
  );
  const ic = (name: keyof typeof Ionicons.glyphMap, active = false) => (
    <Ionicons name={name} size={19} color={active ? c.onButton : c.text} />
  );
  const letter = (ch: string, style: object) => <Text style={[{ color: c.text, fontSize: 16 }, style]}>{ch}</Text>;

  const suggestions = !!mention && hits.members.length > 0 && (
    <View style={{ maxHeight: 168, borderRadius: 10, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>
      <ScrollView keyboardShouldPersistTaps="always" nestedScrollEnabled>
        {hits.members.slice(0, 6).map((m) => (
          <MemberHitRow key={m.memberId} member={m} onPress={() => pickMember(m.userName)} />
        ))}
      </ScrollView>
    </View>
  );

  const toolbar = (
    <View style={{ gap: 6 }}>
      {suggestions}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always">
        <View style={{ flexDirection: 'row', gap: 2, alignItems: 'center' }}>
          {tool('Emoji', ic('happy-outline', panel === 'emoji'), () => setPanel((p) => (p === 'emoji' ? null : 'emoji')), panel === 'emoji')}
          {tool('Kalın', letter('B', { fontWeight: '800' }), () => wrap('**', '**', 'kalın'))}
          {tool('İtalik', letter('I', { fontStyle: 'italic', fontFamily: 'serif' }), () => wrap('*', '*', 'italik'))}
          {tool('Altı çizili', letter('U', { textDecorationLine: 'underline' }), () => wrap('__', '__', 'altı çizili'))}
          {tool('Üstü çizili', letter('S', { textDecorationLine: 'line-through' }), () => wrap('~~', '~~', 'üstü çizili'))}
          {tool('Kod', ic('code-slash-outline'), () => wrap('`', '`', 'kod'))}
          {tool('Bağlantı', ic('link-outline'), () => wrap('[', '](https://)', 'bağlantı metni'))}
          {tool('Madde işareti', ic('list-outline'), () => prefix('- '))}
          {tool('Alıntı', ic('chatbox-ellipses-outline'), () => prefix('> '))}
          {tool('Başlık', letter('H', { fontWeight: '800' }), () => prefix('# '))}
          {tool('Üye etiketle', letter('@', { fontWeight: '700' }), () => {
            const before = text.slice(0, current().s);
            insert(before && !/\s$/.test(before) ? ' @' : '@');
          })}
          {tool('Önizleme', ic('eye-outline', panel === 'preview'), () => setPanel((p) => (p === 'preview' ? null : 'preview')), panel === 'preview')}
        </View>
      </ScrollView>
      {panel === 'emoji' && (
        <ScrollView style={{ maxHeight: 132 }} keyboardShouldPersistTaps="always" nestedScrollEnabled>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {EMOJIS.map((e) => (
              <Pressable
                key={e}
                accessibilityRole="button"
                accessibilityLabel={`${e} ekle`}
                onPress={() => insert(e)}
                style={({ pressed }) => ({
                  width: 42,
                  height: 42,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 8,
                  backgroundColor: pressed ? c.raised : 'transparent',
                })}
              >
                <Text style={{ fontSize: 24 }}>{e}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}
      {panel === 'preview' && (
        <ScrollView
          style={{ maxHeight: 180, backgroundColor: c.bg, borderRadius: 10, borderWidth: 1, borderColor: c.border }}
          contentContainerStyle={{ padding: 10 }}
          nestedScrollEnabled
        >
          {text.trim() ? <Html html={richToHtml(text)} /> : <Text style={{ color: c.muted }}>Önizlenecek bir şey yok.</Text>}
        </ScrollView>
      )}
    </View>
  );

  return {
    toolbar,
    /** Yazı kutusuna value yerine çocuk olarak verilir; biçim kutunun içinde görünür. */
    styled: richSegments(text, c).map((s, i) => (
      <Text key={i} style={s.style}>
        {s.text}
      </Text>
    )),
    closePanel: () => setPanel(null),
    inputProps: {
      selection: forced,
      onSelectionChange: (e: TextInputSelectionChangeEvent) => {
        sel.current = e.nativeEvent.selection;
        setCaret(e.nativeEvent.selection.end);
        if (forced) setForced(undefined);
      },
    },
  };
}
