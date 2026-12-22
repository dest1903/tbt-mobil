import { useNavigation } from '@react-navigation/native';
import { parseDocument } from 'htmlparser2';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { absolute } from './api';
import { ImageViewer } from './ImageViewer';
import { useTheme } from './theme';
import { Video, youtubeId } from './Video';

// iOS'ta 'monospace' adlı yazı tipi yoktur.
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

type Align = 'left' | 'center' | 'right';
type Style = {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  mono?: boolean;
  href?: string;
  color?: string;
  big?: boolean;
  align?: Align;
};
type Cell = { span: number; head: boolean; blocks: Block[] };
type Span = Style & { text: string; icon?: string };
type Block =
  | { kind: 'text'; spans: Span[]; heading?: boolean; align?: Align; bullet?: string; depth?: number }
  | { kind: 'table'; rows: Cell[][]; widths: number[] }
  | { kind: 'code'; text: string }
  | { kind: 'image'; src: string; href?: string }
  | { kind: 'link'; label: string; href: string }
  | { kind: 'video'; src: string }
  | { kind: 'quote'; title: string; userName?: string; userId?: number; blocks: Block[] }
  | { kind: 'rule' };

const BLOCK_TAGS = new Set(
  'p div li table tbody thead tr td th h1 h2 h3 h4 h5 h6 section article center dl dt dd figure figcaption address'.split(' '),
);
const SKIP_TAGS = new Set(['script', 'style', 'head', 'title', 'noscript', 'object', 'template']);

const rawText = (n: any): string =>
  n.type === 'text' ? n.data : n.name === 'br' ? '\n' : (n.children ?? []).map(rawText).join('');

/** HTML'in tek satırlık düz metni. */
export const plainText = (html: string) => parseDocument(html).children.map(rawText).join(' ').replace(/\s+/g, ' ').trim();

/** Satırları koruyan düz metin; dosyaya yazmak için. */
export const plainLines = (html: string) =>
  parseDocument(html.replace(/<\/(p|div|li|h\d|tr|blockquote)>/gi, '$&<br>'))
    .children.map(rawText)
    .join('')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** Satır içi CSS'ten yalnızca metin biçimini alır. */
function cssStyle(css: string | undefined, style: Style): Style {
  if (!css) return style;
  const get = (name: string) =>
    css
      .match(new RegExp('(?:^|;)\\s*' + name + '\\s*:\\s*([^;]+)', 'i'))?.[1]
      .trim()
      .toLowerCase();
  const next = { ...style };
  const weight = get('font-weight');
  if (weight) next.bold = /bold/.test(weight) || Number(weight) >= 600;
  if (get('font-style') === 'italic') next.italic = true;
  const line = get('text-decoration(?:-line)?');
  if (line?.includes('underline')) next.underline = true;
  if (line?.includes('line-through')) next.strike = true;
  const color = get('color');
  if (color) next.color = color;
  const size = get('font-size');
  if (size)
    next.big =
      /large/.test(size) || parseFloat(size) >= (/pt/.test(size) ? 14 : /em/.test(size) ? 1.2 : /%/.test(size) ? 120 : 18);
  const align = get('text-align');
  if (align === 'center' || align === 'right' || align === 'left') next.align = align;
  return next;
}

/** Üyenin seçtiği renk yalnızca bu temanın zemininde okunuyorsa kullanılır. */
function readable(color: string | undefined, bg: string) {
  const rgb = (v: string) => {
    const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
    if (hex) return (hex.length === 3 ? [...hex].map((x) => x + x) : hex.match(/../g)!).map((x) => parseInt(x, 16));
    return v
      .match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/)
      ?.slice(1)
      .map(Number);
  };
  const light = (v: number[]) => {
    const [r, g, b] = v.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const named: Record<string, string> = {
    red: '#ff0000',
    blue: '#0000ff',
    green: '#008000',
    orange: '#ffa500',
    yellow: '#ffff00',
  };
  const a = color && rgb(named[color] ?? color);
  const b = rgb(bg);
  if (!a || !b) return undefined;
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05) >= 3.5 ? (named[color!] ?? color) : undefined;
}

