// Reels akışının sırası. Konular son yazılana göre okunur; bir gönderi ancak ondan daha yeni bir gönderinin
// artık gelemeyeceği kesinleşince listeye eklenir. Böylece liste baştan sona en yeniden eskiye sıralı kalır
// ve gösterilmiş bir gönderinin üstüne sonradan yenisi girmez.

/** tweet: henüz açılmamış x.com gönderisi (src numarası); gösterilmeden önce usable içinde görsellerine açılır. */
export type Media = { kind: 'image' | 'video' | 'tweet'; src: string };
export type Reel = {
  key: string;
  topicId: number;
  topic: string;
  page: number;
  memberId: number;
  userName: string;
  date: string;
  text: string;
  media: Media[];
  /** Daha önce izlenmiş; yeni gönderi kalmayınca tekrar gösterilir. */
  again?: boolean;
};

/** Okunacak konu. lastPostDate biliniyorsa sıra sınırı ondan, bilinmiyorsa okunan son mesajdan çıkar. */
export type FeedTopic = { id: number; topic: string; messages: number; lastPostDate?: string | null; isStatic?: boolean };

/** Konunun okunmamış önceki parçası. before: içindeki hiçbir mesaj bu tarihten yeni olamaz. */
export type OlderPart = { chunk: number; before: string };
type Part = OlderPart & { t: FeedTopic };

export type TopicReels = { reels: Reel[]; lastDate: string | null; older: OlderPart | null };

export type FeedSource = {
  /** Son bir ayda yazılan konular, site sırasıyla (en son yazılan başta, sabitler en başta). */
  recent: () => Promise<FeedTopic[]>;
  /** Forumun bölümleri; daha eski konular bunların listelerinden okunur. */
  areas: () => Promise<number[]>;
  /** Bölümün bir sayfası. Sitede açılış tarihine göre sıralı; burada sayfa içinde son yazılana göre sıralanır. */
  areaPage: (areaId: number, page: number) => Promise<{ topics: FeedTopic[]; pages: number }>;
  /**
   * Konunun bir parçasındaki (verilmezse sonundaki) görselli gönderiler, en son mesajın tarihi ve varsa önceki parça.
   * Aynı anda birkaç konu istenebilir; istekleri seyreltmek kaynağın işidir.
   */
  topicReels: (t: FeedTopic, chunk?: number) => Promise<TopicReels>;
  /** Gönderiyi yalnızca açılabilen medyasıyla döner; hiçbiri açılmıyorsa null. */
  usable: (r: Reel) => Promise<Reel | null>;
  wait: (ms: number) => Promise<void>;
  /** 429 (çok istek) hatası mı. */
  isRateLimit: (e: unknown) => boolean;
};

const GAP_MS = 350;
/** Son yazılan konulardan bu kadarı aynı anda okunur; sonuçlar yine sırayla işlenir. */
const LANES = 5;
/** Bu kadar konu art arda yalnızca izlenmiş gönderi verirse izlenenler de gösterilmeye başlar. */
const DRY_LIMIT = 15;

type Area = { id: number; page: number; pages: number; buf: FeedTopic[] };

/** Akışın saklanabilir durumu. */
export type FeedState = {
  phase: 'start' | 'recent' | 'areas' | 'done';
  queue: FeedTopic[];
  /** Bölüm tamponu sıkıştırılmış: [konu, mesaj sayısı, son yazı tarihi]. */
  areaList: { id: number; page: number; pages: number; buf: [number, number, string][] }[];
  seen: number[];
  parts: Part[];
  pending: Reel[];
  bound: string | null;
  stopAt: string | null;
};

export class ReelFeed {
  private phase: 'start' | 'recent' | 'areas' | 'done' = 'start';
  private queue: FeedTopic[] = [];
  private areaList: Area[] = [];
  private seen = new Set<number>();
  /** Son 30 günün konularının önceki parçaları; sırası (tarihi) gelince okunur, böylece konu baştan sona taranır. */
  private parts: Part[] = [];
  private pending: Reel[] = [];
  /** İzlenmiş gönderiler; akış bitince sırayla gösterilir. */
  private again: Reel[] = [];
  private keys = new Set<string>();
  /** Art arda yalnızca izlenmiş gönderi çıkan konu sayısı. */
  private dry = 0;
  /** Henüz okunmamış hiçbir konu bu tarihten yeni olamaz. null: okunacak konu kalmadı. */
  private bound: string | null = '9999';
  private stopped = false;
  /** Sırası gelmeden okunmaya başlanan konular. */
  private ahead = new Map<number, Promise<TopicReels | null>>();

