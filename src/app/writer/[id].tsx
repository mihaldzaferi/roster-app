import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, TextInputProps, View } from 'react-native';
import { CountryInput, Input, Label, ProChoice } from '../../components/Form';
import { hoverOf } from '../../components/motion';
import { SessionList, TaskRow } from '../../components/Rows';
import { Avatar, Btn, Card, CardTitle, Chip, Columns, Empty, Field, HeaderButton, Kpi, KpiRow, LinkText, ListRow, Pill, Screen, T } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { Writer, bySessionTime, canSeeTask, deleteWriter, nameOf, songTone, tally, writerById } from '../../lib/data';
import { useLayout } from '../../lib/layout';
import { linksIn, openLink, shortLink } from '../../lib/links';
import { pickSquarePhoto } from '../../lib/photo';
import { useStore } from '../../lib/store';
import { useColors } from '../../lib/theme';

type Draft = Pick<Writer, 'name' | 'role' | 'email' | 'phone' | 'city' | 'pro' | 'ipi' | 'bio'> & { releases: string; country: string };

const FIELDS: { key: Exclude<keyof Draft, 'bio' | 'releases' | 'pro' | 'country'>; label: string; placeholder?: string; keyboardType?: TextInputProps['keyboardType'] }[] = [
  { key: 'name', label: 'Name' },
  { key: 'role', label: 'Role', placeholder: 'Producer / Writer' },
  { key: 'email', label: 'Email', placeholder: 'name@example.com', keyboardType: 'email-address' },
  { key: 'phone', label: 'Phone', keyboardType: 'phone-pad' },
  { key: 'city', label: 'City' },
  { key: 'ipi', label: 'IPI number' },
];

/** How many past sessions a profile shows before "View all". */
const PAST_SHOWN = 5;

/**
 * With the backend: a link the manager sends so the writer can sign up and see their own
 * sessions, songs and tasks. Only an account with the email on the profile can use it.
 */
function InviteCard({ w, onAddEmail }: { w: Writer; onAddEmail: () => void }) {
  const c = useColors();
  const { createInvite, showToast } = useStore();
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      setLink(await createInvite(w.id));
    } catch (e) {
      showToast(`Couldn’t make an invite: ${e instanceof Error ? e.message : String(e)}`);
    }
    setBusy(false);
  };
  const send = async () => {
    if (!link) return;
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard.writeText(link);
        showToast('Invite link copied', false, true);
      } catch {
        showToast('Select the link and copy it');
      }
    } else {
      await Share.share({ message: `Join me on Roster: ${link}` }).catch(() => {});
    }
  };
  const first = w.name.split(' ')[0];
  const email = w.email.trim();
  return (
    <Card style={{ gap: 10, borderColor: c.acc }}>
      <CardTitle title={`Invite ${first} to Roster`} right={<Pill label="Not joined yet" tone="warn" />} />
      {email ? (
        <T mute size={13}>
          {first} signs up with this link and sees their own sessions, songs and the tasks you send them. Only{' '}
          <T bold size={13}>{email}</T> can use it, once.
        </T>
      ) : (
        <T mute size={13}>
          Add {first}’s email first. Only someone signing in with that email can use the invite link.
        </T>
      )}
      {!email ? (
        <Btn primary small label="Add email" onPress={onAddEmail} style={{ alignSelf: 'flex-start' }} />
      ) : link ? (
        <>
          <T selectable size={13} style={{ backgroundColor: c.sunk, padding: 10, borderRadius: 8, overflow: 'hidden' }}>{link}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn primary small label={Platform.OS === 'web' ? 'Copy link' : 'Share link'} onPress={send} />
            <Btn small label="New link" onPress={make} />
          </View>
        </>
      ) : (
        <Btn primary small label={busy ? 'Making link…' : 'Create invite link'} onPress={make} style={{ alignSelf: 'flex-start' }} />
      )}
    </Card>
  );
}