/** Tablonun kendi satırları; iç içe tabloların satırları dahil değildir. */
const tableRows = (n: any): any[] =>
  (n.children ?? []).flatMap((k: any) => (k.name === 'tr' ? [k] : k.name === 'table' ? [] : tableRows(k)));

function toTable(table: any): Block | null {
  const rows: Cell[][] = tableRows(table)
    .map((tr) =>
      (tr.children ?? [])
        .filter((k: any) => k.name === 'td' || k.name === 'th')
        .map((td: any) => ({
          span: Math.min(20, Math.max(1, Number(td.attribs?.colspan) || 1)),
          head: td.name === 'th',
          blocks: toBlocks(td.children ?? [], cssStyle(td.attribs?.style, {})),
        })),
    )
    .filter((r) => r.length > 0);
  const count = Math.max(0, ...rows.map((r) => r.reduce((s, x) => s + x.span, 0)));
  // Tek sütunlu tablo yalnızca sayfa düzenidir; içeriği normal akışta gösterilir.
  if (count < 2) return null;
  const widths = new Array<number>(count).fill(56);
  for (const row of rows) {
    let col = 0;
    for (const cell of row) {
      if (cell.span === 1) {
        const longest = Math.max(
          0,
          ...cell.blocks.map((b) =>
            b.kind === 'text'
              ? Math.max(
                  ...b.spans
                    .map((s) => s.text)
                    .join('')
                    .split('\n')
                    .map((l) => l.length),
                ) * 7.6
              : 150,
          ),
        );
        widths[col] = Math.min(190, Math.max(widths[col], longest + 22));
      }
      col += cell.span;
    }
  }
  return { kind: 'table', rows, widths };
}