  /** Bu tarihten eski gönderilere inince akış biter (daha önce izlenen aralığın başı). */
  private stopAt: string | null = null;

  constructor(
    private src: FeedSource,
    /** true dönen gönderi (izlenmiş) yeni gönderilerin arasında gösterilmez. */
    private skip: (key: string) => boolean = () => false,
    opts: { stopAt?: string | null; state?: FeedState } = {},
  ) {
    const st = opts.state;
    if (st) {
      this.phase = st.phase;
      this.queue = st.queue;
      this.areaList = st.areaList.map((a) => ({
        ...a,
        buf: a.buf.map((b) => {
          if (!Array.isArray(b)) throw new Error('eski kayıt');
          const [id, messages, lastPostDate] = b;
          return { id, topic: '', messages, lastPostDate };
        }),
      }));
      this.seen = new Set(st.seen);
      this.parts = st.parts;
      this.pending = st.pending;
      this.keys = new Set(st.pending.map((r) => r.key));
      this.bound = st.bound;
      this.stopAt = st.stopAt;
    } else this.stopAt = opts.stopAt ?? null;
  }

  get hasStop() {
    return this.stopAt !== null;
  }

  /** Önceki parçaların en yenisi. */
  private get nextPart(): Part | null {
    return this.parts.reduce<Part | null>((m, p) => (!m || p.before > m.before ? p : m), null);
  }

  /** Okunmamış hiçbir gönderi (konu ya da önceki parça) bu tarihten yeni olamaz. null: hepsi gösterilebilir. */
  private get limit(): string | null {
    const part = this.nextPart?.before ?? null;
    return part !== null && (this.bound === null || part > this.bound) ? part : this.bound;
  }

  private get reachedStop() {
    const limit = this.limit;
    return this.stopAt !== null && (limit === null || limit < this.stopAt);
  }

  get finished() {
    if (this.reachedStop) return !this.pending.length;
    return this.phase === 'done' && !this.parts.length && !this.pending.length && !this.again.length;
  }

  /**
   * Kaldığı yerden devam edebilmek için durumu. back: gösterilmiş ama izlenmemiş gönderiler; sıraya geri konur.
   * Bölüm tamponlarındaki konu adları yer kaplamasın diye atılır (gönderide konunun kendi adı kullanılır).
   */
  save(back: Reel[] = []): FeedState {
    const pending = [...back.filter((r) => !this.pending.some((p) => p.key === r.key)), ...this.pending];
    return {
      phase: this.phase,
      queue: this.queue,
      areaList: this.areaList.map((a) => ({
        id: a.id,
        page: a.page,
        pages: a.pages,
        buf: a.buf.map((t) => [t.id, t.messages, t.lastPostDate ?? ''] as [number, number, string]),
      })),
      seen: [...this.seen],
      parts: this.parts,
      pending,
      bound: this.bound,
      stopAt: this.stopAt,
    };
  }

  stop() {
    this.stopped = true;
  }

  /** En az min gönderi gösterilebilir olana dek okur; gösterilecekleri sırayla döner. */
  async more(min = 3): Promise<Reel[]> {
    const out: Reel[] = [];
    while (!this.stopped && out.length < min && !this.finished) {
      await this.step();
      out.push(...this.release());
    }
    return out;
  }

  private release() {
    this.pending.sort((a, b) => b.date.localeCompare(a.date));
    const ready: Reel[] = [];
    // İzlenen aralığın içindeki gönderiler önceki oturumun kaydından gelir; burada verilirse sıra bozulur ve iki kez çıkar.
    const limit = this.reachedStop ? this.stopAt : this.limit;
    while (this.pending.length && (limit === null || this.pending[0].date >= limit)) ready.push(this.pending.shift()!);
    // İzlenen aralığa gelindi: oradan sonrası önceki oturumun kaydından devam eder.
    if (this.reachedStop) {
      this.pending = [];
      return ready;
    }
    if (this.stopAt === null && this.phase === 'done' && !this.parts.length && !this.pending.length && this.again.length) {
      this.again.sort((a, b) => b.date.localeCompare(a.date));
      ready.push(...this.again.splice(0).map((r) => ({ ...r, again: true })));
    }
    return ready;
  }

