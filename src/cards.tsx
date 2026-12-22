import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { ReactNode, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { absolute, ActiveTopic, DocItem, timeAgo, TopicItem } from './api';
import { memberIdOf, useTopicPeople } from './people';
import { useSession } from './session';
import { cardFrame, useTheme } from './theme';
import { Avatar } from './ui';

export function Card({ onPress, children }: { onPress?: () => void; children: ReactNode }) {
  const { c } = useTheme();
  const style = (pressed: boolean) => ({
    ...cardFrame(c),
    backgroundColor: pressed ? c.raised : c.card,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row' as const,
    gap: 11,
  });
  // Basılamayan kart düz View olmalı; yoksa içindeki butonlar ekran okuyucuya devre dışı görünür.
  if (!onPress) return <View style={style(false)}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => style(pressed)}>
      {children}
    </Pressable>
  );
}

export function Stat({
  icon,
  label,
  onPress,
  active,
  a11y,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label?: string | number;
  onPress?: () => void;
  active?: boolean;
  a11y: string;
}) {
  const { c } = useTheme();
  const color = active ? c.accent : c.muted;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      hitSlop={8}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label === undefined ? a11y : `${a11y} ${label}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 28 }}
    >
      <Ionicons name={icon} size={17} color={color} />
      {label !== undefined && <Text style={{ color, fontSize: 13 }}>{label}</Text>}
    </Pressable>
  );
}

/** Sabit / gizli / kilitli konu etiketi. */
export function TopicFlags({ isStatic, locked, isPrivate }: { isStatic: boolean; locked: boolean; isPrivate: boolean }) {
  const { c } = useTheme();
  if (!isStatic && !locked && !isPrivate) return null;
  const flag = (icon: keyof typeof Ionicons.glyphMap, label: string, color: string) => (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <Ionicons name={icon} size={16} color={color} />
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 21 }}>
      {isStatic && flag('pin', 'Sabit', c.accent)}
      {isPrivate && flag('eye-off', 'Gizli', c.danger)}
      {locked && flag('lock-closed', 'Kilitli', c.muted)}
    </View>
  );
}
/** Yazar satırı: ad, unvan, tarih. */
export function Byline({ name, extra, onPress }: { name: string; extra?: string; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Text numberOfLines={2} style={{ color: c.muted, fontSize: 13, lineHeight: 19 }}>
      <Text
        onPress={onPress}
        accessibilityRole={onPress ? 'link' : undefined}
        style={{ color: c.text, fontWeight: '700', fontSize: 14 }}
      >
        {name}
      </Text>
      {extra ? `  ${extra}` : ''}
    </Text>
  );
}

function PersonLink({ memberId, userName, note }: { memberId: number; userName: string; note: string }) {
  const { c } = useTheme();
  const navigation = useNavigation<any>();
  const { onlineIds } = useSession();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${userName} profili, ${note}`}
      onPress={() => navigation.push('Member', memberId ? { id: memberId } : { userName })}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        minHeight: 38,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Avatar key={memberId} id={memberId} name={userName} size={26} online={onlineIds.has(memberId)} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: c.text, fontSize: 12, lineHeight: 16, fontWeight: '600' }}>
          {userName}
        </Text>
        <Text numberOfLines={2} style={{ color: c.muted, fontSize: 11, lineHeight: 15 }}>
          {note}
        </Text>
      </View>
    </Pressable>
  );
}

