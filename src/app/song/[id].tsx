import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { TaskRow } from '../../components/Rows';
import { Choice, Input } from '../../components/Form';
import { hoverOf } from '../../components/motion';
import { Avatar, Btn, Card, CardTitle, Columns, Empty, Field, LinkText, Pill, Screen, Seg, T } from '../../components/ui';
import { ROSTER, SONG_STATUSES, SongStatus, Split, authorName, canSeeTask, idForName, nameOf, songTone, splitColors, writerById } from '../../lib/data';
import { fmt, fmtShort } from '../../lib/dates';
import { useLayout } from '../../lib/layout';
import { linkSource, linksIn, openLink } from '../../lib/links';
import { useStore } from '../../lib/store';
import { useColors } from '../../lib/theme';

export default function SongScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const { data, today, isManager, me, mutate, getSong, getSession, showToast } = useStore();
  const { desktop, split: wide } = useLayout();
  const g = getSong(id);
  const [comment, setComment] = useState('');
  const [editing, setEditing] = useState(false);
  // While editing the split: its lines, with shares as typed.
  const [draft, setDraft] = useState<(Omit<Split, 'share'> & { share: string })[]>([]);
  const [outsider, setOutsider] = useState('');
  const [splitError, setSplitError] = useState('');
  const [addingVersion, setAddingVersion] = useState(false);
  const [versionName, setVersionName] = useState('');
  const [versionLink, setVersionLink] = useState('');
  const [versionError, setVersionError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!g || (!isManager && !g.pub.some((p) => p.p === me))) {
    return (
      <Screen>
        <Empty text="This song no longer exists, or you don't have access to it." />
      </Screen>
    );
  }
  const s = getSession(g.session);
  const tasks = data.T.filter((t) => t.l.g === g.id && canSeeTask(t, isManager, me));
  const lines: Split[] = editing ? draft.map((l) => ({ ...l, share: Number(l.share) || 0 })) : g.pub;
  const shares = lines.map((p) => p.share);
  const total = shares.reduce((a, b) => a + b, 0);
  const colors = splitColors(lines);
  const producers = Array.from(new Set(g.master.filter((m) => m.role.startsWith('Producer')).map((m) => nameOf(m.p))));

  const setStatus = (st: SongStatus) => {
    if (st === g.status) return;
    mutate('change song status', (d) => {
      const x = d.G.find((y) => y.id === g.id);
      if (x) x.status = st;
    }, `Status set to ${st}`);
  };
  const post = () => {
    const text = comment.trim();
    if (!text) return;
    mutate('post comment', (d) => {
      d.G.find((y) => y.id === g.id)?.comments.push({ by: isManager ? 'Manager' : nameOf(me), d: today, t: text });
    }, 'Comment posted', true);
    setComment('');
  };
  const startEdit = () => {
    setDraft(g.pub.map((p) => ({ ...p, share: String(p.share) })));
    setOutsider('');
    setSplitError('');
    setEditing(true);
  };
  /** Adds a writer from the roster, or by name someone who isn't on Roster (a co-writer, the artist…). */
  const addToSplit = (p: string) => {
    const name = p.trim();
    if (!name) return setSplitError('Write the person’s name first.');
    if (draft.some((l) => l.p === name || nameOf(l.p).toLowerCase() === name.toLowerCase())) return setSplitError(`${nameOf(name)} is already in the split.`);
    setDraft((d) => [...d, { p: name, share: '0', pub: writerById(name) ? 'Own catalogue' : 'External' }]);
    setOutsider('');
    setSplitError('');
  };
  const saveSplit = () => {
    const next: Split[] = draft.map((l) => ({ ...l, share: Number(l.share) || 0 }));
    const t = next.reduce((a, b) => a + b.share, 0);
    mutate('edit split', (d) => {
      const x = d.G.find((y) => y.id === g.id);
      if (x) x.pub = next;
    }, t === 100 ? 'Split saved' : `Split saved, but the shares add up to ${t}%. Adjust them to total 100%.`, t === 100);
    setEditing(false);
  };
  const addVersion = () => {
    const url = linksIn(versionLink)[0];
    if (!url) return setVersionError('Paste the link to the file, starting with https://');
    mutate('add version', (d) => {
      const x = d.G.find((y) => y.id === g.id);
      x?.versions.push({ n: versionName.trim() || `Version ${x.versions.length + 1}`, d: today, len: '', url });
    }, 'Version added', true);
    setAddingVersion(false);
    setVersionName('');
    setVersionLink('');
    setVersionError('');
  };
  const removeVersion = (id?: string) =>
    mutate('remove version', (d) => {
      const x = d.G.find((y) => y.id === g.id);
      if (x) x.versions = x.versions.filter((v) => v.id !== id);
    }, 'Version removed');

  const deleteSong = () => {
    mutate('delete song', (d) => {
      d.G = d.G.filter((y) => y.id !== g.id);
      d.T.forEach((t) => t.l.g === g.id && delete t.l.g);
    }, `${g.title} deleted`, false, true);
    router.replace('/songs');
  };

  const header = (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <T bold size={desktop ? 30 : 24} style={{ flex: 1 }}>{g.title}</T>
        {isManager && !confirmDelete && (
          <Pressable
            onPress={() => setConfirmDelete(true)}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${g.title}`}
            style={(state) => [
              { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel, marginTop: desktop ? 2 : 0 },
              hoverOf(state) && { borderColor: c.bad },
            ]}
          >
            <Ionicons name="trash-outline" size={16} color={c.bad} />
            <T bold size={13} style={{ color: c.bad }}>Delete song</T>
          </Pressable>
        )}
      </View>
      <T mute style={{ marginTop: 2 }}>
        {g.artist || 'No artist yet'} · Written {fmt(g.date, { day: 'numeric', month: 'short', year: 'numeric' })}
      </T>
      {s && (
        <Pressable onPress={() => router.push(`/session/${s.id}`)} style={{ marginTop: 4 }}>
          <T style={{ color: c.acc }} size={13}>From the {s.city} session</T>
        </Pressable>
      )}
      <View style={{ marginTop: 8 }}>
        <Pill label={g.status} tone={songTone(g.status)} />
      </View>
      {confirmDelete && (
        <Card style={{ gap: 10, borderColor: c.bad, marginTop: 14 }}>
          <T bold>Delete “{g.title}” for good?</T>
          <T mute size={13}>
            The song is removed for everyone, with its splits, master info, audio links and comments. Tasks linked to it stay, without the link. This can’t be undone.
          </T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn primary danger label="Delete song" onPress={deleteSong} />
            <Btn label="Cancel" onPress={() => setConfirmDelete(false)} />
          </View>
        </Card>
      )}
    </View>
  );
  const status = isManager && (
    <Card>
      <CardTitle title="Status" />
      <Seg<SongStatus> value={g.status} onChange={setStatus} options={SONG_STATUSES.map((k) => ({ key: k, label: k }))} />
    </Card>
  );
  const details = (
    <Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Field k="Writers" v={g.pub.map((p) => nameOf(p.p)).join(', ')} />
        <Field k="Producers" v={producers.join(', ') || '—'} />
        <Field k="Release" v={`${g.release || 'Not scheduled'}${g.releaseDate ? ' · ' + fmt(g.releaseDate, { day: 'numeric', month: 'short', year: 'numeric' }) : ''}`} />
        <Field k="ISRC" v={g.isrc} />
        <Field k="ISWC" v={g.iswc} />
      </View>
    </Card>
  );
  const splitCard = (
    <Card>
      <CardTitle title="Publishing split">
        <Pill label={total === 100 ? `${total}%` : `${total}% · must be 100%`} tone={total === 100 ? 'ok' : 'bad'} dot={false} />
      </CardTitle>
      {/* Every party gets its own colour and a thin gap, so no share disappears into its neighbour. */}
      <View style={{ flexDirection: 'row', height: 26, borderRadius: 7, overflow: 'hidden', backgroundColor: c.sunk, marginBottom: 10 }}>
        {lines.map((p, i) => {
          const share = Math.max(0, Math.min(100, shares[i] ?? 0));
          return (
            <View
              key={i}
              style={{
                width: `${share}%`,
                backgroundColor: colors[i],
                alignItems: 'center',
                justifyContent: 'center',
                borderLeftWidth: i ? 2 : 0,
                borderLeftColor: c.panel,
              }}
            >
              {share >= 6 && (
                <T size={11} bold style={{ color: '#fff', paddingHorizontal: 3 }} numberOfLines={1}>
                  {share >= 18 ? `${nameOf(p.p).split(' ')[0]} ${share}%` : `${share}%`}
                </T>
              )}
            </View>
          );
        })}
      </View>
      {lines.map((p, i) => {
        const mine = !isManager && p.p === me;
        return (
          <View
            key={i}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              paddingVertical: 9,
              paddingHorizontal: mine ? 8 : 0,
              borderRadius: 8,
              backgroundColor: mine ? c.accSoft : 'transparent',
              borderBottomWidth: i === lines.length - 1 ? 0 : StyleSheet.hairlineWidth,
              borderBottomColor: c.line,
            }}
          >
            {writerById(p.p) ? (
              <Avatar id={p.p} size={26} />
            ) : (
              <View style={{ width: 26, alignItems: 'center' }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors[i] }} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <T bold>{nameOf(p.p)}</T>
              <T mute size={12}>{isManager || p.p === me ? p.pub : '—'}</T>
            </View>
            {editing ? (
              <>
                <TextInput
                  value={draft[i].share}
                  onChangeText={(v) => setDraft((d) => d.map((x, j) => (j === i ? { ...x, share: v.replace(/[^0-9.]/g, '') } : x)))}
                  keyboardType="numeric"
                  accessibilityLabel={`Share for ${nameOf(p.p)}`}
                  style={{ width: 64, textAlign: 'right', borderWidth: 1, borderColor: c.line, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, color: c.ink, backgroundColor: c.panel }}
                />
                <Pressable
                  onPress={() => setDraft((d) => d.filter((_, j) => j !== i))}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${nameOf(p.p)} from the split`}
                >
                  <Ionicons name="close-circle" size={20} color={c.faint} />
                </Pressable>
              </>
            ) : (
              <T bold size={15}>{p.share}%</T>
            )}
          </View>
        );
      })}
      {editing && (
        <View style={{ gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
          <T mute size={12} style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>Add to the split</T>
          {ROSTER.some((w) => !draft.some((l) => l.p === w.id)) && (
            <Choice
              value=""
              onChange={addToSplit}
              options={ROSTER.filter((w) => !draft.some((l) => l.p === w.id)).map((w) => ({ key: w.id, label: `+ ${w.name}` }))}
            />
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Input
              value={outsider}
              onChangeText={(v) => {
                setOutsider(v);
                setSplitError('');
              }}
              onSubmitEditing={() => addToSplit(outsider)}
              placeholder="Someone not on Roster: their name"
              accessibilityLabel="Name of a writer who isn't on Roster"
              style={{ flex: 1, paddingVertical: 8 }}
            />
            <Btn label="Add" onPress={() => addToSplit(outsider)} />
          </View>
          {!!splitError && <T size={12} style={{ color: c.bad }}>{splitError}</T>}
          <T faint size={12}>Writers who don’t use Roster are added by name. Set their share above.</T>
        </View>
      )}
      {isManager ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {editing ? (
            <>
              <Btn small primary label="Save split" onPress={saveSplit} />
              <Btn small label="Cancel" onPress={() => setEditing(false)} />
            </>
          ) : (
            <>
              <Btn small label="Edit split" onPress={startEdit} />
              <Btn small label="Send for confirmation" onPress={() => showToast('A split sheet goes to all writers to confirm')} />
            </>
          )}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: c.sunk, borderRadius: 8, padding: 10, marginTop: 10 }}>
          <Ionicons name="lock-closed-outline" size={14} color={c.mute} />
          <T mute size={12} style={{ flex: 1 }}>You see your own publishing deal. Other parties’ deals are only visible to your manager.</T>
        </View>
      )}
    </Card>
  );
  const master = (
    <Card>
      <CardTitle title="Master" />
      {g.master.filter((m) => isManager || m.p === me || m.role === 'Master owner').map((m, i) => (
        <View key={i} style={{ flexDirection: 'row', paddingVertical: 7, gap: 8 }}>
          <T style={{ flex: 1 }}>{nameOf(m.p)}</T>
          <T mute size={13}>{m.role}</T>
          <T bold style={{ width: 60, textAlign: 'right' }}>{m.val}</T>
        </View>
      ))}
      {g.master.length === 0 && <Empty text="No master info yet." />}
    </Card>
  );
  const audio = (
    <Card>
      <CardTitle title="Audio versions" right={!addingVersion ? <Btn small label="+ Add link" onPress={() => setAddingVersion(true)} /> : undefined} />
      {addingVersion && (
        <View style={{ gap: 8, paddingBottom: 10, marginBottom: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }}>
          <Input value={versionName} onChangeText={setVersionName} placeholder={`Name, e.g. Demo v${g.versions.length + 1}`} accessibilityLabel="Version name" />
          <Input
            value={versionLink}
            onChangeText={(v) => {
              setVersionLink(v);
              setVersionError('');
            }}
            onSubmitEditing={addVersion}
            placeholder="Link from Dropbox, Google Drive, SoundCloud…"
            keyboardType="url"
            autoCapitalize="none"
            accessibilityLabel="Link to the audio"
            style={versionError ? { borderColor: c.bad } : undefined}
          />
          {!!versionError && <T size={12} style={{ color: c.bad }}>{versionError}</T>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn small primary label="Add version" onPress={addVersion} />
            <Btn small label="Cancel" onPress={() => setAddingVersion(false)} />
          </View>
        </View>
      )}
      {g.versions.length === 0 && !addingVersion && <Empty text="No versions yet. Add a link to where the audio is stored." />}
      {g.versions.slice().reverse().map((v, i) => (
        <View key={v.id ?? i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
          <Pressable
            onPress={() => (v.url ? openLink(v.url) : showToast('There’s no link to this version’s audio yet'))}
            accessibilityRole={v.url ? 'link' : 'button'}
            accessibilityLabel={v.url ? `Open ${v.n} in ${linkSource(v.url)}` : `Play ${v.n}`}
            style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: v.url ? c.acc : c.faint, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="play" size={15} color="#fff" style={{ marginLeft: 2 }} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <T bold>{v.n}</T>
            <T mute size={12}>{[v.url && linkSource(v.url), fmtShort(v.d)].filter(Boolean).join(' · ')}</T>
          </View>
          {!!v.len && <T mute style={{ fontVariant: ['tabular-nums'] }}>{v.len}</T>}
          {isManager && (
            <Pressable onPress={() => removeVersion(v.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${v.n}`}>
              <Ionicons name="trash-outline" size={17} color={c.faint} />
            </Pressable>
          )}
        </View>
      ))}
    </Card>
  );
  const comments = (
    <Card>
      <CardTitle title="Feedback & comments" />
      {g.comments.length === 0 && <Empty text="No comments yet." />}
      {g.comments.map((cm, i) => (
        <View key={i} style={{ paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Avatar id={idForName(cm.by)} size={22} />
            <T bold style={{ flex: 1 }}>{authorName(cm.by)}</T>
            <T mute size={12}>{fmtShort(cm.d)}</T>
          </View>
          <LinkText text={cm.t} style={{ marginTop: 5 }} />
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
        <TextInput
          value={comment}
          onChangeText={setComment}
          placeholder="Write feedback…"
          placeholderTextColor={c.faint}
          onSubmitEditing={post}
          returnKeyType="send"
          style={{ flex: 1, borderWidth: 1, borderColor: c.line, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 9, color: c.ink, backgroundColor: c.panel }}
        />
        <Btn primary label="Post" onPress={post} />
      </View>
    </Card>
  );
  const todos = (
    <Card>
      <CardTitle
        title="To-dos on this song"
        right={isManager ? <Btn small label="+ Task" onPress={() => router.push({ pathname: '/new-task', params: { g: g.id } })} /> : undefined}
      />
      {tasks.length ? tasks.map((t, i) => <TaskRow key={t.id} task={t} last={i === tasks.length - 1} />) : <Empty text="No to-dos." />}
    </Card>
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Song' }} />
      <Screen>
        {header}
        {wide && <Columns left={[splitCard, audio, comments]} right={[status, details, master, todos]} />}
        {!wide && status}
        {!wide && details}
        {!wide && splitCard}
        {!wide && master}
        {!wide && audio}
        {!wide && comments}
        {!wide && todos}
      </Screen>
    </>
  );
}
