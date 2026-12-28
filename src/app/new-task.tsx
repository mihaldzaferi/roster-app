import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { DateCalendar, HeaderCancel, PersonPicker, PickRow, Suggestions, closeForm, focusRing } from '../components/Form';
import { web } from '../components/motion';
import { Sheet } from '../components/Shell';
import { Btn, Card, Chip, Section, Segmented, T } from '../components/ui';
import { ARTISTS, MANAGER_ID, Priority, ROSTER, TASK_SUGGESTIONS, Task, TaskType, artistsIn, canEditTask, creatorName, firstName, writerById } from '../lib/data';
import { addDays, fmtShort } from '../lib/dates';
import { newId, useStore } from '../lib/store';
import { useColors } from '../lib/theme';

const NONE = '';
type LinkKey = 'a' | 'g';
type Visibility = NonNullable<Task['vis']>;
type Params = { w?: string; s?: string; g?: string; id?: string };

/**
 * Managers assign tasks to themselves and any of their writers at once (each gets their own copy
 * to tick off). Writers add their own, private or shared with the team. With `id` it edits that
 * task instead (title, details, date…) and can delete it.
 */
/** "Emma", "Emma and Jonas", "Emma, Jonas and Sara". */
const listNames = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** Who will see a task going to you and/or some writers. */
function assignNote(me: boolean, writers: string[]) {
  if (!writers.length) return 'Only you can see this task.';
  const them = writers.length === 1 ? `${writers[0]} will see this task in their app.` : `${listNames(writers)} each get their own copy in their app.`;
  return me ? `${them} You get one too, only visible to you.` : them;
}

export default function NewTask() {
  const p = useLocalSearchParams<Params>();
  const { data, isManager, me } = useStore();
  const existing = p.id ? data.T.find((t) => t.id === p.id) : undefined;
  if (p.id && (!existing || !canEditTask(existing, isManager, me))) {
    return (
      <Sheet title="Edit task" fallback="/tasks">
        <T mute>{existing ? 'Only the person who made this task can change it.' : 'This task no longer exists.'}</T>
      </Sheet>
    );
  }
  return <TaskForm key={existing?.id ?? 'new'} existing={existing} p={p} />;
}