/** HTML'i, React Native'de çizilebilecek düz bir blok listesine indirger. Betikler hiç işlenmez. */
export function toBlocks(nodes: any[], base: Style = {}): Block[] {
  const blocks: Block[] = [];
  let spans: Span[] = [];
  let heading = false;
  let bullet: string | undefined;
  const lists: { ordered: boolean; n: number }[] = [];

  const flush = () => {
    // Baştaki ve sondaki boşlukları at; boş paragraf çizme.
    while (spans.length && !spans[0].icon && !spans[0].text.trim()) spans.shift();
    while (spans.length && !spans[spans.length - 1].icon && !spans[spans.length - 1].text.trim()) spans.pop();
    if (spans.length) {
      spans[0] = { ...spans[0], text: spans[0].text.replace(/^\s+/, '') };
      const last = spans.length - 1;
      spans[last] = { ...spans[last], text: spans[last].text.replace(/\s+$/, '') };
      blocks.push({ kind: 'text', spans, heading, align: spans.find((s) => s.align)?.align, bullet, depth: lists.length });
      bullet = undefined;
    }
    spans = [];
  };

  const walk = (n: any, parent: Style) => {
    const style = n.type === 'text' ? parent : cssStyle(n.attribs?.style, parent);
    if (n.type === 'text') {
      const text = n.data.replace(/[ \t\r\n]+/g, ' ');
      if (!text) return;
      if (style.href) return void spans.push({ ...style, text });
      // Düz yazılmış adresleri de tıklanabilir yap; sondaki noktalama adrese dahil değildir.
      for (const part of text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]'])/i)) {
        if (part) spans.push(/^https?:\/\//i.test(part) ? { ...style, text: part, href: part } : { ...style, text: part });
      }
      return;
    }
    const tag: string | undefined = n.name;
    if (!tag || SKIP_TAGS.has(tag)) return;
    const a = n.attribs ?? {};
    const cls = ` ${a.class ?? ''} `;
    const kids = (s: Style = style) => (n.children ?? []).forEach((k: any) => walk(k, s));

    if (tag === 'br') return void spans.push({ ...style, text: '\n' });
    if (tag === 'hr') {
      flush();
      return void blocks.push({ kind: 'rule' });
    }
    if (tag === 'img') {
      if (!a.src) return;
      const src = absolute(a.src);
      const small = (Number(a.width) > 0 && Number(a.width) <= 40) || /smil|emot|emoji/i.test(a.src);
      if (small) return void spans.push({ ...style, text: '', icon: src });
      flush();
      return void blocks.push({ kind: 'image', src, href: style.href });
    }
    if (tag === 'iframe' || tag === 'video' || tag === 'embed') {
      const src = a.src ?? (n.children ?? []).find((k: any) => k.name === 'source')?.attribs?.src;
      if (!src) return;
      flush();
      return void blocks.push({ kind: 'video', src: absolute(src) });
    }
    if (tag === 'pre') {
      flush();
      return void blocks.push({ kind: 'code', text: rawText(n).replace(/\s+$/, '') });
    }
    if (cls.includes(' bunuyazdidiv ') || tag === 'blockquote') {
      flush();
      const body = (n.children ?? []).filter((k: any) => !(k.name === 'span' && /bunuyazdi/.test(k.attribs?.class ?? '')));
      const title = a['data-user'] ? `${a['data-user']} bunu yazdı` : 'Alıntı';
      return void blocks.push({
        kind: 'quote',
        title,
        userName: a['data-user'],
        userId: Number(a['data-userid']) || undefined,
        blocks: toBlocks(body),
      });
    }
    if (tag === 'table') {
      flush();
      const table = toTable(n);
      if (table) return void blocks.push(table);
    }
    if (tag === 'ul' || tag === 'ol') {
      flush();
      lists.push({ ordered: tag === 'ol', n: Number(a.start) || 1 });
      kids();
      flush();
      return void lists.pop();
    }
    if (tag === 'font' && a.color) return kids({ ...style, color: String(a.color).toLowerCase() });
    if (BLOCK_TAGS.has(tag)) {
      flush();
      heading = /^h\d$/.test(tag);
      if (tag === 'li') {
        const list = lists[lists.length - 1];
        bullet = list?.ordered ? `${list.n++}.` : '•';
      }
      kids(tag === 'center' || a.align === 'center' ? { ...style, align: 'center' } : style);
      flush();
      heading = false;
      return;
    }
    if (tag === 'b' || tag === 'strong') return kids({ ...style, bold: true });
    if (tag === 'i' || tag === 'em') return kids({ ...style, italic: true });
    if (tag === 'u') return kids({ ...style, underline: true });
    if (tag === 's' || tag === 'strike' || tag === 'del') return kids({ ...style, strike: true });
    if (tag === 'code') return kids({ ...style, mono: true });
    if (tag === 'a' && a.href) return kids({ ...style, href: absolute(a.href) });
    kids();
  };

  nodes.forEach((n) => walk(n, base));
  flush();
  return blocks;
}

const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