/** The links under Contact & info, each opening in a new tab. */
function ReleaseLinks({ text }: { text?: string }) {
  const c = useColors();
  const links = linksIn(text ?? '');
  return (
    <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, gap: 6 }}>
      <T mute size={12}>Link to releases</T>
      {links.length ? (
        links.map((url) => (
          <Pressable key={url} onPress={() => openLink(url)} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {(state) => (
              <>
                <Ionicons name="link-outline" size={15} color={c.acc} />
                <T bold numberOfLines={1} style={{ flex: 1, color: c.acc, textDecorationLine: hoverOf(state) ? 'underline' : 'none' }}>
                  {shortLink(url)}
                </T>
              </>
            )}
          </Pressable>
        ))
      ) : (
        <T bold>—</T>
      )}
    </View>
  );
}

/**
 * Taking a writer off the roster, from Edit profile. Archiving can be undone (Writers → Archived);
 * deleting can't, so it asks for your password. Either way it's a second, deliberate step.
 */
function RemoveWriter({ w }: { w: Writer }) {
  const c = useColors();
  const { mutate, backend } = useStore();
  const { checkPassword } = useAuth();
  const [step, setStep] = useState<'archive' | 'delete' | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const first = w.name.split(' ')[0];

  const archive = () => {
    mutate('archive writer', (d) => {
      const x = d.W.find((y) => y.id === w.id);
      if (x) x.archived = true;
    }, `${w.name} archived`);
    router.replace('/writers');
  };
  const remove = async () => {
    if (busy) return;
    if (backend) {
      if (!password) return setError('Type your password.');
      setBusy(true);
      const ok = await checkPassword(password);
      setBusy(false);
      if (!ok) return setError('That isn’t your password. Try again.');
    } else if (password.trim().toUpperCase() !== 'DELETE') {
      return setError('Type DELETE to confirm.');
    }
    mutate('delete writer', (d) => deleteWriter(d, w.id), `${w.name} deleted`, false, true);
    router.replace('/writers');
  };
  const close = () => {
    setStep(null);
    setPassword('');
    setError('');
  };

  return (
    <View style={{ gap: 10, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
      <T mute size={12} style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>Remove from roster</T>
      {step === null && (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Btn label={`Archive ${first}`} onPress={() => setStep('archive')} />
          <Btn danger label={`Delete ${first}…`} onPress={() => setStep('delete')} />
        </View>
      )}
      {step === 'archive' && (
        <Card style={{ gap: 10, backgroundColor: c.sunk }}>
          <T bold>Archive {w.name}?</T>
          <T mute size={13}>
            {first} disappears from the roster and can no longer sign in to this workspace. Their songs, splits and sessions stay as they are. You can restore them any time from Writers.
          </T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn primary label={`Archive ${first}`} onPress={archive} />
            <Btn label="Cancel" onPress={close} />
          </View>
        </Card>
      )}
      {step === 'delete' && (
        <Card style={{ gap: 10, borderColor: c.bad }}>
          <T bold>Delete {w.name} for good?</T>
          <T mute size={13}>
            This can’t be undone. Their profile, contact info, login and the tasks assigned to them are deleted. Songs and sessions keep {first}’s name, like a writer who isn’t on Roster. To keep everything, archive instead.
          </T>
          <View>
            <Label>{backend ? 'Your password, to confirm' : 'Type DELETE to confirm'}</Label>
            <Input
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                setError('');
              }}
              secureTextEntry={backend}
              autoCapitalize="none"
              autoComplete={backend ? 'current-password' : 'off'}
              onSubmitEditing={() => void remove()}
              accessibilityLabel={backend ? 'Your password' : 'Type DELETE'}
              style={error ? { borderColor: c.bad } : undefined}
            />
            {!!error && <T size={12} style={{ color: c.bad, marginTop: 4 }}>{error}</T>}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn primary danger label={busy ? 'Checking…' : `Delete ${first}`} onPress={() => void remove()} />
            <Btn label="Cancel" onPress={close} />
          </View>
        </Card>
      )}
    </View>
  );
}