  private add(reels: Reel[]) {
    let fresh = false;
    let any = false;
    for (const r of reels) {
      if (this.keys.has(r.key)) continue;
      this.keys.add(r.key);
      any = true;
      if (!this.skip(r.key)) {
        fresh = true;
        this.pending.push(r);
      } else if (this.dry >= DRY_LIMIT) {
        // Uzun süre yalnızca izlenmiş gönderi çıktı: beklemek yerine "İzlendi" etiketiyle sırasında göster.
        this.pending.push({ ...r, again: true });
      } else this.again.push(r);
    }
    if (fresh) this.dry = 0;
    else if (any) this.dry++;
  }

  /** Konuyu okur; beklerken kuyruktaki sonraki konuları da okumaya başlar. Kuyruk ve sıra değişmez. */
  private readQueued(t: FeedTopic) {
    const p = this.ahead.get(t.id) ?? this.read(t);
    this.ahead.delete(t.id);
    for (const n of this.queue.slice(0, LANES - 1))
      if (!this.seen.has(n.id) && !this.ahead.has(n.id)) this.ahead.set(n.id, this.read(n));
    return p;
  }

  private async read(t: FeedTopic, chunk?: number): Promise<TopicReels | null> {
    for (;;) {
      try {
        return await this.src.topicReels(t, chunk);
      } catch (e) {
        if (this.src.isRateLimit(e)) {
          await this.src.wait(30000);
          if (this.stopped) return null;
          continue;
        }
        return null; // Açılamayan (gizli, silinmiş) konu atlanır.
      }
    }
  }

  private async step() {
    const part = this.nextPart;
    if (part && (this.bound === null || part.before >= this.bound)) {
      const r = await this.read(part.t, part.chunk);
      if (!r && this.stopped) return;
      this.parts = this.parts.filter((p) => p !== part);
      if (r) this.add(r.reels);
      // Açılamayan parça atlanır, ondan öncekiler yine okunur.
      const older = r ? r.older : part.chunk > 1 ? { chunk: part.chunk - 1, before: part.before } : null;
      if (older) this.parts.push({ ...older, t: part.t });
      return;
    }
    if (this.phase === 'start') {
      const list = await this.src.recent();
      // Sabit konular sırayı bozar: önce onlar okunur ama sınırı değiştirmezler.
      this.queue = [...list.filter((t) => t.isStatic), ...list.filter((t) => !t.isStatic)];
      this.phase = 'recent';
      return;
    }
    if (this.phase === 'recent') {
      const t = this.queue.shift();
      if (!t) {
        this.phase = 'areas';
        await this.startAreas();
        return;
      }
      if (this.seen.has(t.id)) return;
      this.seen.add(t.id);
      const r = await this.readQueued(t);
      if (r) this.add(r.reels);
      if (r?.older) this.parts.push({ ...r.older, t });
      if (!t.isStatic && r?.lastDate && (this.bound === null || r.lastDate < this.bound)) this.bound = r.lastDate;
      return;
    }
    if (this.phase === 'areas') {
      const head = await this.nextAreaTopic();
      if (!head) {
        this.phase = 'done';
        this.bound = null;
        return;
      }
      if (!this.seen.has(head.id)) {
        this.seen.add(head.id);
        const r = await this.read(head);
        if (r) this.add(r.reels);
      }
      this.bound = this.areaBound();
    }
  }

  private async startAreas() {
    const ids = await this.src.areas();
    for (const id of ids) {
      if (this.stopped) return;
      try {
        const p = await this.src.areaPage(id, 1);
        this.areaList.push({ id, page: 1, pages: p.pages, buf: p.topics.filter((t) => t.lastPostDate && !t.isStatic).sort((x, y) => y.lastPostDate!.localeCompare(x.lastPostDate!)) });
      } catch {
        // Açılamayan bölüm atlanır.
      }
      await this.src.wait(GAP_MS);
    }
    // Eski sabit konular atlanır: bölüm listesinde tarihleri sırasız başta durur.
    this.bound = this.areaBound();
  }

  /** Bütün bölümlerin sıradaki konularından en son yazılanı. */
  private async nextAreaTopic(): Promise<FeedTopic | null> {
    for (const a of this.areaList) {
      if (!a.buf.length && a.page < a.pages) {
        try {
          const p = await this.src.areaPage(a.id, ++a.page);
          a.buf = p.topics.filter((t) => t.lastPostDate && !t.isStatic).sort((x, y) => y.lastPostDate!.localeCompare(x.lastPostDate!));
        } catch {
          a.page = a.pages;
        }
        await this.src.wait(GAP_MS);
      }
    }
    let best: Area | null = null;
    for (const a of this.areaList) if (a.buf.length && (!best || a.buf[0].lastPostDate! > best.buf[0].lastPostDate!)) best = a;
    return best ? best.buf.shift()! : null;
  }

