import { Ionicons } from '@expo/vector-icons';
import { useHeaderHeight } from '@react-navigation/elements';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { FlatList, Image, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { absolute, api, ApiError, errorText, formatDate, NewTopicForm, Post, TopicLink } from '../api';
import { plainText } from '../Html';
import { removeLater, useDraft, useLater } from '../local';
import { richToHtml, useRichText } from '../rich';
import { useSession } from '../session';
import { useTheme } from '../theme';
import { Avatar, Button, Field, Loader, MoreFooter, Row, Segments, Status, usePaged } from '../ui';

function LinkRow({ item, onPress, onRemove }: { item: { topic: string; note?: string }; onPress: () => void; onRemove?: () => void }) {
  const { c } = useTheme();
  return (
    <Row onPress={onPress}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: c.text, fontSize: 15, fontWeight: '600', lineHeight: 21 }}>{item.topic}</Text>
        {!!item.note && (
          <Text numberOfLines={2} style={{ color: c.muted, fontSize: 12, lineHeight: 17 }}>
            {item.note}
          </Text>
        )}
      </View>
      {onRemove ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Listeden çıkar" hitSlop={10} onPress={onRemove}>
          <Ionicons name="close-circle-outline" size={22} color={c.muted} />
        </Pressable>
      ) : (
        <Ionicons name="chevron-forward" size={18} color={c.muted} />
      )}
    </Row>
  );
}

/** Sitenin forum araması. */
export function SearchScreen({ navigation }: any) {
  const { c } = useTheme();
  const { me } = useSession();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const list = usePaged<TopicLink>(
    async (page) => (query ? api.search(query, page) : { items: [], pages: 1 }),
    (t) => t.id,
    [query],
  );
  if (!me) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 24, gap: 16 }}>
        <Text style={{ color: c.text, textAlign: 'center', lineHeight: 22 }}>Forum araması yalnızca üyelere açık.</Text>
        <Button title="Giriş yap" onPress={() => navigation.navigate('Login')} />
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', gap: 8, padding: 10 }}>
        <View style={{ flex: 1 }}>
          <Field
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => setQuery(input.trim())}
            autoFocus
            returnKeyType="search"
            placeholder="Konularda ara"
          />
        </View>
        <Button title="Ara" disabled={!input.trim()} onPress={() => setQuery(input.trim())} />
      </View>
      <FlatList
        style={{ flex: 1 }}
        data={list.items ?? []}
        keyExtractor={(t) => String(t.id)}
        keyboardShouldPersistTaps="handled"
        onEndReachedThreshold={0.6}
        onEndReached={() => list.loadMore()}
        renderItem={({ item }) => <LinkRow item={item} onPress={() => navigation.push('Topic', { id: item.id, page: item.page })} />}
        ListEmptyComponent={
          query ? (
            <View>
              <Status loading={list.loading} error={list.error} empty={`"${query}" için sonuç yok.`} onRetry={list.reload} />
              {!list.loading && (
                <View style={{ paddingHorizontal: 24 }}>
                  <Button
                    quiet
                    title="Sitenin arama sayfasında aç"
                    onPress={() => navigation.push('Site', { path: `/Search?search=${encodeURIComponent(query)}`, title: 'Forumda ara' })}
                  />
                </View>
              )}
            </View>
          ) : (
            <Text style={{ color: c.muted, textAlign: 'center', padding: 24 }}>Aramak istediğin kelimeyi yaz.</Text>
          )
        }
        ListFooterComponent={
          list.items?.length ? (
            <MoreFooter loading={list.loadingMore} more={list.more} error={list.error} onRetry={() => list.loadMore(true)} />
          ) : undefined
        }
      />
    </View>
  );
}

type SavedKind = 'later' | 'favourites' | 'mine';