/** Edit a writer's profile in place, without a separate settings page. */
function ProfileEditor({ w, onDone }: { w: Writer; onDone: () => void }) {
  const c = useColors();
  const { mutate, isManager } = useStore();
  const { desktop } = useLayout();
  const [draft, setDraft] = useState<Draft>({
    name: w.name, role: w.role, email: w.email, phone: w.phone, city: w.city, country: w.country ?? '', pro: w.pro, ipi: w.ipi, bio: w.bio, releases: w.releases ?? '',
  });
  const [error, setError] = useState('');
  const set = (key: keyof Draft) => (v: string) => {
    setDraft((d) => ({ ...d, [key]: v }));
    if (key === 'name') setError('');
  };

  const save = () => {
    const next = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()])) as Draft;
    next.releases = next.releases.split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
    if (!next.name) {
      setError('Add a name.');
      return;
    }
    mutate('edit profile', (d) => {
      const x = d.W.find((y) => y.id === w.id);
      if (!x) return;
      const old = x.name;
      Object.assign(x, next);
      // Comments are signed with a name, so keep them pointing at the renamed writer.
      if (old !== x.name) d.G.forEach((g) => g.comments.forEach((cm) => cm.by === old && (cm.by = x.name)));
    }, 'Profile updated', true);
    onDone();
  };

  return (
    <Card style={{ gap: 16 }}>
      <CardTitle title="Edit profile" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
        {FIELDS.map((f) => (
          <View key={f.key} style={{ width: desktop ? '50%' : '100%', paddingRight: desktop ? 12 : 0 }}>
            <Label>{f.label}</Label>
            <Input
              value={draft[f.key]}
              onChangeText={set(f.key)}
              placeholder={f.placeholder}
              keyboardType={f.keyboardType}
              autoCapitalize={f.key === 'email' ? 'none' : undefined}
              accessibilityLabel={f.label}
              style={f.key === 'name' && error ? { borderColor: c.bad } : undefined}
            />
            {f.key === 'name' && !!error && <T size={12} style={{ color: c.bad, marginTop: 4 }}>{error}</T>}
          </View>
        ))}
        <View style={{ width: desktop ? '50%' : '100%', paddingRight: desktop ? 12 : 0 }}>
          <Label>Country</Label>
          <CountryInput value={draft.country} onChange={set('country')} />
        </View>
        <View style={{ width: desktop ? '50%' : '100%', paddingRight: desktop ? 12 : 0 }}>
          <Label>PRO</Label>
          <ProChoice value={draft.pro} onChange={set('pro')} />
        </View>
        <View style={{ width: '100%', paddingRight: desktop ? 12 : 0 }}>
          <Label>Bio</Label>
          <Input value={draft.bio} onChangeText={set('bio')} multiline accessibilityLabel="Bio" style={{ minHeight: 70, textAlignVertical: 'top' }} />
        </View>
        <View style={{ width: '100%', paddingRight: desktop ? 12 : 0 }}>
          <Label>Link to releases</Label>
          <Input
            value={draft.releases}
            onChangeText={set('releases')}
            multiline
            autoCapitalize="none"
            keyboardType="url"
            placeholder="A Spotify profile or playlist link. One link per line."
            accessibilityLabel="Link to releases"
            style={{ minHeight: 56, textAlignVertical: 'top' }}
          />
        </View>
      </View>
      <T faint size={12}>Tap the profile photo above to change it.</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn primary label="Save profile" onPress={save} />
        <Btn label="Cancel" onPress={onDone} />
      </View>
      {isManager && !w.archived && <RemoveWriter w={w} />}
    </Card>
  );
}

