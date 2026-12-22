import { File } from 'expo-file-system';
import { parseDocument } from 'htmlparser2';
import { Platform } from 'react-native';

export const SITE = 'https://www.tahribat.com';
// Site CORS başlığı vermediği için web önizlemesi, sayfayı sunan vekil sunucu üzerinden gider.
const API = Platform.OS === 'web' ? '' : SITE;

export type Page<T> = { items: T[]; page: number; pageSize: number; totalCount: number; totalPages: number };
export type ForumArea = {
  id: number;
  topic: string;
  icon: string | null;
  infoText: string | null;
  locked: boolean;
  folderCount: number;
  messageCount: number;
  lastPostDate: string | null;
  lastPostMemberId: number | null;
  lastPostMemberUserName: string | null;
  lastPostTopicId: number | null;
};
export type ForumCategory = { id: number; topic: string; areas: ForumArea[] };
export type TopicItem = {
  id: number;
  topic: string;
  memberId: number;
  userName: string;
  lastPostDate: string | null;
  postDate: string;
  messageCount: number;
  hit: number;
  locked: boolean;
  staticPost: boolean;
  privatePost: boolean;
};
export type ActiveTopic = {
  id: number;
  topic: string;
  userName: string;
  hits: number;
  messages: number;
  isStatic: boolean;
  locked: boolean;
  isPrivate: boolean;
};
export type Post = {
  messageId: number | null;
  memberId: number;
  userName: string;
  noun: string | null;
  isBanned: boolean;
  html: string;
  postDate: string;
  editedDate: string | null;
  signature: string | null;
};
export type TopicDetails = {
  id: number;
  topic: string;
  areaTitle: string;
  locked: boolean;
  areaLocked: boolean;
  staticPost: boolean;
  privatePost: boolean;
  totalPosts: number;
  posts: Post[];
  tags: string[];
};
export type DocItem = {
  id: number;
  title: string;
  spot: string | null;
  imageLink: string | null;
  postDate: string;
  hit: number;
  userName: string;
};
export type DocDetails = DocItem & { html: string; categoryName: string; authorMemberId: number; sourceLink: string | null };
export type Member = {
  memberId: number;
  userName: string;
  info: string | null;
  signature: string | null;
  membershipStarted: string;
  lastLoginDate: string | null;
  loginCount: number;
  roles: string[];
};
export type Membership = { isTahribatMember: boolean; memberId: number | null; tahribatUserName: string | null; roles: string[] };
export type PmItem = {
  id: number;
  subject: string;
  otherMemberId: number;
  otherUserName: string | null;
  postDate: string;
  isRead: boolean;
};
export type PmChainItem = {
  id: number;
  subject: string;
  message: string;
  postDate: string;
  fromMemberId: number;
  toMemberId: number;
  isRead: boolean;
};
export type PmDetails = { id: number; subject: string; chain: PmChainItem[] };
export type OnlineUser = { memberId: number; userName: string; lastActivity: string; device: string };
export type RuleCategory = { id: number; name: string; note: string | null; rules: { id: number; html: string }[] };

export type DocCategory = { id: number; name: string; totalCount: number };
export type TagDetails = {
  topics: Page<Omit<TopicItem, 'memberId' | 'userName'> & { ownerMemberId: number; ownerUserName: string }>;
  documents: Page<DocItem>;
  memberPage: Page<{ memberId: number; userName: string }>;
};
export type Medal = { id: number; name: string; description: string; bigPicture: string };
export type MedalAward = {
  historyId: number;
  memberId: number;
  userName: string;
  medalName: string;
  smallPicture: string;
  reason: string;
  postDate: string;
};
export type MemberHit = { memberId: number; userName: string; noun: string | null };
/** Kaydederken alınan alanların tamamı geri gönderilir; ekranda olmayanlar değişmeden kalır. */
export type Profile = {
  userName: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  phone: string | null;
  sex: number;
  education: number;
  noun: string | null;
  signature: string | null;
  info: string | null;
  avatarId: number;
};
export type Invitation = {
  id: number;
  invitedEmail: string;
  createdUtc: string;
  expiresUtc: string;
  acceptedUtc: string | null;
  revokedUtc: string | null;
  acceptedUserName: string | null;
};
export type Invitations = {
  availableInvitations: number;
  invitations: Invitation[];
  sponsoredMembers: { memberId: number; userName: string }[];
};
/** Telefondan seçilen resim. file yalnızca web önizlemesinde vardır. */
export type Picture = { uri: string; name: string; type: string; file?: Blob };