/** Sonra okunacaklar (telefonda), sitedeki favoriler ve açtığım konular. */
export function SavedScreen({ navigation }: any) {
  const { c } = useTheme();
  const { me } = useSession();
  const later = useLater();
  const [kind, setKind] = useState<SavedKind>('later');
  const list = usePaged<TopicLink>(
    async (page) => (kind === 'favourites' ? api.favourites(page) : kind === 'mine' ? api.myTopics(page) : { items: [], pages: 1 }),
    (t) => t.id,
    [kind],
  );
  const open = (id: number, page = 1) => navigation.push('Topic', { id, page });
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Segments<SavedKind>
        value={kind}
        onChange={setKind}
        options={[
          { value: 'later', label: `Sonra oku (${later.length})` },
          ...(me
            ? ([
                { value: 'favourites', label: 'Favoriler' },
                { value: 'mine', label: 'Açtıklarım' },
              ] as const)
            : []),
        ]}
      />
      {kind === 'later' ? (
        <FlatList
          style={{ flex: 1 }}
          data={later}
          keyExtractor={(l) => String(l.id)}
          renderItem={({ item }) => (
            <LinkRow
              item={{ topic: item.topic, note: `Eklendi: ${new Date(item.at).toLocaleDateString('tr-TR')}` }}
              onPress={() => open(item.id, item.page)}
              onRemove={() => removeLater(item.id)}
            />
          )}
          ListEmptyComponent={
            <Text style={{ color: c.muted, textAlign: 'center', padding: 24, lineHeight: 21 }}>
              Konunun üstündeki yer imi düğmesiyle buraya ekleyebilirsin. Bu liste yalnızca bu telefonda tutulur.
            </Text>
          }
        />
      ) : (
        <FlatList
          style={{ flex: 1 }}
          data={list.items ?? []}
          keyExtractor={(t) => String(t.id)}
          onEndReachedThreshold={0.6}
          onEndReached={() => list.loadMore()}
          renderItem={({ item }) => <LinkRow item={item} onPress={() => open(item.id, item.page)} />}
          ListEmptyComponent={
            <Status
              loading={list.loading}
              error={list.error}
              empty={kind === 'favourites' ? 'Favori konun yok.' : 'Açtığın konu yok.'}
              onRetry={list.reload}
            />
          }
          ListFooterComponent={
            list.items?.length ? (
              <MoreFooter loading={list.loadingMore} more={list.more} error={list.error} onRetry={() => list.loadMore(true)} />
            ) : undefined
          }
        />
      )}
    </View>
  );
}

type Hit = { post: Post; page: number; text: string; at: number };

/** Konunun bütün mesajlarında arar; büyük sayfalarla sırayla indirir. */
export function TopicSearchScreen({ route, navigation }: any) {
  const { c } = useTheme();
  const { id, topic } = route.params as { id: number; topic: string };
  const [input, setInput] = useState('');
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const all: Post[] = [];
        let page = 1;
        let total = 1;
        do {
          const chunk = await api.topicChunk(id, page);
          total = Math.max(1, Math.ceil(chunk.totalPosts / 100));
          all.push(...chunk.posts);
          if (!alive) return;
          setProgress(`${all.length} / ${chunk.totalPosts} mesaj okundu`);
          setPosts([...all]);
          page++;
          if (page <= total) await new Promise((r) => setTimeout(r, 350));
        } while (alive && page <= total && page <= 60);
        if (alive) setProgress(null);
      } catch (e) {
        if (alive) setError(errorText(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  const q = input.trim().toLocaleLowerCase('tr-TR');
  const hits: Hit[] = [];
  if (posts && q.length >= 2) {
    posts.forEach((post, i) => {
      const text = plainText(post.html);
      const at = text.toLocaleLowerCase('tr-TR').indexOf(q);
      const byName = post.userName.toLocaleLowerCase('tr-TR').includes(q);
      if (at >= 0 || byName) hits.push({ post, page: Math.floor(i / 20) + 1, text, at });
    });
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ padding: 10, gap: 6 }}>
        <Field value={input} onChangeText={setInput} autoFocus placeholder="Mesajlarda ya da yazan adında ara" />
        <Text numberOfLines={1} style={{ color: c.muted, fontSize: 12 }}>
          {topic}
          {progress ? ` · ${progress}` : posts ? ` · ${posts.length} mesaj` : ''}
        </Text>
        {error && <Text style={{ color: c.danger }}>{error}</Text>}
      </View>
      <FlatList
        style={{ flex: 1 }}
        data={hits}
        keyExtractor={(h, i) => `${h.post.messageId ?? 'ilk'}-${i}`}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          !posts ? (
            <Status loading />
          ) : q.length < 2 ? (
            <Text style={{ color: c.muted, textAlign: 'center', padding: 24 }}>En az iki harf yaz.</Text>
          ) : (
            <Status empty="Bu kelime konuda geçmiyor." />
          )
        }
        renderItem={({ item }) => {
          const start = Math.max(0, item.at - 50);
          const snippet = item.at >= 0 ? `${start ? '…' : ''}${item.text.slice(start, item.at + q.length + 90)}…` : item.text.slice(0, 140);
          return (
            <Row onPress={() => navigation.navigate('Topic', { id, page: item.page }, { merge: true })}>
              <Avatar id={item.post.memberId} name={item.post.userName} size={34} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: c.text, fontWeight: '700' }}>
                  {item.post.userName}
                  <Text style={{ color: c.muted, fontWeight: '400', fontSize: 12 }}>
                    {'  '}
                    {formatDate(item.post.postDate)} · sayfa {item.page}
                  </Text>
                </Text>
                <Text numberOfLines={3} style={{ color: c.muted, fontSize: 13, lineHeight: 19 }}>
                  {snippet}
                </Text>
              </View>
            </Row>
          );
        }}
      />
    </View>
  );
}

const MAX_PICTURES = 5;