export default function WriterScreen() {
  const { id, edit } = useLocalSearchParams<{ id: string; edit?: string }>();
  const c = useColors();
  const { data, today, isManager, me, setPhoto, showToast, backend, mutate } = useStore();
  const { desktop, split: wide } = useLayout();
  const w = writerById(id ?? '');
  const canEdit = !!w && (isManager || w.id === me);
  // Team & access opens a writer straight into editing.
  const [editing, setEditing] = useState(edit === '1' && canEdit);
  const [allPast, setAllPast] = useState(false);
  if (!w || (!isManager && w.id !== me)) {
    return (
      <Screen>
        <Empty text="You don't have access to this profile." />
      </Screen>
    );
  }
  const ss = data.S.filter((s) => s.w.includes(w.id)).sort(bySessionTime);
  const upcoming = ss.filter((s) => s.date >= today);
  const past = ss.filter((s) => s.date < today).reverse();
  const gs = data.G.filter((g) => g.pub.some((p) => p.p === w.id));
  const ts = data.T.filter((t) => (t.who === w.id || t.l.w === w.id) && canSeeTask(t, isManager, me))
    .sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due));
  const artists = tally(ss.map((s) => s.artist));
  const collaborators = tally(ss.flatMap((s) => s.w.filter((x) => x !== w.id).map(nameOf).concat(s.ext)));
  const cuts = gs.filter((g) => g.status === 'Cut' || g.status === 'Released').length;
  const first = w.name.split(' ')[0];

  const changePhoto = async () => {
    const uri = await pickSquarePhoto();
    if (uri) {
      setPhoto(w.id, uri);
      showToast('Profile photo updated', false, true);
    }
  };
  const newTask = () => router.push(isManager ? { pathname: '/new-task', params: { w: w.id } } : '/new-task');
  const newSession = () => router.push({ pathname: '/new-session', params: { w: w.id } });

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: desktop ? 18 : 14 }}>
      <Pressable onPress={canEdit ? changePhoto : undefined} disabled={!canEdit} accessibilityLabel="Change profile photo">
        <Avatar id={w.id} size={desktop ? 84 : 64} />
        {canEdit && (
          <View style={{ position: 'absolute', right: -2, bottom: -2, backgroundColor: c.acc, borderRadius: 12, padding: 4, borderWidth: 2, borderColor: c.bg }}>
            <Ionicons name="camera" size={12} color="#fff" />
          </View>
        )}
      </Pressable>
      <View style={{ flex: 1 }}>
        <T bold size={desktop ? 30 : 22}>{w.name}</T>
        <T mute>{[w.role, [w.city, w.country].filter(Boolean).join(', '), w.pro].filter(Boolean).join(' · ')}</T>
        {w.archived && (
          <View style={{ marginTop: 6 }}>
            <Pill label="Archived" tone="neutral" />
          </View>
        )}
      </View>
      {canEdit && !editing && (
        <HeaderButton icon="create-outline" label={desktop ? 'Edit profile' : undefined} accessibilityLabel="Edit profile" onPress={() => setEditing(true)} />
      )}
      {desktop && isManager && !w.archived && (
        <>
          <HeaderButton icon="mic-outline" label="New session" onPress={newSession} />
          <HeaderButton primary icon="add" label={`Task for ${first}`} onPress={newTask} />
        </>
      )}
    </View>
  );
  const actions = !desktop && isManager && !w.archived && (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Btn label="+ Session" onPress={newSession} style={{ flex: 1 }} />
      <Btn primary label={`+ Task for ${first}`} onPress={newTask} style={{ flex: 1.4 }} />
    </View>
  );
  const editor = editing && <ProfileEditor w={w} onDone={() => setEditing(false)} />;
  const invite = backend && isManager && !w.joined && !w.archived && !editing && <InviteCard w={w} onAddEmail={() => setEditing(true)} />;
  const restore = () =>
    mutate('restore writer', (d) => {
      const x = d.W.find((y) => y.id === w.id);
      if (x) delete x.archived;
    }, `${w.name} is back on the roster`, true);
  const archived = w.archived && isManager && (
    <Card style={{ gap: 10, backgroundColor: c.sunk }}>
      <T bold>{first} is archived</T>
      <T mute size={13}>
        They’re off the roster and can’t sign in to this workspace. Their songs, splits and sessions keep their name. Restore them to bring everything back, including their access.
      </T>
      <Btn primary small label="Restore to roster" onPress={restore} style={{ alignSelf: 'flex-start' }} />
    </Card>
  );
  const kpis = (
    <KpiRow>
      <Kpi icon="mic" n={ss.length} label="Sessions total" />
      <Kpi icon="calendar" tone="warn" n={upcoming.length} label="Upcoming" />
      <Kpi icon="musical-notes" tone="hold" n={gs.length} label="Songs" />
      <Kpi icon="disc" tone="ok" n={cuts} label="Cuts & releases" />
      <Kpi icon="star" tone="neutral" n={artists.length} label="Artists worked with" />
    </KpiRow>
  );
  const contact = !editing && (
    <Card>
      <CardTitle title="Contact & info" right={canEdit ? <Btn small label="Edit" onPress={() => setEditing(true)} /> : undefined} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {/* The email gets the whole row so it never breaks in the middle. */}
        <Field full k="Email" v={<T bold selectable>{w.email || '—'}</T>} />
        <Field k="Phone" v={<T bold selectable>{w.phone || '—'}</T>} />
        <Field k="Country" v={w.country || '—'} />
        <Field k="PRO" v={w.pro || '—'} />
        <Field k="IPI number" v={<T bold selectable>{w.ipi || '—'}</T>} />
      </View>
      {!!w.bio && <LinkText mute text={w.bio} style={{ marginTop: 12 }} />}
      <ReleaseLinks text={w.releases} />
    </Card>
  );
  const upcomingCard = (
    <Card>
      <CardTitle title="Upcoming sessions" />
      <SessionList list={upcoming} />
    </Card>
  );
  const tasksCard = (
    <Card>
      <CardTitle title="Tasks" right={canEdit ? <Btn small label="+ New task" onPress={newTask} /> : undefined} />
      {ts.length ? ts.map((t, i) => <TaskRow key={t.id} task={t} last={i === ts.length - 1} />) : <Empty text="No tasks." />}
    </Card>
  );
  const songsCard = (
    <Card>
      <CardTitle title="Songs & splits" />
      {gs.map((g, i) => (
        <ListRow key={g.id} last={i === gs.length - 1} onPress={() => router.push(`/song/${g.id}`)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1, gap: 3 }}>
              <T bold>{g.title}</T>
              <T mute size={12}>{g.artist || 'No artist yet'}</T>
            </View>
            <Pill label={g.status} tone={songTone(g.status)} />
            <T bold style={{ width: 44, textAlign: 'right' }}>{g.pub.find((p) => p.p === w.id)?.share}%</T>
          </View>
        </ListRow>
      ))}
    </Card>
  );
  const pastCard = (
    <Card>
      <CardTitle title="Past sessions" right={past.length > PAST_SHOWN ? <T faint size={13}>{past.length}</T> : undefined} />
      <SessionList list={allPast ? past : past.slice(0, PAST_SHOWN)} />
      {past.length > PAST_SHOWN && (
        <Btn
          small
          label={allPast ? 'Show fewer' : `View more (${past.length - PAST_SHOWN} earlier)`}
          onPress={() => setAllPast((v) => !v)}
          style={{ alignSelf: 'flex-start', marginTop: 8 }}
        />
      )}
    </Card>
  );
  const artistsCard = (
    <Card>
      <CardTitle title="Artists worked with" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {artists.length ? artists.map(([k, v]) => <Chip key={k} label={`${k} · ${v}`} />) : <Empty text="None yet." />}
      </View>
    </Card>
  );
  const collaboratorsCard = (
    <Card>
      <CardTitle title="Collaborators" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {collaborators.length ? collaborators.map(([k, v]) => <Chip key={k} label={`${k} · ${v}`} />) : <Empty text="None yet." />}
      </View>
    </Card>
  );

  return (
    <>
      <Stack.Screen options={{ title: !isManager ? 'My profile' : 'Writer' }} />
      <Screen>
        {header}
        {archived}
        {actions}
        {editor}
        {invite}
        {kpis}
        {wide && <Columns left={[upcomingCard, tasksCard, songsCard]} right={[contact, pastCard, artistsCard, collaboratorsCard]} />}
        {!wide && contact}
        {!wide && upcomingCard}
        {!wide && tasksCard}
        {!wide && songsCard}
        {!wide && pastCard}
        {!wide && artistsCard}
        {!wide && collaboratorsCard}
      </Screen>
    </>
  );
}