export type Notification = {
  notificationId: string;
  title: string;
  body: string;
  actionUrl: string | null;
  createdAtUtc: string;
  readAtUtc: string | null;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function send(path: string, init: RequestInit = {}, timeout = 25000) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout);
  try {
    return await fetch(API + path, { credentials: 'include', ...init, signal: abort.signal });
  } catch {
    throw new ApiError(0, 'Bağlantı kurulamadı. İnternetini kontrol et.');
  } finally {
    clearTimeout(timer);
  }
}

async function fail(res: Response): Promise<never> {
  let message = '';
  try {
    const body = JSON.parse(await res.text());
    message = typeof body === 'string' ? body : body.detail || body.title || '';
  } catch {
    // Gövde JSON değil; aşağıdaki genel mesaj kullanılır.
  }
  throw new ApiError(res.status, message || `Sunucu hatası (${res.status}).`);
}

async function get<T>(path: string): Promise<T> {
  const res = await send(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) return fail(res);
  return res.json();
}

async function getHtml(path: string) {
  const res = await send(path);
  if (!res.ok) return fail(res);
  return res.text();
}

// --- Yazma istekleri: site, sayfaya gömdüğü CSRF belirtecini X-CSRF-TOKEN başlığında bekliyor ---

let csrf: string | null = null;
export const resetCsrf = () => {
  csrf = null;
};

async function csrfToken() {
  if (csrf) return csrf;
  const html = await getHtml('/');
  const tag =
    html.match(/<meta[^>]*tbt-antiforgery-token[^>]*>/i)?.[0].match(/content="([^"]+)"/i) ??
    html.match(/<input[^>]*__RequestVerificationToken[^>]*>/i)?.[0].match(/value="([^"]+)"/i);
  if (!tag) throw new ApiError(0, 'Güvenlik belirteci alınamadı. Tekrar dene.');
  csrf = tag[1];
  return csrf;
}

