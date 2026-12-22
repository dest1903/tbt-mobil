import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { api, ApiError, errorText, formatDate, PmItem } from '../api';
import { plainLines } from '../Html';
import { useSession } from '../session';
import { useTheme } from '../theme';
import { Button } from '../ui';

type Line = { id: number; other: number; mine: boolean; date: string; subject: string; text: string };
type Progress = { done: number; total: number; waiting?: boolean };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const STOPPED = 'durduruldu';

/** Bütün mesajları indirir ve kişi kişi ayrılmış düz metne çevirir. */
async function collect(me: string, alive: () => boolean, report: (p: Progress) => void) {
  let progress: Progress = { done: 0, total: 0 };
  const say = (p: Partial<Progress>) => report((progress = { ...progress, waiting: false, ...p }));
  /** Site art arda çok isteği 429 ile keser; o zaman bir dakika bekleyip sürdürür. */
  const ask = async <T,>(job: () => Promise<T>): Promise<T> => {
    for (;;) {
      if (!alive()) throw new Error(STOPPED);
      try {
        const result = await job();
        await wait(300);
        return result;
      } catch (e) {
        if (!(e instanceof ApiError) || e.status !== 429) throw e;
        say({ waiting: true });
        for (let i = 0; i < 60 && alive(); i++) await wait(1000);
        say({});
      }
    }
  };

  const items = new Map<number, PmItem & { mine: boolean }>();
  for (const box of ['inbox', 'outbox'] as const) {
    for (let page = 1, pages = 1; page <= pages; page++) {
      const r = await ask(() => api.pmBox(box, page));
      pages = r.totalPages;
      for (const m of r.items) items.set(m.id, { ...m, mine: box === 'outbox' });
      say({ total: items.size });
    }
  }

  const names = new Map<number, string>();
  for (const m of items.values()) if (m.otherUserName) names.set(m.otherMemberId, m.otherUserName);
  const lines = new Map<number, Line>();
  let missing = 0;
  // Yeniden eskiye: yeni mesajın zinciri eskilerini de getirir, istek sayısı azalır.
  for (const m of [...items.values()].sort((a, b) => b.postDate.localeCompare(a.postDate))) {
    if (!lines.has(m.id)) {
      try {
        const { chain } = await ask(() => api.pm(m.id));
        for (const x of chain) {
          const mine = x.fromMemberId !== m.otherMemberId;
          const text = plainLines(/<[a-z]/i.test(x.message) ? x.message : x.message.replace(/\r?\n/g, '<br>')).replace(
            /\n/g,
            '\r\n',
          );
          lines.set(x.id, { id: x.id, other: m.otherMemberId, mine, date: x.postDate, subject: x.subject, text });
        }
      } catch (e) {
        // Oturum ya da bağlantı gittiyse yarım dosya verme; tek bir mesaj açılamıyorsa onu not edip sürdür.
        if (!(e instanceof ApiError) || e.status === 401 || e.status === 0) throw e;
      }
      if (!lines.has(m.id)) {
        missing++;
        const text = '[Bu mesajın metni siteden alınamadı]';
        lines.set(m.id, { id: m.id, other: m.otherMemberId, mine: m.mine, date: m.postDate, subject: m.subject, text });
      }
    }
    say({ done: [...items.keys()].filter((id) => lines.has(id)).length });
  }

  const chats = new Map<number, Line[]>();
  for (const l of lines.values()) chats.set(l.other, [...(chats.get(l.other) ?? []), l]);
  const latest = (list: Line[]) => list.reduce((a, l) => (l.date > a ? l.date : a), '');
  const parts = [...chats].sort((a, b) => latest(b[1]).localeCompare(latest(a[1])));
  const now = new Date();
  const out = [
    `TBT Mobil mesaj dökümü: ${me}`,
    `Tarih: ${now.toLocaleDateString('tr-TR')} ${now.toLocaleTimeString('tr-TR').slice(0, 5)}`,
    `${chats.size} kişi, ${lines.size} mesaj${missing ? ` (${missing} mesajın metni alınamadı)` : ''}`,
  ];
  for (const [other, list] of parts) {
    const name = names.get(other) ?? `Silinmiş üye (${other})`;
    out.push('', '='.repeat(40), `${name} (${list.length} mesaj)`, '='.repeat(40));
    for (const l of list.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)) {
      out.push('', `[${formatDate(l.date, false, true)}] ${l.mine ? me : name}`, `Konu: ${l.subject}`, l.text);
    }
  }
  // Baştaki işaret, Windows'un Türkçe harfleri doğru açmasını sağlar.
  return { text: '\uFEFF' + out.join('\r\n') + '\r\n', people: chats.size, messages: lines.size, missing };
}

async function shareFile(text: string) {
  const name = `tbt-mesajlar-${new Date().toISOString().slice(0, 10)}.txt`;
  if (Platform.OS === 'web') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    link.download = name;
    link.click();
    return;
  }
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/plain', UTI: 'public.plain-text', dialogTitle: 'Mesajları kaydet' });
}

export function ExportScreen() {
  const { c } = useTheme();
  const { me } = useSession();
  const alive = useRef(true);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof collect>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const save = async (text: string) => {
    setError(null);
    try {
      await shareFile(text);
    } catch (e) {
      setError(errorText(e));
    }
  };
  const start = async () => {
    setError(null);
    setResult(null);
    setProgress({ done: 0, total: 0 });
    try {
      const r = await collect(
        me?.tahribatUserName ?? 'Ben',
        () => alive.current,
        (p) => alive.current && setProgress(p),
      );
      if (!alive.current) return;
      setResult(r);
      if (r.messages) await save(r.text);
    } catch (e) {
      if (alive.current) setError(errorText(e));
    } finally {
      if (alive.current) setProgress(null);
    }
  };

  const text = { color: c.text, fontSize: 15, lineHeight: 22 };
  const percent = progress?.total ? Math.round((progress.done / progress.total) * 100) : 0;
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, gap: 16 }}>
      <Text style={text}>Gelen ve gönderdiğin bütün mesajlar, kişi kişi ayrılmış tek bir metin dosyasına yazılır.</Text>
      <Text style={{ ...text, color: c.muted }}>
        Okumadığın mesajlar sitede okundu görünebilir. Çok mesajın varsa birkaç dakika sürer; bitene kadar bu ekranda kal.
      </Text>
      {progress ? (
        <View style={{ gap: 10 }}>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.raised, overflow: 'hidden' }}>
            <View style={{ height: 8, width: `${percent}%`, backgroundColor: c.accent }} />
          </View>
          <Text style={text}>
            {progress.waiting
              ? 'Site kısa bir ara istedi, bir dakika içinde sürecek.'
              : progress.done
                ? `${progress.done} / ${progress.total} mesaj alındı`
                : `${progress.total} mesaj bulundu`}
          </Text>
        </View>
      ) : (
        <Button title={result ? 'Yeniden hazırla' : 'Tüm mesajları dışa aktar'} quiet={!!result} onPress={start} />
      )}
      {result && (
        <>
          <Text style={text}>
            {result.messages
              ? `Hazır: ${result.people} kişi, ${result.messages} mesaj.${result.missing ? ` ${result.missing} mesajın metni siteden alınamadı.` : ''}`
              : 'Dışa aktarılacak mesajın yok.'}
          </Text>
          {result.messages > 0 && <Button title="Dosyayı kaydet veya paylaş" onPress={() => save(result.text)} />}
        </>
      )}
      {error && <Text style={{ color: c.danger, lineHeight: 20 }}>{error}</Text>}
    </ScrollView>
  );
}