function TaskForm({ existing, p }: { existing?: Task; p: Params }) {
  const c = useColors();
  const { data, today, mutate, isManager, me, accountId, songs, backend, getSession } = useStore();
  const titleRef = useRef<TextInput>(null);
  const saved = useRef(false);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [details, setDetails] = useState(existing?.details ?? '');
  const [who, setWho] = useState<string>(existing?.who ?? (isManager ? (p.w ?? MANAGER_ID) : me));
  // A new task can go to several people at once.
  const [whos, setWhos] = useState<string[]>([who]);
  const [vis, setVis] = useState<Visibility>(existing?.vis ?? 'private');
  const [due, setDue] = useState(existing?.due ?? addDays(today, 3));
  const [prio, setPrio] = useState<Priority>(existing?.prio ?? 'Medium');
  // Only an artist and a song are picked here. The person is already chosen above; a task made
  // from a session's page stays linked to it, and older links to a writer are kept as they were.
  const w = existing?.l.w ?? NONE;
  const [a, setA] = useState(existing?.l.a ?? NONE);
  const [s, setS] = useState(existing?.l.s ?? p.s ?? NONE);
  const [g, setG] = useState(existing?.l.g ?? p.g ?? NONE);
  const [open, setOpen] = useState<LinkKey | null>(null);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState<'title' | 'details' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Who it's for decides who can see it: your own tasks stay internal, a writer's are creative.
  const typeFor = (x: string): TaskType => (x === MANAGER_ID ? 'internal' : 'creative');
  const type = typeFor(who);
  const multi = isManager && !existing;
  const writersPicked = whos.filter((x) => x !== MANAGER_ID);
  // A writer's own task stays theirs; the manager can change it but not hand it to someone else.
  const fixedWho = !!existing?.by;
  const back = '/tasks';

  const toggle = (k: LinkKey) => () => setOpen((cur) => (cur === k ? null : k));

  const save = () => {
    if (saved.current) return; // a second tap while the form is closing would save twice
    if (!title.trim()) {
      setError('Give the task a name first.');
      titleRef.current?.focus();
      return;
    }
    const l = { ...(w && { w }), ...(a && { a }), ...(s && { s }), ...(g && { g }) };
    const fields = { title: title.trim(), details: details.trim() || undefined, due, prio, l };
    saved.current = true;
    if (existing) {
      mutate('edit task', (d) => {
        const t = d.T.find((x) => x.id === existing.id);
        if (!t) return;
        Object.assign(t, fields, fixedWho || !isManager ? {} : { who, type });
        if (!isManager) t.vis = vis;
      }, 'Task updated');
      closeForm(back);
      return;
    }
    const own = isManager ? {} : { by: me, vis };
    const targets = isManager ? whos : [me];
    const names = writersPicked.map(firstName);
    const msg = !isManager
      ? vis === 'team' ? 'Task created and shared with your manager' : 'Task created'
      : names.length ? `Task sent to ${listNames(names)}` : 'Task created';
    mutate('create task', (d) => {
      // One task each, so everyone ticks off their own.
      for (const x of targets) d.T.push({ id: newId('t'), type: typeFor(x), who: x, done: false, owner: accountId, ...fields, l: { ...l }, ...own });
    }, msg, true);
    closeForm(back);
  };

  const remove = () => {
    if (!existing || saved.current) return;
    saved.current = true;
    mutate('delete task', (d) => {
      d.T = d.T.filter((x) => x.id !== existing.id);
    }, 'Task deleted');
    closeForm(back);
  };

  const linkedSession = getSession(s);
  // Someone taken off the roster still shows on the tasks they already had.
  const people = [...ROSTER, ...(existing && writerById(existing.who)?.archived ? [writerById(existing.who)!] : [])];

  return (
    <>
      <Stack.Screen options={{ title: existing ? 'Edit task' : 'New task', headerLeft: () => <HeaderCancel fallback={back} /> }} />
      <Sheet title={existing ? 'Edit task' : 'New task'} fallback={back}>
        <View style={{ gap: 6 }}>
          <Card style={[{ paddingVertical: 4, borderColor: error ? c.bad : c.line }, ...focusRing(!!focused && !error, c.acc)]}>
            <TextInput
              ref={titleRef}
              value={title}
              onChangeText={(v) => {
                setTitle(v);
                setError('');
              }}
              placeholder="What needs to be done?"
              placeholderTextColor={c.faint}
              autoFocus={!existing}
              returnKeyType="done"
              accessibilityLabel="Task name"
              onFocus={() => setFocused('title')}
              onBlur={() => setFocused(null)}
              style={[{ fontSize: 18, fontWeight: '500', color: c.ink, paddingVertical: 12 }, web({ outlineStyle: 'none' })]}
            />
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, paddingTop: 10, paddingBottom: 8 }}>
              <Ionicons name="reorder-three-outline" size={20} color={c.faint} style={{ marginTop: 1 }} />
              <TextInput
                value={details}
                onChangeText={setDetails}
                placeholder="Details"
                placeholderTextColor={c.faint}
                multiline
                accessibilityLabel="Details"
                onFocus={() => setFocused('details')}
                onBlur={() => setFocused(null)}
                style={[{ flex: 1, fontSize: 15, color: c.ink, minHeight: 44, textAlignVertical: 'top', paddingVertical: 0 }, web({ outlineStyle: 'none' })]}
              />
            </View>
          </Card>
          {error ? (
            <T size={13} style={{ paddingHorizontal: 4, color: c.bad }}>{error}</T>
          ) : existing ? null : (
            <View style={{ paddingHorizontal: 4, paddingTop: 4 }}>
              <Suggestions
                options={TASK_SUGGESTIONS}
                value={TASK_SUGGESTIONS.find((x) => x === title.trim())}
                onPick={(v) => {
                  setTitle(v);
                  setError('');
                }}
                label="Pick a common task, or write your own. Add notes, links or context under Details."
              />
            </View>
          )}
        </View>

        {isManager && !fixedWho ? (
          <Section small title={multi ? 'Assign to (one or more)' : 'Assign to'}>
            <Card>
              <PersonPicker
                value={multi ? whos : who}
                onChange={(id) => {
                  if (!multi) return setWho(id);
                  // Someone always stays picked.
                  setWhos((cur) => (cur.includes(id) ? (cur.length > 1 ? cur.filter((x) => x !== id) : cur) : [...cur, id]));
                  setWho(id);
                }}
                people={[{ id: MANAGER_ID, label: 'Me' }, ...people.map((x) => ({ id: x.id, label: firstName(x.id) }))]}
              />
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  marginTop: 16,
                  paddingTop: 12,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: c.line,
                }}
              >
                <Ionicons name={(multi ? writersPicked.length : type === 'creative') ? 'eye' : 'lock-closed'} size={15} color={(multi ? writersPicked.length : type === 'creative') ? c.acc : c.mute} />
                <T mute size={13} style={{ flex: 1 }}>
                  {multi ? assignNote(whos.includes(MANAGER_ID), writersPicked.map(firstName)) : type === 'internal' ? 'Only you can see this task.' : `${firstName(who)} will see this task in their app.`}
                </T>
              </View>
            </Card>
          </Section>
        ) : isManager ? (
          <T mute size={13} style={{ paddingHorizontal: 4 }}>{firstName(who)} made this task for themselves and shared it with you.</T>
        ) : (
          <Section small title="Who can see it">
            <Segmented<Visibility>
              value={vis}
              onChange={setVis}
              options={[
                { key: 'private', label: 'Private' },
                { key: 'team', label: 'Visible to team' },
              ]}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
              <Ionicons name={vis === 'private' ? 'lock-closed' : 'eye'} size={15} color={vis === 'private' ? c.mute : c.acc} />
              <T mute size={13} style={{ flex: 1 }}>
                {vis === 'private' ? 'Only you can see this task.' : 'Your manager can see this task too.'}
              </T>
            </View>
          </Section>
        )}

        <Section small title="Due date">
          <Card>
            <DateCalendar value={due} onChange={setDue} today={today} />
          </Card>
        </Section>

        <Section small title="Priority">
          <Segmented<Priority>
            value={prio}
            onChange={setPrio}
            options={[
              { key: 'Low', label: 'Low' },
              { key: 'Medium', label: 'Medium' },
              { key: 'High', label: 'High' },
            ]}
          />
        </Section>

        <Section small title="Link to (optional)">
          <Card style={{ paddingVertical: 2 }}>
            <PickRow
              icon="star-outline"
              label="Artist"
              value={a}
              onChange={setA}
              open={open === 'a'}
              onToggle={toggle('a')}
              options={artistsIn(data, backend ? [] : ARTISTS).map((x) => ({ key: x, label: x }))}
            />
            <PickRow
              icon="musical-notes-outline"
              label="Song"
              value={g}
              onChange={setG}
              open={open === 'g'}
              onToggle={toggle('g')}
              options={(isManager ? data.G : songs).map((x) => ({ key: x.id, label: x.title }))}
              last
            />
          </Card>
          {linkedSession && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
              <T mute size={13}>Follow-up from the session</T>
              <Chip label={`${linkedSession.artist || 'Writing session'} · ${fmtShort(linkedSession.date)}`} />
              <Pressable onPress={() => setS(NONE)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Unlink the session">
                <Ionicons name="close-circle" size={17} color={c.faint} />
              </Pressable>
            </View>
          )}
          <T faint size={12} style={{ paddingHorizontal: 4 }}>Links appear on the task as shortcuts.</T>
        </Section>

        <Btn
          primary
          large
          label={
            existing
              ? 'Save changes'
              : !isManager || !writersPicked.length
                ? 'Create task'
                : whos.length === 1
                  ? `Send to ${firstName(whos[0])}`
                  : `Send to ${whos.length} people`
          }
          onPress={save}
        />
        {existing && (
          <T faint size={12} style={{ textAlign: 'center' }}>Created by {creatorName(existing.by ?? existing.owner, accountId)}</T>
        )}
        {existing &&
          (confirmDelete ? (
            <Card style={{ gap: 10, borderColor: c.bad }}>
              <T bold>Delete this task?</T>
              <T mute size={13}>It’s removed for everyone who can see it.</T>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Btn primary danger label="Delete task" onPress={remove} />
                <Btn label="Cancel" onPress={() => setConfirmDelete(false)} />
              </View>
            </Card>
          ) : (
            <Btn danger label="Delete task" onPress={() => setConfirmDelete(true)} />
          ))}
      </Sheet>
    </>
  );
}
