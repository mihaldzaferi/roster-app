import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { ContactBadge, sessionsWith, unsavedNames } from '../components/Contacts';
import { Input } from '../components/Form';
import { Btn, Card, Columns, Empty, ListRow, Screen, Section, Seg, T } from '../components/ui';
import { Contact } from '../lib/data';
import { useLayout } from '../lib/layout';
import { useStore } from '../lib/store';
import { useColors } from '../lib/theme';

type Key = 'all' | 'artists' | 'writers';
const KINDS: Record<Key, [string, (x: Contact) => boolean]> = {
  all: ['All', () => true],
  artists: ['Artists', (x) => x.kind === 'Artist'],
  writers: ['Writers & producers', (x) => x.kind !== 'Artist'],
};

/** Artists and the writers and producers outside the roster: who they are, where they're from, what you've done together. */
export default function Contacts() {
  const c = useColors();
  const { data, isManager } = useStore();
  const { split: wide } = useLayout();
  const [key, setKey] = useState<Key>('all');
  const [query, setQuery] = useState('');
  if (!isManager) {
    return (
      <Screen>
        <Empty text="Contacts are for managers." />
      </Screen>
    );
  }
  const q = query.trim().toLowerCase();
  const matches = (x: Contact) => !q || x.name.toLowerCase().includes(q) || x.country.toLowerCase().includes(q) || x.kind.toLowerCase().includes(q);
  const list = data.C.filter((x) => KINDS[key][1](x) && matches(x)).sort((a, b) => a.name.localeCompare(b.name, 'nb', { sensitivity: 'base' }));
  const unsaved = unsavedNames(data, new Set(data.W.map((w) => w.name.toLowerCase()))).filter((x) => !q || x.name.toLowerCase().includes(q));

  const contacts = (
    <Card style={{ paddingVertical: 4 }}>
      {list.length === 0 && <Empty text={data.C.length ? 'No one matches.' : 'No contacts yet. They’re added when you book a session with someone new, or with + Add contact.'} />}
      {list.map((x, i) => {
        const n = sessionsWith(data, x.name).length;
        return (
          <ListRow key={x.id} last={i === list.length - 1} onPress={() => router.push(`/contact/${x.id}`)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <ContactBadge contact={x} />
              <View style={{ flex: 1, gap: 2 }}>
                <T bold numberOfLines={1}>{x.name}</T>
                <T mute size={12} numberOfLines={1}>{[x.kind, x.country || 'Country not set'].filter(Boolean).join(' · ')}</T>
              </View>
              <T faint size={12}>{n ? `${n} ${n === 1 ? 'session' : 'sessions'}` : ''}</T>
              <Ionicons name="chevron-forward" size={16} color={c.faint} />
            </View>
          </ListRow>
        );
      })}
    </Card>
  );
  const found = unsaved.length > 0 && (
    <Section small title="Named in sessions, not saved yet" count={unsaved.length}>
      <Card style={{ paddingVertical: 4 }}>
        {unsaved.slice(0, 30).map((x, i, all) => (
          <ListRow key={x.name} last={i === all.length - 1}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <ContactBadge contact={x} size={30} />
              <View style={{ flex: 1 }}>
                <T bold numberOfLines={1}>{x.name}</T>
                <T mute size={12}>{x.kind === 'Artist' ? 'Artist' : 'Collaborator'} · {x.n} {x.n === 1 ? 'time' : 'times'}</T>
              </View>
              <Btn small label="+ Save" onPress={() => router.push({ pathname: '/new-contact', params: { name: x.name, kind: x.kind } })} />
            </View>
          </ListRow>
        ))}
      </Card>
      <T faint size={12} style={{ paddingHorizontal: 4 }}>Save them to add where they’re from and how to reach them.</T>
    </Section>
  );

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <T mute style={{ flex: 1 }}>Artists, and writers and producers outside your roster</T>
        <Btn small primary label="+ Add contact" onPress={() => router.push('/new-contact')} />
      </View>
      <Input value={query} onChangeText={setQuery} placeholder="Search by name, country or type" accessibilityLabel="Search contacts" />
      <Seg
        value={key}
        onChange={setKey}
        options={(Object.keys(KINDS) as Key[]).map((k) => ({ key: k, label: KINDS[k][0], count: data.C.filter(KINDS[k][1]).length }))}
      />
      {wide ? <Columns left={[contacts]} right={[found]} /> : contacts}
      {!wide && found}
    </Screen>
  );
}