export function useOpenLink() {
  const navigation = useNavigation<any>();
  return (href: string) => {
    const m = href.match(/^https?:\/\/(?:www\.)?tahribat\.com(\/.*)?$/i);
    const site = m ? (m[1] ?? '') : undefined;
    const topic = site?.match(/^\/forum\/(?!mevzu-)[^/?#]*-(\d+)(?:\/(\d+))?/i);
    if (topic) return navigation.push('Topic', { id: Number(topic[1]), page: Number(topic[2] ?? 1) });
    const doc = site?.match(/^\/(?:news|document|download|blog|content)-[^/?#]*-(\d+)/i);
    if (doc) return navigation.push('Document', { id: Number(doc[1]) });
    const member = site?.match(/^\/(?:Members\/|Murit-)([^/?#]+)/i);
    if (member) return navigation.push('Member', { userName: safeDecode(member[1]) });
    const area = site?.match(/^\/forum\/mevzu-([^/?#]*)-(\d+)/i);
    if (area) return navigation.push('Area', { id: Number(area[2]), title: safeDecode(area[1]).replace(/-/g, ' ') });
    if (site !== undefined) {
      // Uygulama tahribat.com bağlantılarını kendisi açtığı için sitenin diğer sayfaları da içeride açılır;
      // dışarı gönderilirse telefon onu yine uygulamaya yollar.
      if (site === '' || site === '/') return navigation.navigate('Tabs', { screen: 'Feed' });
      if (/^\/forum\/?$/i.test(site)) return navigation.navigate('Tabs', { screen: 'Forums' });
      return navigation.push('Site', { path: site, title: 'Tahribat' });
    }
    // Forum içeriği güvenilmezdir: yalnızca bilinen şemalar dışarıda açılır.
    if (/^(https?:|mailto:)/i.test(href)) Linking.openURL(href).catch(() => {});
  };
}

export function RemoteImage({
  src,
  href,
  label = 'Resmi büyüt',
  wide,
}: {
  src: string;
  /** Resim başka bir sayfaya bağlıysa dokununca orası açılır; değilse resim büyür. */
  href?: string;
  label?: string;
  /** Küçük resmi de bulunduğu alanın genişliğine büyütür. */
  wide?: boolean;
}) {
  const { c } = useTheme();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [viewing, setViewing] = useState(false);
  const open = useOpenLink();
  const link = href && !/\.(png|jpe?g|gif|webp|bmp)(\?.*)?$/i.test(href) ? href : undefined;
  useEffect(() => {
    let alive = true;
    Image.getSize(
      src,
      (w, h) => alive && (w && h ? setSize({ w, h }) : setFailed(true)),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [src]);

  if (failed) {
    return (
      <Text style={{ color: c.accent }} onPress={() => open(href ?? src)}>
        Resmi aç
      </Text>
    );
  }
  return (
    <>
      {/* Görüntüleyici resmin dokunma alanının dışında: içindeyken iki parmak hareketi ona gidiyordu. */}
      {viewing && <ImageViewer src={src} onClose={() => setViewing(false)} />}
    <Pressable
      onPress={() => (link ? open(link) : setViewing(true))}
      accessibilityRole="imagebutton"
      accessibilityLabel={link ? 'Resmin bağlantısını aç' : label}
    >
      {size ? (
        <Image
          source={{ uri: src }}
          resizeMode="contain"
          style={{
            width: '100%',
            maxWidth: wide ? undefined : size.w,
            maxHeight: wide ? 620 : 480,
            aspectRatio: size.w / size.h,
            borderRadius: wide ? 12 : 6,
          }}
        />
      ) : (
        <View style={{ height: 120, borderRadius: 6, backgroundColor: c.raised }} />
      )}
    </Pressable>
    </>
  );
}

/** Ekrana sığmayan tablo yana kayar; sağda sütun kaldığı yazıyla belirtilir. */
function WideTable({ width, children }: { width: number; children: ReactNode }) {
  const { c } = useTheme();
  const [room, setRoom] = useState(0);
  return (
    <View style={{ gap: 6 }} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      {room > 0 && width > room && (
        <Text style={{ color: c.muted, fontSize: 12, textAlign: 'right' }}>Tüm sütunlar için yana kaydır →</Text>
      )}
      <ScrollView horizontal style={{ borderWidth: 1, borderColor: c.border, borderRadius: 8 }}>
        {children}
      </ScrollView>
    </View>
  );
}

export function Html({ html, color, linkColor, size = 15 }: { html: string; color?: string; linkColor?: string; size?: number }) {
  const { c } = useTheme();
  const open = useOpenLink();
  const navigation = useNavigation<any>();
  const blocks = useMemo(() => {
    // Etiket içermeyen eski mesajlarda satır sonları korunur.
    const source = /<[a-z]/i.test(html) ? html : html.replace(/\r?\n/g, '<br>');
    return toBlocks(parseDocument(source).children);
  }, [html]);
  const textColor = color ?? c.text;
  const link = linkColor ?? c.accent;

  const draw = (list: Block[]): ReactNode =>
    list.map((b, i) => {
      switch (b.kind) {
        case 'text': {
          const body = (
            <Text
              key={i}
              selectable
              style={{
                flexShrink: 1,
                textAlign: b.align,
                color: textColor,
                fontSize: b.heading ? size + 3 : size,
                lineHeight: (b.heading ? size + 3 : size) * 1.45,
                fontWeight: b.heading ? '700' : '400',
              }}
            >
              {b.spans.map((s, j) =>
                s.icon ? (
                  <Image key={j} source={{ uri: s.icon }} style={{ width: 20, height: 20 }} />
                ) : (
                  <Text
                    key={j}
                    onPress={s.href ? () => open(s.href!) : undefined}
                    style={{
                      fontWeight: s.bold ? '700' : undefined,
                      fontStyle: s.italic ? 'italic' : undefined,
                      fontFamily: s.mono ? MONO : undefined,
                      color: s.href ? link : color ? undefined : readable(s.color, c.card),
                      fontSize: s.big && !b.heading ? size + 3 : undefined,
                      textDecorationLine: s.strike ? 'line-through' : s.underline || s.href ? 'underline' : undefined,
                    }}
                  >
                    {s.text}
                  </Text>
                ),
              )}
            </Text>
          );
          // Yazıda geçen YouTube bağlantısı, paragrafın altında oynatıcı olarak da görünür.
          const videos = [...new Set(b.spans.map((s) => (s.href ? youtubeId(s.href) : null)).filter(Boolean))].slice(0, 3);
          const line = !b.depth ? (
            body
          ) : (
            <View key={i} style={{ flexDirection: 'row', gap: 8, paddingLeft: 4 + (b.depth - 1) * 18 }}>
              <Text style={{ color: c.muted, fontSize: size, lineHeight: size * 1.45, minWidth: 14 }}>{b.bullet ?? ''}</Text>
              {body}
            </View>
          );
          if (!videos.length) return line;
          return (
            <View key={i} style={{ gap: 8 }}>
              {line}
              {videos.map((id) => (
                <Video key={id!} src={`https://www.youtube.com/watch?v=${id}`} />
              ))}
            </View>
          );
        }
        case 'table':
          return (
            <WideTable key={i} width={b.widths.reduce((s, w) => s + w, 0)}>
              <View>
                {b.rows.map((row, r) => {
                  let col = 0;
                  return (
                    <View
                      key={r}
                      style={{
                        flexDirection: 'row',
                        backgroundColor: r === 0 ? c.raised : undefined,
                        borderTopWidth: r ? 1 : 0,
                        borderTopColor: c.border,
                      }}
                    >
                      {row.map((cell, k) => {
                        const width = b.widths.slice(col, col + cell.span).reduce((s, w) => s + w, 0);
                        col += cell.span;
                        return (
                          <View
                            key={k}
                            style={{
                              width,
                              paddingHorizontal: 9,
                              paddingVertical: 7,
                              gap: 4,
                              borderLeftWidth: k ? 1 : 0,
                              borderLeftColor: c.border,
                            }}
                          >
                            {draw(cell.blocks)}
                          </View>
                        );
                      })}
                    </View>
                  );
                })}
              </View>
            </WideTable>
          );
        case 'code':
          return (
            <ScrollView key={i} horizontal style={{ backgroundColor: c.raised, borderRadius: 6 }}>
              <Text selectable style={{ fontFamily: MONO, fontSize: 13, color: c.text, padding: 10 }}>
                {b.text}
              </Text>
            </ScrollView>
          );
        case 'image':
          return <RemoteImage key={i} src={b.src} href={b.href} />;
        case 'video':
          return <Video key={i} src={b.src} />;
        case 'link':
          return (
            <Text key={i} style={{ color: link, textDecorationLine: 'underline' }} onPress={() => open(b.href)}>
              {b.label}
            </Text>
          );
        case 'quote':
          return (
            <View
              key={i}
              style={{ backgroundColor: c.raised, borderRadius: 6, borderWidth: 1, borderColor: c.border, padding: 10, gap: 6 }}
            >
              <Text
                onPress={
                  b.userName ? () => navigation.push('Member', b.userId ? { id: b.userId } : { userName: b.userName }) : undefined
                }
                style={{ color: b.userName ? link : c.muted, fontSize: 13, fontWeight: '600' }}
              >
                {b.title}
              </Text>
              {draw(b.blocks)}
            </View>
          );
        case 'rule':
          return <View key={i} style={{ height: 1, backgroundColor: c.border }} />;
      }
    });

  return <View style={{ gap: 8 }}>{draw(blocks)}</View>;
}
