import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { ActiveTopic, api, ApiError, ForumCategory, PAGE_SIZE, Post, TopicDetails } from './api';

// Konu listeleri son yazanı ve üye numarasını tam vermiyor; eksikler konu başına tek istekle tamamlanır.
// Site art arda çok isteği 429 ile kestiği için istekler sırayla gider ve sonuçlar telefonda saklanır.

export type LastPost = { messages: number; memberId: number; userName: string; date: string };

const KEY = 'topic-people-v1';
const MAX = 600;
const GAP_MS = 350;
const COOLDOWN_MS = 60000;

const last = new Map<number, LastPost>();
const ids = new Map<string, number>();
const opened = new Map<number, { memberId: number; date: string }>();

const ready = AsyncStorage.getItem(KEY)
  .then((raw) => {
    const saved = raw ? JSON.parse(raw) : null;
    for (const [k, v] of saved?.last ?? []) if (!last.has(k)) last.set(k, v);
    for (const [k, v] of saved?.opened ?? []) if (!opened.has(k)) opened.set(k, v);
    for (const [k, v] of saved?.ids ?? []) if (!ids.has(k)) ids.set(k, v);
  })
  .catch(() => {});

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const data = { last: [...last].slice(-MAX), opened: [...opened].slice(-MAX), ids: [...ids].slice(-MAX * 3) };
    AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => {});
  }, 2000);
}

export function learnMembers(members: { memberId: number; userName: string }[]) {
  for (const m of members) if (m.memberId && m.userName) ids.set(m.userName.toLowerCase(), m.memberId);
  save();
}
export const memberIdOf = (userName: string) => ids.get(userName.toLowerCase()) ?? 0;

/** Forum ana listesi her bölümün son mesajını zaten içerir; akıştaki çoğu konu ek istek gerektirmez. */
export function learnFromForum(categories: ForumCategory[], topics: ActiveTopic[]) {
  const counts = new Map(topics.map((t) => [t.id, t.messages]));
  for (const a of categories.flatMap((c) => c.areas)) {
    if (!a.lastPostTopicId || !a.lastPostMemberId || !a.lastPostMemberUserName || !a.lastPostDate) continue;
    ids.set(a.lastPostMemberUserName.toLowerCase(), a.lastPostMemberId);
    const messages = counts.get(a.lastPostTopicId);
    if (messages === undefined) continue;
    last.set(a.lastPostTopicId, {
      messages,
      memberId: a.lastPostMemberId,
      userName: a.lastPostMemberUserName,
      date: a.lastPostDate,
    });
  }
  save();
}

// --- Sıralı istek kuyruğu ---

type Job = { topicId: number; messages: number; needOpened: boolean; wanted: () => boolean; done: () => void };
const jobs: Job[] = [];
let running = false;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function store(t: TopicDetails, post: Post | undefined, messages: number, isFirst: boolean, isLast: boolean) {
  if (!post) return;
  learnMembers([post]);
  if (isFirst) opened.set(t.id, { memberId: post.memberId, date: post.postDate });
  if (isLast) last.set(t.id, { messages, memberId: post.memberId, userName: post.userName, date: post.postDate });
}

const needs = (j: { topicId: number; messages: number; needOpened: boolean }) => ({
  last: j.messages > 0 && last.get(j.topicId)?.messages !== j.messages,
  opened: j.needOpened && !opened.has(j.topicId),
});

async function fetchJob(job: Job) {
  let need = needs(job);
  // Kısa konuda açılış ve son mesaj aynı sayfadadır; tek istek ikisine de yeter.
  if (need.last && need.opened && job.messages <= PAGE_SIZE) {
    const t = await api.topic(job.topicId, 1);
    store(t, t.posts[0], job.messages, true, false);
    if (t.totalPosts <= t.posts.length) store(t, t.posts[t.posts.length - 1], job.messages, false, true);
    job.done();
    need = needs(job);
    if (need.last) await wait(GAP_MS);
  }
  if (need.last) {
    const t = await api.topicPost(job.topicId, job.messages);
    store(t, t.posts[0], job.messages, job.messages === 1, true);
    job.done();
    need = needs(job);
    if (need.opened) await wait(GAP_MS);
  }
  if (need.opened) {
    const t = await api.topicPost(job.topicId, 1);
    store(t, t.posts[0], job.messages, true, false);
    job.done();
  }
}

async function run() {
  if (running) return;
  running = true;
  while (jobs.length) {
    const job = jobs.shift()!;
    if (!job.wanted()) continue; // Kart ekrandan çıktıysa boşuna isteme.
    const need = needs(job);
    if (!need.last && !need.opened) {
      job.done();
      continue;
    }
    try {
      await fetchJob(job);
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        jobs.unshift(job);
        await wait(COOLDOWN_MS);
      }
      // Diğer hatalarda kart başlık ve konuyu açanla yetinir.
    }
    save();
    await wait(GAP_MS);
  }
  running = false;
}

/**
 * Konunun son yazanı ve açılışı.
 * messages: açılış dahil toplam mesaj sayısı; değişince son yazan yeniden alınır. Açılış bir kez alınır.
 */
export function useTopicPeople(topicId: number, messages: number, needOpened: boolean) {
  const read = () => ({ last: last.get(topicId) ?? null, opened: opened.get(topicId) ?? null });
  const [value, setValue] = useState(read);
  useEffect(() => {
    let alive = true;
    const show = () => {
      if (alive) setValue(read());
    };
    ready.then(() => {
      if (!alive) return;
      show();
      const need = needs({ topicId, messages, needOpened });
      if (!need.last && !need.opened) return;
      jobs.push({ topicId, messages, needOpened, wanted: () => alive, done: show });
      run();
    });
    return () => {
      alive = false;
    };
  }, [topicId, messages, needOpened]);
  return value;
}
