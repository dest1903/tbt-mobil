// Reels akışının sırası. Konular son yazılana göre okunur; bir gönderi ancak ondan daha yeni bir gönderinin
// artık gelemeyeceği kesinleşince listeye eklenir. Böylece liste baştan sona en yeniden eskiye sıralı kalır
// ve gösterilmiş bir gönderinin üstüne sonradan yenisi girmez.

export type Media = { kind: 'image' | 'video'; src: string };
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

export type FeedSource = {
  /** Son bir ayda yazılan konular, site sırasıyla (en son yazılan başta, sabitler en başta). */
  recent: () => Promise<FeedTopic[]>;
  /** Forumun bölümleri; daha eski konular bunların listelerinden okunur. */
  areas: () => Promise<number[]>;
  /** Bölümün bir sayfası. Sitede açılış tarihine göre sıralı; burada sayfa içinde son yazılana göre sıralanır. */
  areaPage: (areaId: number, page: number) => Promise<{ topics: FeedTopic[]; pages: number }>;
  /** Konunun son sayfasındaki görselli gönderiler ve o sayfadaki en son mesajın tarihi. */
  topicReels: (t: FeedTopic) => Promise<{ reels: Reel[]; lastDate: string | null; cached?: boolean }>;
  wait: (ms: number) => Promise<void>;
  /** 429 (çok istek) hatası mı. */
  isRateLimit: (e: unknown) => boolean;
};

const GAP_MS = 350;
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
  pending: Reel[];
  bound: string | null;
  stopAt: string | null;
};

export class ReelFeed {
  private phase: 'start' | 'recent' | 'areas' | 'done' = 'start';
  private queue: FeedTopic[] = [];
  private areaList: Area[] = [];
  private seen = new Set<number>();
  private pending: Reel[] = [];
  /** İzlenmiş gönderiler; akış bitince sırayla gösterilir. */
  private again: Reel[] = [];
  private keys = new Set<string>();
  /** Art arda yalnızca izlenmiş gönderi çıkan konu sayısı. */
  private dry = 0;
  /** Henüz okunmamış hiçbir gönderi bu tarihten yeni olamaz. null: sınır yok, hepsi gösterilebilir. */
  private bound: string | null = '9999';
  private stopped = false;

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
      this.pending = st.pending;
      this.keys = new Set(st.pending.map((r) => r.key));
      this.bound = st.bound;
      this.stopAt = st.stopAt;
    } else this.stopAt = opts.stopAt ?? null;
  }

  get hasStop() {
    return this.stopAt !== null;
  }

  private get reachedStop() {
    return this.stopAt !== null && (this.bound === null || this.bound < this.stopAt);
  }

  get finished() {
    if (this.reachedStop) return !this.pending.length;
    return this.phase === 'done' && !this.pending.length && !this.again.length;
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
    while (this.pending.length && (this.bound === null || this.pending[0].date >= this.bound)) ready.push(this.pending.shift()!);
    // İzlenen aralığa gelindi: oradan sonrası önceki oturumun kaydından devam eder.
    if (this.reachedStop) {
      this.pending = [];
      return ready;
    }
    if (this.stopAt === null && this.phase === 'done' && !this.pending.length && this.again.length) {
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

  private async read(t: FeedTopic) {
    for (;;) {
      try {
        const r = await this.src.topicReels(t);
        if (!r.cached) await this.src.wait(GAP_MS);
        return r;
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
      const r = await this.read(t);
      if (r) this.add(r.reels);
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

/**
 * Oturumlar arası Reels akışı. Açılışta en yeniden başlayan bir akış, daha önce izlenen en yeni gönderiye
 * gelince durur; ardından önceki oturumlardan kalan akışlar kaldıkları yerden devam eder. Böylece bir yıl
 * geriye inilmiş olsa bile tekrar açınca izlenen aralık baştan okunmaz.
 */
export class ReelChain {
  private segs: { feed: ReelFeed; viewed: boolean; delivered: Reel[] }[] = [];
  private owner = new Map<string, { viewed: boolean }>();

  constructor(src: FeedSource, skip: (key: string) => boolean, saved: ChainState | null, newestViewed: string | null) {
    const restored = newestViewed ? (saved?.segments ?? []) : [];
    this.segs.push({ feed: new ReelFeed(src, skip, { stopAt: newestViewed }), viewed: false, delivered: [] });
    for (const state of restored) {
      try {
        this.segs.push({ feed: new ReelFeed(src, skip, { state }), viewed: true, delivered: [] });
      } catch {
        // Bozuk ya da eski biçimli kayıt atlanır; akış yine çalışır.
      }
    }
    // Son halka hep sınırsız olmalı ki akış sonsuz sürsün.
    if (this.segs[this.segs.length - 1].feed.hasStop) this.segs.push({ feed: new ReelFeed(src, skip), viewed: false, delivered: [] });
  }

  get finished() {
    return this.segs.every((s) => s.feed.finished);
  }

  stop() {
    this.segs.forEach((s) => s.feed.stop());
  }

  async more(min = 3): Promise<Reel[]> {
    const out: Reel[] = [];
    for (const seg of this.segs) {
      if (out.length >= min) break;
      if (seg.feed.finished) continue;
      const next = await seg.feed.more(min - out.length);
      for (const r of next) this.owner.set(r.key, seg);
      seg.delivered.push(...next);
      out.push(...next);
      if (!seg.feed.finished) break;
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
    let keep = this.segs.filter((s) => s.viewed && !s.feed.finished);
    if (keep.length > MAX_SEGMENTS) keep = [...keep.slice(0, MAX_SEGMENTS - 1), keep[keep.length - 1]];
    return { segments: keep.map((s) => s.feed.save(s.delivered.filter((r) => !isSeen(r.key)))) };
  }
}