  private areaBound(): string | null {
    let top: string | null = null;
    for (const a of this.areaList) {
      const d = a.buf[0]?.lastPostDate;
      if (d && (!top || d > top)) top = d;
      // Tamponu boş ama sayfası kalan bölümün sıradaki konusu bilinmiyor; o bölüm en fazla son okunanı kadar yeni olabilir.
    }
    const unknown = this.areaList.some((a) => !a.buf.length && a.page < a.pages);
    if (unknown) return this.bound; // sınırı gevşetme
    return top;
  }
}

/** Saklanan akış zinciri. */
export type ChainState = { segments: FeedState[] };

const MAX_SEGMENTS = 3;

/** waiting: sırası gelmiş, medyası denetlenen gönderiler. */
type Segment = { feed: ReelFeed; viewed: boolean; delivered: Reel[]; waiting: { reel: Reel; check: Promise<Reel | null> }[] };
const segment = (feed: ReelFeed, viewed: boolean): Segment => ({ feed, viewed, delivered: [], waiting: [] });
const isDone = (s: Segment) => s.feed.finished && !s.waiting.length;

/**
 * Oturumlar arası Reels akışı. Açılışta en yeniden başlayan bir akış, daha önce izlenen en yeni gönderiye
 * gelince durur; ardından önceki oturumlardan kalan akışlar kaldıkları yerden devam eder. Böylece bir yıl
 * geriye inilmiş olsa bile tekrar açınca izlenen aralık baştan okunmaz.
 */
export class ReelChain {
  private segs: Segment[] = [];
  private owner = new Map<string, { viewed: boolean }>();
  private stopped = false;

  constructor(private src: FeedSource, skip: (key: string) => boolean, saved: ChainState | null, newestViewed: string | null) {
    const restored = newestViewed ? (saved?.segments ?? []) : [];
    this.segs.push(segment(new ReelFeed(src, skip, { stopAt: newestViewed }), false));
    for (const state of restored) {
      try {
        this.segs.push(segment(new ReelFeed(src, skip, { state }), true));
      } catch {
        // Bozuk ya da eski biçimli kayıt atlanır; akış yine çalışır.
      }
    }
    // Son halka hep sınırsız olmalı ki akış sonsuz sürsün.
    if (this.segs[this.segs.length - 1].feed.hasStop) this.segs.push(segment(new ReelFeed(src, skip), false));
  }

  get finished() {
    return this.segs.every(isDone);
  }

  stop() {
    this.stopped = true;
    this.segs.forEach((s) => s.feed.stop());
  }

  async more(min = 3): Promise<Reel[]> {
    const out: Reel[] = [];
    for (const seg of this.segs) {
      while (!this.stopped && out.length < min && !isDone(seg)) {
        // Denetimler birlikte yürür ama baştaki hazır olunca hemen verilir; yavaş bir bağlantı öndekileri bekletmez.
        const head = seg.waiting[0];
        if (head) {
          const reel = await head.check;
          seg.waiting.shift();
          if (reel) {
            seg.delivered.push(reel);
            out.push(reel);
          }
          continue;
        }
        // Sonradan yeni mesaj yazılan konu önceki halkanın sırasında da olabilir: verilmiş gönderi tekrar verilmez.
        const found = (await seg.feed.more(min - out.length)).filter((r) => !this.owner.has(r.key));
        for (const r of found) {
          this.owner.set(r.key, seg);
          seg.waiting.push({ reel: r, check: this.src.usable(r).catch(() => null) });
        }
      }
      if (this.stopped || out.length >= min) break;
    }
    return out;
  }

  /** Gönderi gerçekten izlendi: o halka saklanmaya değer. */
  viewed(key: string) {
    const seg = this.owner.get(key);
    if (seg) seg.viewed = true;
  }

  /** Durumu saklar; gösterilip izlenmeyen gönderiler sıraya geri konur. */
  save(isSeen: (key: string) => boolean): ChainState {
    let keep = this.segs.filter((s) => s.viewed && !isDone(s));
    if (keep.length > MAX_SEGMENTS) keep = [...keep.slice(0, MAX_SEGMENTS - 1), keep[keep.length - 1]];
    return { segments: keep.map((s) => s.feed.save([...s.delivered.filter((r) => !isSeen(r.key)), ...s.waiting.map((w) => w.reel)])) };
  }
}