async function write(method: string, path: string, body?: unknown): Promise<Response> {
  const form = body instanceof FormData ? body : null;
  const attempt = async () => {
    const headers = { Accept: 'application/json', 'X-CSRF-TOKEN': await csrfToken() };
    // Dosya gönderirken içerik türünü (ayraçla birlikte) fetch kendisi yazar.
    if (form) return send(path, { method, headers, body: form }, 120000);
    return send(path, { method, headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  };
  let res = await attempt();
  if (res.status === 400) {
    // 400 = işlenmedi; belirteç eskimiş olabilir, tazeleyip bir kez daha dene.
    resetCsrf();
    res = await attempt();
  }
  if (!res.ok) return fail(res);
  return res;
}

/**
 * Şikâyet türünün sayısal kodu API tanımında yazmıyor. Tahmin edilirse şikâyet başka içeriğe gidebilir;
 * bu yüzden kod, sitenin konu sayfasındaki kendi "şikâyet et" bağlantısından bir kez okunur.
 */
const reportTypes: { topic?: number; message?: number } = {};
async function reportType(topicId: number, kind: 'topic' | 'message') {
  if (reportTypes[kind] === undefined) {
    const links = (await getHtml(`/forum/konu-${topicId}/1`)).match(/<[^>]*forum-report-post[^>]*>/gi) ?? [];
    for (const link of links) {
      const type = link.match(/data-asset-type="(\d+)"/i)?.[1];
      const asset = link.match(/data-asset-id="(\d+)"/i)?.[1];
      if (type && asset) reportTypes[Number(asset) === topicId ? 'topic' : 'message'] = Number(type);
    }
  }
  const type = reportTypes[kind];
  if (type === undefined) throw new ApiError(0, 'Bu mesaj uygulamadan şikâyet edilemiyor. Siteden dene.');
  return type;
}

// --- Uç noktalar ---

export const PAGE_SIZE = 20;

export const api = {
  forum: () => get<ForumCategory[]>('/api/forum'),
  /** Bölümün konuları; site açılış tarihine göre sıralı veriyor. */
  topics: (areaId: number, page: number, pageSize = PAGE_SIZE) =>
    get<Page<TopicItem>>(`/api/forum/areas/${areaId}/topics?page=${page}&pageSize=${pageSize}`),
  topic: (id: number, page: number) => get<TopicDetails>(`/api/forum/topics/${id}?page=${page}&pageSize=${PAGE_SIZE}`),
  /** Konunun tek bir mesajı; n=1 açılış mesajıdır. */
  topicPost: (id: number, n: number) => get<TopicDetails>(`/api/forum/topics/${id}?page=${n}&pageSize=1`),
  activeTopics: async (hours: number) => parseActiveTopics(await getHtml(`/forum/active-topics?hours=${hours}`)),
  reply: async (topicId: number, html: string) => {
    const res = await write('POST', `/api/forum/topics/${topicId}/messages`, { html });
    return ((await res.json()) as { messageId: number }).messageId;
  },
  preferences: (topicId: number) =>
    get<{ isFavorite: boolean; isSubscribed: boolean }>(`/api/forum/topics/${topicId}/preferences`),
  setPreference: async (topicId: number, kind: 'favorite' | 'subscription', enabled: boolean) => {
    await write('PUT', `/api/forum/topics/${topicId}/${kind}`, { enabled });
  },
  lockTopic: async (topicId: number, locked: boolean) => {
    await write('PATCH', `/api/forum/topics/${topicId}/lock`, { locked });
  },
  pinTopic: async (topicId: number, isStatic: boolean) => {
    await write('PATCH', `/api/forum/topics/${topicId}/static`, { isStatic });
  },
  // Aynı uç iki iş yapar: messageId boşsa konunun tamamı silinir. Karışmasın diye iki ayrı işlev.
  deleteTopic: async (topicId: number, reason: string) => {
    await write('DELETE', `/api/forum/topics/${topicId}`, { messageId: null, reason });
  },
  deleteMessage: async (topicId: number, messageId: number, reason: string) => {
    if (!messageId) throw new ApiError(0, 'Silinecek mesaj belirlenemedi.');
    await write('DELETE', `/api/forum/topics/${topicId}`, { messageId, reason });
  },
  /** messageId boşsa konunun açılış mesajı şikâyet edilir. */
  report: async (topicId: number, messageId: number | null, reason: string) => {
    const assetType = await reportType(topicId, messageId === null ? 'topic' : 'message');
    try {
      await write('POST', '/api/forum/reports', { assetType, assetId: messageId ?? topicId, reason });
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) throw new ApiError(409, 'Bu mesajı daha önce şikâyet ettin.');
      throw e;
    }
  },
  /** Resmi siteye yükler, adresini verir. */
  uploadPicture: async (p: Picture) => {
    const form = new FormData();
    if (p.file) form.append('file', p.file, p.name);
    // Expo'nun fetch'i { uri } biçimini kabul etmez; içerik bytes() ile verilir.
    else form.append('file', { name: p.name, type: p.type, bytes: () => new File(p.uri).bytes() } as any);
    const { location } = (await (await write('POST', '/api/files/tinymce', form)).json()) as { location?: string };
    if (!location) throw new ApiError(0, 'Resim yüklenemedi.');
    return location;
  },
  /** Yönetim sayfası açılıyor mu? Yetkisizi site başka sayfaya yönlendirir. */
  canManage: async () => {
    const res = await send('/Mgmt');
    return res.ok && /\/Mgmt\/?$/i.test(res.url.split('?')[0]);
  },
  messagePage: (topicId: number, messageId: number) =>
    get<number>(`/api/forum/topics/${topicId}/messages/${messageId}/page?pageSize=${PAGE_SIZE}`),
  docs: (type: number, page: number) => get<Page<DocItem>>(`/api/documents?type=${type}&page=${page}&pageSize=20`),
  docCategories: (type: number) => get<DocCategory[]>(`/api/documents/categories?type=${type}&itemsPerCategory=1`),
  docsIn: async (categoryId: number, type: number, page: number) =>
    (await get<{ documents: Page<DocItem> }>(`/api/documents/categories/${categoryId}?type=${type}&page=${page}&pageSize=20`))
      .documents,
  doc: (id: number) => get<DocDetails>(`/api/documents/${id}`),
  member: (id: number) => get<Member>(`/api/members/${id}`),
  memberPage: async (name: string) => parseMember(await getHtml(`/Members/${encodeURIComponent(name)}`)),
  notifications: () => get<Notification[]>('/api/notifications?limit=50'),
  readNotification: async (id: string) => {
    await write('POST', `/api/notifications/${encodeURIComponent(id)}/read`);
  },
  readAllNotifications: async () => {
    await write('POST', '/api/notifications/mark-read');
  },
  subscriptions: (page: number) =>
    get<Page<{ topicId: number; topic: string; registeredAt: string }>>(`/api/forum/subscriptions?page=${page}`),
  popularTags: () => get<{ id: number; name: string; matchCount: number }[]>('/api/tags/popular?count=80'),
  tag: (name: string, kind: 'topic' | 'document' | 'member', page: number) =>
    get<TagDetails>(`/api/tags/${encodeURIComponent(name)}?${kind}Page=${page}`),
  medals: () => get<Medal[]>('/api/medals'),
  medalHistory: () => get<MedalAward[]>('/api/medals/history'),
  giveMedal: async (medalId: number, memberName: string, reason: string) => {
    await write('POST', '/api/medals/assignments', { medalId, memberName, reason });
  },
  faq: () => get<{ id: number; question: string; answer: string }[]>('/api/site-content/faq'),
  memberByName: (name: string) => get<Member>(`/api/members/by-name/${encodeURIComponent(name)}`),
  /** Adı yazılan harflerle eşleşen üyeler; giriş ister, en az iki harf. */
  searchMembers: (query: string) => get<MemberHit[]>(`/api/members/autocomplete?query=${encodeURIComponent(query)}`),
  profile: () => get<Profile>('/api/community-membership/profile'),
  saveProfile: async (p: Profile) => {
    const { userName, firstName, lastName, birthDate, phone, sex, education, noun, signature, info, avatarId } = p;
    await write('PUT', '/api/community-membership/profile', {
      userName,
      firstName,
      lastName,
      birthDate,
      phone,
      sex,
      education,
      noun,
      signature,
      info,
      avatarId,
    });
  },
  invitations: () => get<Invitations>('/api/community-membership/invitations'),
  invite: async (email: string) => {
    await write('POST', '/api/community-membership/invitations', { email });
  },
  revokeInvitation: async (id: number) => {
    await write('DELETE', `/api/community-membership/invitations/${id}`);
  },
  rules: () => get<RuleCategory[]>('/api/site-content/rules'),
  membership: () => get<Membership>('/api/community-membership'),
  online: async () => parseOnline(await getHtml('/ActiveUsers?members=true&fragment=true')),
  pmBox: (box: 'inbox' | 'outbox', page: number, search = '') =>
    get<Page<PmItem>>(
      `/api/private-messages/${box}?page=${page}&pageSize=50${search ? `&search=${encodeURIComponent(search)}` : ''}`,
    ),
  pm: (id: number) => get<PmDetails>(`/api/private-messages/${id}`),
  sendPm: async (recipient: string, subject: string, message: string, replyTo: number | null) => {
    await write('POST', '/api/private-messages', { recipient, subject, message, replyTo });
  },
  deletePms: async (messageIds: number[], fromInbox: boolean) => {
    if (messageIds.length) await write('DELETE', '/api/private-messages', { messageIds, fromInbox });
  },
  /** Sitenin forum araması; yalnızca üyelere açık. */
  search: async (query: string, page: number) =>
    parseTopicLinks(
      await getHtml(`/Search?search=${encodeURIComponent(query)}&Action=Ara&Sayfa=${page}`),
      true,
    ),
  favourites: async (page: number) => parseTopicLinks(await getHtml(`/Forum/MyFavourites?Sayfa=${page}`), true),
  myTopics: async (page: number) => parseTopicLinks(await getHtml(`/Forum/Konularim?Sayfa=${page}`), true),
  /** Konu içinde arama için büyük sayfalar; site 100'e kadar veriyor. */
  topicChunk: (id: number, page: number) => get<TopicDetails>(`/api/forum/topics/${id}?page=${page}&pageSize=100`),
  newTopicForm: async (areaId: number) => {
    const res = await send(`/Forum/NewTopic?ForumTopFolderId=${areaId}`);
    if (!res.ok) return fail(res);
    if (/\/Account\/Login/i.test(res.url)) throw new ApiError(401, 'Konu açmak için giriş yapmalısın.');
    return parseNewTopicForm(await res.text(), res.url || `${SITE}/Forum/NewTopic?ForumTopFolderId=${areaId}`);
  },
  /** Konuyu açar, yeni konunun numarasını verir. */
  postNewTopic: async (form: NewTopicForm, title: string, html: string, tags: string) => {
    const body = new URLSearchParams();
    for (const f of form.fields) {
      const value = f.name === form.title ? title : f.name === form.body ? html : f.name === form.tags ? tags : f.value;
      body.append(f.name, value);
    }
    const res = await send(form.action.replace(SITE, API), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-CSRF-TOKEN': form.token ?? (await csrfToken()) },
      body: body.toString(),
    }, 60000);
    if (!res.ok) return fail(res);
    const id = topicIdOf(res.url);
    if (id) return id;
    // Site formu hatayla geri döndürdü; nedenini sayfadan oku.
    const page = parseDocument(await res.text());
    const hasClass = (name: string) => (n: any) => ` ${n.attribs?.class ?? ''} `.includes(` ${name} `);
    const errors = [...find(page, hasClass('validation-summary-errors')), ...find(page, hasClass('field-validation-error'))]
      .map(clean)
      .filter(Boolean);
    const link = byTag(page, 'a').map((a) => topicIdOf(a.attribs.href ?? '')).find(Boolean);
    if (!errors.length && link) return link;
    throw new ApiError(0, errors.join(' ') || 'Konu açılamadı. Sitede deneyebilirsin.');
  },
  logout: async () => {
    const token = await csrfToken();
    const res = await send('/Account/Logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-CSRF-TOKEN': token },
      body: `__RequestVerificationToken=${encodeURIComponent(token)}`,
    });
    resetCsrf();
    if (!res.ok) return fail(res);
  },
};

