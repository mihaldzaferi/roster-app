import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ContactBadge, renameEverywhere, sessionsWith, songsWith } from '../../components/Contacts';
import { Choice, CountryInput, Input, Label } from '../../components/Form';
import { SessionList } from '../../components/Rows';
import { Btn, Card, CardTitle, Chip, Columns, Empty, Field, HeaderButton, LinkText, ListRow, Pill, Screen, T } from '../../components/ui';
import { CONTACT_KINDS, Contact, contactNamed, nameOf, songTone, tally } from '../../lib/data';
import { useLayout } from '../../lib/layout';
import { openLink } from '../../lib/links';
import { useStore } from '../../lib/store';
import { useColors } from '../../lib/theme';

type Draft = Omit<Contact, 'id'>;
const SESSIONS_SHOWN = 5;

/** Change a contact in place. Deleting only removes the contact; sessions and songs keep the name. */
function ContactEditor({ x, onDone }: { x: Contact; onDone: () => void }) {
  const c = useColors();
  const { data, mutate } = useStore();
  const { desktop } = useLayout();
  const [draft, setDraft] = useState<Draft>({ name: x.name, kind: x.kind, country: x.country, email: x.email, phone: x.phone, notes: x.notes });
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (k: keyof Draft) => (v: string) => {
    setDraft((d) => ({ ...d, [k]: v }));
    if (k === 'name') setError('');
  };
  const save = () => {
    const name = draft.name.trim();
    if (!name) return setError('Add their name.');
    const other = contactNamed(data, name);
    if (other && other.id !== x.id) return setError(`${name} is already in your contacts.`);
    mutate('edit contact', (d) => {
      const y = d.C.find((z) => z.id === x.id);
      if (!y) return;
      renameEverywhere(d, y.name, name);
      Object.assign(y, { ...draft, name, country: draft.country.trim(), email: draft.email.trim(), phone: draft.phone.trim(), notes: draft.notes.trim() });
    }, 'Contact saved', true);
    onDone();
  };
  const remove = () => {
    mutate('delete contact', (d) => {
      d.C = d.C.filter((z) => z.id !== x.id);
    }, `${x.name} removed from contacts`);
    router.replace('/contacts');
  };
  const half = { width: desktop ? '50%' : '100%', paddingRight: desktop ? 12 : 0 } as const;
  return (
    <Card style={{ gap: 14 }}>
      <CardTitle title="Edit contact" />
      <View>
        <Label>Name</Label>
        <Input value={draft.name} onChangeText={set('name')} accessibilityLabel="Name" style={error ? { borderColor: c.bad } : undefined} />
        {!!error && <T size={12} style={{ color: c.bad, marginTop: 4 }}>{error}</T>}
        {draft.name.trim() !== x.name && !error && (
          <T faint size={12} style={{ marginTop: 4 }}>Sessions and songs that name {x.name} will use the new name.</T>
        )}
      </View>
      <View>
        <Label>Type</Label>
        <Choice<string> value={draft.kind} onChange={set('kind')} options={CONTACT_KINDS.map((k) => ({ key: k, label: k }))} />
      </View>
      <View>
        <Label>Country</Label>
        <CountryInput value={draft.country} onChange={set('country')} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
        <View style={half}>
          <Label>Email</Label>
          <Input value={draft.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" accessibilityLabel="Email" />
        </View>
        <View style={half}>
          <Label>Phone</Label>
          <Input value={draft.phone} onChangeText={set('phone')} keyboardType="phone-pad" accessibilityLabel="Phone" />
        </View>
      </View>
      <View>
        <Label>Notes</Label>
        <Input value={draft.notes} onChangeText={set('notes')} multiline accessibilityLabel="Notes" style={{ minHeight: 60, textAlignVertical: 'top' }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn primary label="Save" onPress={save} />
        <Btn label="Cancel" onPress={onDone} />
      </View>
      <View style={{ gap: 10, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
        {confirmDelete ? (
          <Card style={{ gap: 10, borderColor: c.bad }}>
            <T bold>Remove {x.name} from your contacts?</T>
            <T mute size={13}>Sessions and songs keep their name. You can save them again later.</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Btn primary danger label="Remove" onPress={remove} />
              <Btn label="Cancel" onPress={() => setConfirmDelete(false)} />
            </View>
          </Card>
        ) : (
          <Btn danger label="Remove from contacts" onPress={() => setConfirmDelete(true)} style={{ alignSelf: 'flex-start' }} />
        )}
      </View>
    </Card>
  );
}

export default function ContactScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const { data, isManager } = useStore();
  const { desktop, split: wide } = useLayout();
  const [editing, setEditing] = useState(false);
  const [allSessions, setAllSessions] = useState(false);
  const x = data.C.find((y) => y.id === id);
  if (!isManager || !x) {
    return (
      <Screen>
        <Empty text={isManager ? 'This contact no longer exists.' : 'Contacts are for managers.'} />
      </Screen>
    );
  }
  const sessions = sessionsWith(data, x.name);
  const songs = songsWith(data, x.name);
  const writers = tally(sessions.flatMap((s) => s.w));

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: desktop ? 18 : 14 }}>
      <ContactBadge contact={x} size={desktop ? 76 : 60} />
      <View style={{ flex: 1 }}>
        <T bold size={desktop ? 30 : 22}>{x.name}</T>
        <T mute>{[x.kind, x.country].filter(Boolean).join(' · ') || 'Contact'}</T>
      </View>
      {!editing && <HeaderButton icon="create-outline" label={desktop ? 'Edit' : undefined} accessibilityLabel="Edit contact" onPress={() => setEditing(true)} />}
    </View>
  );
  const info = !editing && (
    <Card>
      <CardTitle title="Info" right={<Btn small label="Edit" onPress={() => setEditing(true)} />} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Field k="Type" v={x.kind || '—'} />
        <Field k="Country" v={x.country || '—'} />
        <Field
          k="Email"
          v={
            x.email ? (
              <Pressable onPress={() => openLink(`mailto:${x.email}`)} accessibilityRole="link">
                <T bold numberOfLines={1} style={{ color: c.acc }}>{x.email}</T>
              </Pressable>
            ) : (
              '—'
            )
          }
        />
        <Field k="Phone" v={<T bold selectable>{x.phone || '—'}</T>} />
      </View>
      {!!x.notes && <LinkText mute text={x.notes} style={{ marginTop: 8 }} />}
    </Card>
  );
  const sessionsCard = (
    <Card>
      <CardTitle title={x.kind === 'Artist' ? 'Sessions for this artist' : 'Sessions together'} right={sessions.length ? <T faint size={13}>{sessions.length}</T> : undefined} />
      <SessionList list={allSessions ? sessions : sessions.slice(0, SESSIONS_SHOWN)} empty="No sessions yet." />
      {sessions.length > SESSIONS_SHOWN && (
        <Btn
          small
          label={allSessions ? 'Show fewer' : `View more (${sessions.length - SESSIONS_SHOWN} earlier)`}
          onPress={() => setAllSessions((v) => !v)}
          style={{ alignSelf: 'flex-start', marginTop: 8 }}
        />
      )}
    </Card>
  );
  const songsCard = (
    <Card>
      <CardTitle title="Songs" />
      {songs.length === 0 && <Empty text="No songs yet." />}
      {songs.map((g, i) => (
        <ListRow key={g.id} last={i === songs.length - 1} onPress={() => router.push(`/song/${g.id}`)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <T bold>{g.title}</T>
              <T mute size={12}>{g.artist || 'No artist yet'}</T>
            </View>
            <Pill label={g.status} tone={songTone(g.status)} />
          </View>
        </ListRow>
      ))}
    </Card>
  );
  const writersCard = (
    <Card>
      <CardTitle title="Worked with from your roster" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {writers.length ? (
          writers.map(([w, n]) => <Chip key={w} label={`${nameOf(w)} · ${n}`} onPress={() => router.push(`/writer/${w}`)} />)
        ) : (
          <Empty text="No one yet." />
        )}
      </View>
    </Card>
  );
  const editor = editing && <ContactEditor x={x} onDone={() => setEditing(false)} />;

  return (
    <>
      <Stack.Screen options={{ title: x.kind === 'Artist' ? 'Artist' : 'Contact' }} />
      <Screen>
        {header}
        {editor}
        {wide ? <Columns left={[sessionsCard, songsCard]} right={[info, writersCard]} /> : info}
        {!wide && sessionsCard}
        {!wide && songsCard}
        {!wide && writersCard}
      </Screen>
    </>
  );
}