/** Konu kartının sağındaki küçük sayı. */
function Count({ icon, value, a11y }: { icon: keyof typeof Ionicons.glyphMap; value: number; a11y: string }) {
  const { c } = useTheme();
  return (
    <View accessible accessibilityLabel={`${a11y} ${value}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={icon} size={13} color={c.muted} />
      <Text style={{ color: c.muted, fontSize: 12, lineHeight: 16 }}>{value}</Text>
    </View>
  );
}

/** Akıştaki konu kartı: başlık konuya, alttaki iki kişi kendi profiline götürür. */
function TopicTile(props: {
  id: number;
  title: string;
  owner: string;
  ownerId: number;
  /** Konunun açılış tarihi; akış listesinde yoktur, ayrıca alınır. */
  openedAt?: string;
  /** Açılış mesajı dahil toplam. */
  messages: number;
  hits: number;
  isStatic: boolean;
  locked: boolean;
  isPrivate: boolean;
}) {
  const { c } = useTheme();
  const navigation = useNavigation<any>();
  const { last, opened } = useTopicPeople(props.id, props.messages, !props.openedAt);
  const single = props.messages <= 1;
  const openedAt = props.openedAt ?? opened?.date;
  return (
    <View style={{ ...cardFrame(c), borderRadius: 12, marginTop: 8 }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => navigation.push('Topic', { id: props.id })}
        style={({ pressed }) => ({
          flexDirection: 'row',
          gap: 8,
          paddingHorizontal: 12,
          paddingTop: 9,
          paddingBottom: 5,
          backgroundColor: pressed ? c.raised : undefined,
        })}
      >
        <TopicFlags isStatic={props.isStatic} locked={props.locked} isPrivate={props.isPrivate} />
        <Text style={{ flex: 1, color: c.text, fontSize: 16, lineHeight: 21, fontWeight: '700' }}>{props.title}</Text>
        <View style={{ gap: 2 }}>
          <Count icon="chatbubble-outline" value={props.messages} a11y="Mesaj" />
          <Count icon="eye-outline" value={props.hits} a11y="Görüntülenme" />
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 12, paddingBottom: 5 }}>
        <PersonLink
          memberId={props.ownerId || opened?.memberId || 0}
          userName={props.owner}
          note={openedAt ? `${timeAgo(openedAt)} konu açtı` : 'konu açtı'}
        />
        {last && !single && <PersonLink memberId={last.memberId} userName={last.userName} note={`${timeAgo(last.date)} yazdı`} />}
      </View>
    </View>
  );
}

export function ActiveTopicCard({ topic }: { topic: ActiveTopic }) {
  return (
    <TopicTile
      id={topic.id}
      title={topic.topic}
      owner={topic.userName}
      ownerId={memberIdOf(topic.userName)}
      messages={topic.messages}
      hits={topic.hits}
      isStatic={topic.isStatic}
      locked={topic.locked}
      isPrivate={topic.isPrivate}
    />
  );
}

export function TopicCard({ topic }: { topic: TopicItem }) {
  return (
    <TopicTile
      id={topic.id}
      title={topic.topic}
      owner={topic.userName}
      ownerId={topic.memberId}
      openedAt={topic.postDate}
      messages={topic.messageCount + 1}
      hits={topic.hit}
      isStatic={topic.staticPost}
      locked={topic.locked}
      isPrivate={topic.privatePost}
    />
  );
}
export function DocCard({ doc }: { doc: DocItem }) {
  const { c } = useTheme();
  const navigation = useNavigation<any>();
  const [failed, setFailed] = useState(false);
  return (
    <Card onPress={() => navigation.push('Document', { id: doc.id })}>
      <View style={{ flex: 1, gap: 9, paddingVertical: 3 }}>
        <Text style={{ color: c.text, fontSize: 19, lineHeight: 26, fontWeight: '700' }}>{doc.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Byline
              name={doc.userName}
              extra={timeAgo(doc.postDate)}
              onPress={() => navigation.push('Member', { userName: doc.userName })}
            />
          </View>
          <Stat icon="eye-outline" label={doc.hit} a11y="Görüntülenme" />
        </View>
      </View>
      {!!doc.imageLink && !failed && (
        <Image
          source={{ uri: absolute(doc.imageLink) }}
          onError={() => setFailed(true)}
          style={{ width: 84, height: 84, borderRadius: 10, backgroundColor: c.raised }}
        />
      )}
    </Card>
  );
}