// --- JSON ucu olmayan sayfalar HTML'den okunur ---

function find(node: any, test: (n: any) => boolean, out: any[] = []): any[] {
  for (const child of node.children ?? []) {
    if (test(child)) out.push(child);
    find(child, test, out);
  }
  return out;
}
const byTag = (node: any, name: string) => find(node, (n) => n.name === name);
const textOf = (node: any): string =>
  node?.type === 'text' ? node.data : node?.name === 'br' ? ' · ' : (node?.children ?? []).map(textOf).join('');
const clean = (node: any) => textOf(node).replace(/\s+/g, ' ').trim();

export function parseOnline(html: string): OnlineUser[] {
  const users: OnlineUser[] = [];
  for (const row of byTag(parseDocument(html), 'tr')) {
    const cells = byTag(row, 'td');
    const avatar = byTag(row, 'img').find((n) => /\/api\/members\/\d+\/avatar/.test(n.attribs.src ?? ''));
    const link = byTag(row, 'a').find((n) => (n.attribs.href ?? '').startsWith('/Members/'));
    if (!avatar || !link) continue;
    users.push({
      memberId: Number(avatar.attribs.src.match(/members\/(\d+)/)[1]),
      userName: clean(link),
      lastActivity: clean(cells[2]),
      device: clean(cells[4]),
    });
  }
  return users;
}