/** Uygulamanın içinden yeni konu. Site formu okunamazsa sitenin kendi sayfası açılır. */
export function NewTopicScreen({ route, navigation }: any) {
  const { c } = useTheme();
  const headerHeight = useHeaderHeight();
  const { areaId, areaTitle } = route.params as { areaId: number; areaTitle: string };
  const [form, setForm] = useState<NewTopicForm | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [tags, setTags] = useState('');
  const [pictures, setPictures] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const rich = useRichText(text, setText);
  const draft = useDraft(`topic-new:${areaId}`, text, setText);
  const sitePage = () =>
    navigation.replace('Site', { path: `/Forum/NewTopic?ForumTopFolderId=${areaId}`, title: 'Yeni konu' });

  useEffect(() => {
    let alive = true;
    api.newTopicForm(areaId).then(
      (f) => alive && setForm(f),
      (e) => alive && setFormError(e instanceof ApiError && e.status === 401 ? e.message : errorText(e)),
    );
    return () => {
      alive = false;
    };
  }, [areaId]);

  const addPictures = async () => {
    setNotice(null);
    setUploading(true);
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: MAX_PICTURES - pictures.length,
        quality: 0.7,
      });
      for (const a of (picked.assets ?? []).slice(0, MAX_PICTURES - pictures.length)) {
        const type = a.mimeType ?? 'image/jpeg';
        const location = await api.uploadPicture({ uri: a.uri, name: a.fileName ?? `resim.${type.split('/')[1]}`, type, file: a.file });
        setPictures((p) => [...p, location]);
      }
    } catch (e) {
      setNotice(`Resim eklenemedi: ${errorText(e)}`);
    } finally {
      setUploading(false);
    }
  };

  const canSend = !!form && title.trim().length >= 3 && (!!text.trim() || pictures.length > 0) && !sending && !uploading;
  const submit = async () => {
    if (!form || !canSend) return;
    setSending(true);
    setNotice(null);
    try {
      const images = pictures.map((src) => `<p><img src="${src.replace(/"/g, '&quot;')}" alt=""></p>`).join('');
      const id = await api.postNewTopic(form, title.trim(), `${richToHtml(text)}${images}`, tags.trim());
      draft.clear();
      navigation.replace('Topic', { id });
    } catch (e) {
      setNotice(errorText(e));
      setSending(false);
    }
  };

  if (!form) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 24, gap: 16, justifyContent: 'center' }}>
        {formError ? (
          <>
            <Text style={{ color: c.danger, textAlign: 'center', lineHeight: 22 }}>{formError}</Text>
            <Button title="Sitenin sayfasında aç" onPress={sitePage} />
          </>
        ) : (
          <View style={{ alignItems: 'center' }}>
            <Loader />
          </View>
        )}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: c.muted, fontSize: 13 }}>{areaTitle} bölümüne yeni konu</Text>
        <Field label="Başlık" value={title} onChangeText={setTitle} maxLength={150} placeholder="Konunun başlığı" />
        <View style={{ gap: 6 }}>
          <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>Mesaj</Text>
          {rich.toolbar}
          <TextInput
            {...rich.inputProps}
            onChangeText={setText}
            multiline
            placeholder="Konunun ilk mesajı"
            placeholderTextColor={c.muted}
            style={{
              minHeight: 180,
              color: c.text,
              backgroundColor: c.raised,
              borderWidth: 1,
              borderColor: c.border,
              borderRadius: 10,
              padding: 12,
              fontSize: 15,
              textAlignVertical: 'top',
            }}
          >
            {rich.styled}
          </TextInput>
          {draft.restored && <Text style={{ color: c.muted, fontSize: 12 }}>Yarım kalan yazın geri getirildi.</Text>}
        </View>
        {pictures.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {pictures.map((src, i) => (
              <Pressable
                key={src}
                accessibilityRole="button"
                accessibilityLabel={`${i + 1}. resmi kaldır`}
                onPress={() => setPictures((p) => p.filter((x) => x !== src))}
              >
                <Image source={{ uri: absolute(src) }} style={{ width: 64, height: 64, borderRadius: 8, backgroundColor: c.raised }} />
                <View style={{ position: 'absolute', top: 2, right: 2, borderRadius: 10, backgroundColor: c.card }}>
                  <Ionicons name="close-circle" size={20} color={c.danger} />
                </View>
              </Pressable>
            ))}
          </View>
        )}
        <Button
          quiet
          title={uploading ? 'Resim yükleniyor…' : `Resim ekle (${pictures.length}/${MAX_PICTURES})`}
          disabled={uploading || sending || pictures.length >= MAX_PICTURES}
          onPress={addPictures}
        />
        {form.tags && (
          <Field label="Etiketler (virgülle ayır)" value={tags} onChangeText={setTags} autoCapitalize="none" placeholder="ör. arduino, elektronik" />
        )}
        {notice && <Text style={{ color: c.danger }}>{notice}</Text>}
        <Button title={sending ? 'Konu açılıyor…' : 'Konuyu aç'} disabled={!canSend} onPress={submit} />
        <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }} onPress={sitePage}>
          Sorun olursa sitenin kendi sayfasında aç
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