export type MemberTopic = { id: number; topic: string; date: string };
export type MemberPage = {
  title: string;
  photo: string | null;
  facts: { name: string; value: string }[];
  tags: string[];
  medals: { image: string; name: string }[];
  opened: MemberTopic[];
  replied: MemberTopic[];
  /** Kefil olduğu üyelerin adları. */
  sponsored: string[];
};

/** API yalnızca temel bilgileri verir; profilin geri kalanı üye sayfasından okunur. */
export function parseMember(html: string): MemberPage {
  const doc = parseDocument(html);
  const hasClass = (name: string) => (n: any) => ` ${n.attribs?.class ?? ''} `.includes(` ${name} `);
  const info = find(doc, hasClass('infotable'))[0];
  const facts = (info ? byTag(info, 'tr') : [])
    .map((row) => byTag(row, 'td'))
    .filter((cells) => cells.length === 2)
    .map((cells) => ({ name: clean(cells[0]), value: clean(cells[1]) }))
    .filter((f) => f.value && f.name !== 'Kullanıcı Adı');
  const topics = (table: any): MemberTopic[] =>
    (table ? byTag(table, 'tr') : []).flatMap((row) => {
      const link = byTag(row, 'a')[0];
      const id = Number(link?.attribs.href?.match(/-(\d+)(?:\/\d+)?$/)?.[1]);
      return id ? [{ id, topic: clean(link), date: clean(byTag(row, 'td')[2]).replace(/\s+\d+:\d+$/, '') }] : [];
    });
  const tables = find(doc, hasClass('profile-activity'));
  const table = (word: RegExp) => tables.find((n) => word.test(clean(byTag(n, 'caption')[0])));
  return {
    title: clean(byTag(doc, 'h1')[0]).match(/^\((.*?)\)/)?.[1] ?? '',
    photo: find(doc, (n) => n.attribs?.id === 'MemberImg')[0]?.attribs.src ?? null,
    facts,
    tags: find(doc, hasClass('tagitem')).map(clean),
    medals: byTag(doc, 'img')
      .filter((n) => /\/Madal\//i.test(n.attribs.src ?? ''))
      .map((n) => ({ image: absolute(n.attribs.src), name: n.attribs.alt ?? 'Madalya' })),
    opened: topics(table(/açtığı/)),
    replied: topics(table(/mesaj/)),
    sponsored: find(doc, hasClass('profile-sponsorships-panel'))
      .flatMap((n) => byTag(n, 'a'))
      .filter((n) => /^\/Members\//i.test(n.attribs.href ?? ''))
      .map(clean),
  };
}

export function parseActiveTopics(html: string): ActiveTopic[] {
  const table = find(parseDocument(html), (n) => n.attribs?.id === 'activeTopicsBig')[0];
  if (!table) return [];
  const topics: ActiveTopic[] = [];
  for (const row of byTag(table, 'tr')) {
    const cells = byTag(row, 'td');
    const link = byTag(row, 'a').find((n) => /^\/forum\/.*-\d+/i.test(n.attribs.href ?? ''));
    if (!link || cells.length < 4) continue;
    const folder = byTag(row, 'img').find((n) => /icon\/Folder\//i.test(n.attribs.src ?? ''))?.attribs.src ?? '';
    const stats = clean(cells[3]);
    const count = (re: RegExp) => Number((stats.match(re)?.[1] ?? '0').replace(/\./g, ''));
    topics.push({
      id: Number(link.attribs.href.match(/-(\d+)(?:\/\d+)?(?:[?#].*)?$/)?.[1]),
      topic: clean(link),
      userName: clean(cells[1]),
      hits: count(/([\d.]+)\s*Hit/i),
      messages: count(/([\d.]+)\s*Mesaj/i),
      // Sayfada yazı yok; durum yalnızca klasör simgesinin adından anlaşılıyor.
      isStatic: /static/i.test(folder),
      locked: /lock/i.test(folder),
      isPrivate: /private/i.test(folder),
    });
  }
  return topics.filter((t) => t.id);
}

/** Konu adresinden numara; bölüm sayfaları (mevzu-) konu değildir. */
export function topicIdOf(url: string) {
  const m = url.match(/\/forum\/(?!mevzu-)[^/?#"]*-(\d+)(?:\/\d+)?(?:[?#].*)?$/i);
  return m ? Number(m[1]) : 0;
}

export type TopicLink = { id: number; topic: string; note: string; page: number };

/**
 * Arama, favoriler gibi JSON ucu olmayan listelerden konu bağlantıları.
 * main: yalnızca sayfanın içerik bölümüne bak (menüdeki bağlantılar karışmasın).
 */
export function parseTopicLinks(html: string, main = false): { items: TopicLink[]; pages: number } {
  const doc = parseDocument(html);
  const hasClass = (name: string) => (n: any) => ` ${n.attribs?.class ?? ''} `.includes(` ${name} `);
  const root = (main && (find(doc, (n) => n.name === 'main')[0] ?? find(doc, hasClass('main-content'))[0])) || doc;
  if (/giriş yapmalısınız/i.test(clean(byTag(root, 'h1')[0]))) throw new ApiError(401, 'Bu bölüm için giriş yapmalısın.');
  const items: TopicLink[] = [];
  const seen = new Set<number>();
  for (const a of byTag(root, 'a')) {
    const href = a.attribs.href ?? '';
    const id = topicIdOf(href);
    const topic = clean(a);
    if (!id || !topic || seen.has(id)) continue;
    seen.add(id);
    // Bağlantının bulunduğu satırdaki diğer yazılar (yazan, tarih, sayılar) not olarak.
    let row = a.parent;
    while (row && row.name !== 'tr' && row.name !== 'li' && !hasClass('search-result')(row)) row = row.parent;
    const note = row ? clean(row).replace(topic, '').replace(/\s*·\s*/g, ' · ').trim().slice(0, 140) : '';
    items.push({ id, topic, note, page: Number(href.match(/-\d+\/(\d+)/)?.[1] ?? 1) });
  }
  const pages = Math.max(
    1,
    ...byTag(root, 'a').map((a) => Number((a.attribs.href ?? '').match(/[?&]Sayfa=(\d+)/i)?.[1] ?? 0)),
  );
  return { items, pages };
}

export type NewTopicForm = {
  action: string;
  fields: { name: string; value: string }[];
  title: string;
  body: string;
  tags: string | null;
  token: string | null;
};

/** Sitenin yeni konu formu; alan adları sayfadan okunur, gönderirken hepsi aynen geri yollanır. */
export function parseNewTopicForm(html: string, url: string): NewTopicForm {
  const doc = parseDocument(html);
  const form = find(doc, (n) => n.name === 'form' && /post/i.test(n.attribs?.method ?? '') && byTag(n, 'textarea').length > 0)[0];
  if (!form) throw new ApiError(0, 'Yeni konu formu bulunamadı.');
  const fields: { name: string; value: string }[] = [];
  const texts: string[] = [];
  const areas: string[] = [];
  for (const n of find(form, (k) => k.name === 'input' || k.name === 'textarea' || k.name === 'select')) {
    const name = n.attribs?.name;
    if (!name) continue;
    const type = (n.attribs.type ?? 'text').toLowerCase();
    if (n.name === 'input') {
      if (['submit', 'button', 'file', 'image', 'reset'].includes(type)) continue;
      if ((type === 'checkbox' || type === 'radio') && n.attribs.checked === undefined) continue;
      fields.push({ name, value: n.attribs.value ?? (type === 'checkbox' ? 'on' : '') });
      if (type === 'text' || type === 'search') texts.push(name);
    } else if (n.name === 'textarea') {
      fields.push({ name, value: textOf(n) });
      areas.push(name);
    } else {
      const options = byTag(n, 'option');
      const chosen = options.find((o) => o.attribs.selected !== undefined) ?? options[0];
      fields.push({ name, value: chosen ? (chosen.attribs.value ?? clean(chosen)) : '' });
    }
  }
  const pick = (list: string[], re: RegExp) => list.find((n) => re.test(n)) ?? null;
  const title = pick(texts, /title|topic|konu|baslik|başlık|subject|name/i) ?? texts.find((n) => !/tag|etiket/i.test(n)) ?? null;
  const body = pick(areas, /message|mesaj|content|icerik|içerik|body|text|html/i) ?? areas[0] ?? null;
  if (!title || !body) throw new ApiError(0, 'Yeni konu formunun alanları tanınamadı.');
  const tags = pick(texts.concat(fields.map((f) => f.name)), /tag|etiket/i);
  const action = form.attribs.action ? absolute(form.attribs.action) : url;
  const token = fields.find((f) => f.name === '__RequestVerificationToken')?.value ?? null;
  return { action, fields, title, body, tags: tags === title ? null : tags, token };
}

// --- Yardımcılar ---

export const avatarUrl = (memberId: number) => `${SITE}/api/members/${memberId}/avatar`;
export const absolute = (url: string) =>
  url.startsWith('//') ? `https:${url}` : /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `${SITE}/${url.replace(/^\//, '')}`;

/** Düz metni sitenin beklediği HTML'e çevirir. */
export const toHtml = (text: string) =>
  text.trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');

/**
 * Site sunucusu bölge bilgisi olmadan ABD Pasifik saati gönderir (UTC-8; mart-kasım arası yaz saatiyle UTC-7).
 * Utc ile biten alanlar ise UTC'dir.
 */
function toDate(value: string | null | undefined, utc = false) {
  const m = value
    ?.match(/^(\d+)-(\d+)-(\d+)T(\d+):(\d+):(\d+)/)
    ?.slice(1)
    .map(Number);
  if (!m) return null;
  const wall = Date.UTC(m[0], m[1] - 1, m[2], m[3], m[4], m[5]);
  if (utc) return new Date(wall);
  // n'inci pazar günü 02:00
  const sunday = (month: number, n: number) =>
    Date.UTC(m[0], month, 1 + ((7 - new Date(Date.UTC(m[0], month, 1)).getUTCDay()) % 7) + (n - 1) * 7, 2);
  const summer = wall >= sunday(2, 2) && wall < sunday(10, 1);
  return new Date(wall + (summer ? 7 : 8) * 3600000);
}

const two = (n: number) => String(n).padStart(2, '0');
const day = (d: Date) => `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()}`;

/** Telefonun saatine göre: bugünse "14:05", değilse "15.12.2026 14:05". */
export function formatDate(value: string | null | undefined, utc = false, full = false) {
  const d = toDate(value, utc);
  if (!d) return '';
  const time = `${two(d.getHours())}:${two(d.getMinutes())}`;
  return !full && day(d) === day(new Date()) ? time : `${day(d)} ${time}`;
}

/** "5 dk önce" */
export function timeAgo(value: string | null | undefined, utc = false) {
  const d = toDate(value, utc);
  if (!d) return '';
  const min = Math.floor((Date.now() - d.getTime()) / 60000);
  if (min < 1) return 'az önce';
  if (min < 60) return `${min} dk önce`;
  if (min < 1440) return `${Math.floor(min / 60)} saat önce`;
  if (min < 43200) return `${Math.floor(min / 1440)} gün önce`;
  if (min < 525600) return `${Math.floor(min / 43200)} ay önce`;
  return `${Math.floor(min / 525600)} yıl önce`;
}

/** "3 saattir", "2 gündür": o andan bu yana geçen süre, Türkçe ekiyle. */
export function sinceText(value: string | null | undefined, utc = false) {
  const d = toDate(value, utc);
  if (!d) return '';
  const min = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
  if (min < 1) return 'az önceden beri';
  if (min < 60) return `${min} dakikadır`;
  if (min < 1440) return `${Math.floor(min / 60)} saattir`;
  if (min < 43200) return `${Math.floor(min / 1440)} gündür`;
  if (min < 525600) return `${Math.floor(min / 43200)} aydır`;
  return `${Math.floor(min / 525600)} yıldır`;
}

export const errorText =(e: unknown) => (e instanceof Error ? e.message : 'Beklenmeyen bir hata oluştu.');
