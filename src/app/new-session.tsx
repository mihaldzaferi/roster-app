import { router, useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { Choice, DateStepper, Input, Label, NamePicker, Suggestions, TimePicker, closeForm } from '../components/Form';
import { Sheet } from '../components/Shell';
import { Btn, T } from '../components/ui';
import { ARTISTS, Data, ROSTER, SESSION_STATUSES, Session, SessionStatus, Studio, artistsIn, contactNamed, writerById } from '../lib/data';
import { addDays } from '../lib/dates';
import { newId, useStore } from '../lib/store';
import { useColors } from '../lib/theme';

/** Statuses about a session still to come. A date that has passed makes them Completed. */
const AHEAD: SessionStatus[] = ['Planned', 'Confirmed', 'Hold', 'Needs booking'];

/**
 * Studios to offer: the saved ones, plus any studio named on a session before (with the place of
 * its latest session). The most used first.
 */
function knownStudios(d: Data): Studio[] {
  const uses = new Map<string, number>();
  const byName = new Map<string, Studio>();
  d.P.forEach((p) => byName.set(p.name.toLowerCase(), p));
  [...d.S].sort((a, b) => b.date.localeCompare(a.date)).forEach((s) => {
    const name = s.studio.trim();
    if (!name || name === 'TBC') return;
    const k = name.toLowerCase();
    uses.set(k, (uses.get(k) ?? 0) + 1);
    if (!byName.has(k)) byName.set(k, { id: '', name, address: s.address ?? '', city: s.city, country: s.country });
  });
  return [...byName.entries()]
    .sort(([a, x], [b, y]) => (uses.get(b) ?? 0) - (uses.get(a) ?? 0) || x.name.localeCompare(y.name, 'nb'))
    .map(([, st]) => st);
}

/** Books a session, or with `id` changes one: date, time, people and place. */
export default function NewSession() {
  const p = useLocalSearchParams<{ w?: string; id?: string }>();
  const { isManager, getSession } = useStore();
  const existing = getSession(p.id);
  const title = existing ? 'Edit session' : 'New session';
  if (!isManager) {
    return (
      <Sheet title={title} fallback="/sessions">
        <T mute>Only managers can create and change sessions.</T>
      </Sheet>
    );
  }
  if (p.id && !existing) {
    return (
      <Sheet title={title} fallback="/sessions">
        <T mute>This session no longer exists.</T>
      </Sheet>
    );
  }
  return <SessionForm key={existing?.id ?? 'new'} existing={existing} writer={p.w} title={title} />;
}

function SessionForm({ existing, writer, title }: { existing?: Session; writer?: string; title: string }) {
  const c = useColors();
  const { data, today, mutate, backend, accountId } = useStore();
  const [date, setDate] = useState(existing?.date ?? addDays(today, 5));
  const [start, setStart] = useState(existing?.start ?? '');
  const [end, setEnd] = useState(existing?.end ?? '');
  const [writers, setWriters] = useState<string[]>(existing?.w ?? (writer ? [writer] : []));
  const [artist, setArtist] = useState(existing?.artist ?? '');
  const [ext, setExt] = useState<string[]>(existing?.ext ?? []);
  const [studio, setStudio] = useState(existing && existing.studio !== 'TBC' ? existing.studio : '');
  const [address, setAddress] = useState(existing?.address ?? '');
  const [city, setCity] = useState(existing?.city ?? 'Oslo');
  const [country, setCountry] = useState(existing?.country ?? 'Norway');
  const [status, setStatus] = useState<SessionStatus>(existing?.status ?? 'Hold');
  // What the status was before a past date turned it into Completed, to give it back if the date moves on again.
  const [aheadStatus, setAheadStatus] = useState<SessionStatus | null>(null);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [error, setError] = useState('');
  const [timeError, setTimeError] = useState('');
  const saved = useRef(false);
  const back = existing ? `/session/${existing.id}` : '/sessions';
  const past = date < today;

  // Writers taken off the roster stay on sessions they were booked on.
  const people = [...ROSTER, ...writers.map((id) => writerById(id)).filter((w) => !!w && w.archived)].map((w) => ({ key: w!.id, label: w!.name }));
  const studios = knownStudios(data);
  const typedStudio = studio.trim().toLowerCase();
  const pickedStudio = studios.find((x) => x.name.toLowerCase() === typedStudio);
  const studioMatches = studios.filter((x) => x !== pickedStudio && (!typedStudio || x.name.toLowerCase().includes(typedStudio))).slice(0, 8);
  // Everyone who isn't on the roster: contacts who write or produce, and names from earlier sessions.
  const collaborators = Array.from(
    new Set([...data.C.filter((x) => x.kind !== 'Artist').map((x) => x.name), ...data.S.flatMap((s) => s.ext)]),
  ).sort((a, b) => a.localeCompare(b, 'nb'));

  const changeDate = (v: string) => {
    setDate(v);
    if (v < today && AHEAD.includes(status)) {
      setAheadStatus(status);
      setStatus('Completed');
    } else if (v >= today && status === 'Completed' && aheadStatus) {
      setStatus(aheadStatus);
      setAheadStatus(null);
    }
  };
  const pickStudio = (name: string) => {
    const st = studios.find((x) => x.name === name);
    setStudio(name);
    if (!st) return;
    setAddress(st.address);
    if (st.city) setCity(st.city);
    if (st.country) setCountry(st.country);
  };

  const save = () => {
    if (saved.current) return; // a second tap while the form is closing would save twice
    if (!writers.length) {
      setError('Pick at least one writer or producer.');
      return;
    }
    if (end && !start) return setTimeError('Pick a start time too.');
    if (start && end && end <= start) return setTimeError('The end time is before the start.');
    const fields = {
      date,
      w: writers,
      ext,
      artist: artist.trim(),
      studio: studio.trim() || 'TBC',
      address: address.trim() || undefined,
      city: city.trim() || '—',
      country: country.trim() || '—',
      status: (past && AHEAD.includes(status) ? 'Completed' : status) as SessionStatus,
      notes: notes.trim(),
      start: start || undefined,
      end: end || undefined,
    };
    saved.current = true;
    /** New studios, artists and collaborators are kept for next time. */
    const remember = (d: Data) => {
      const name = fields.studio;
      if (name !== 'TBC') {
        const st = d.P.find((x) => x.name.toLowerCase() === name.toLowerCase());
        if (!st) d.P.push({ id: newId(), name, address: fields.address ?? '', city: city.trim(), country: country.trim() });
        else if (!st.address && fields.address) st.address = fields.address;
      }
      if (fields.artist && !contactNamed(d, fields.artist)) {
        d.C.push({ id: newId(), name: fields.artist, kind: 'Artist', country: '', email: '', phone: '', notes: '' });
      }
      for (const n of fields.ext) {
        if (!contactNamed(d, n)) d.C.push({ id: newId(), name: n, kind: 'Writer / Producer', country: '', email: '', phone: '', notes: '' });
      }
    };
    if (existing) {
      mutate('edit session', (d) => {
        const s = d.S.find((x) => x.id === existing.id);
        if (s) Object.assign(s, fields);
        remember(d);
      }, 'Session updated', true);
      closeForm(back);
      return;
    }
    const id = newId('s');
    mutate('create session', (d) => {
      d.S.push({ id, ...fields, by: accountId, songs: [] });
      remember(d);
    }, fields.status === 'Completed' && past ? 'Session logged as Completed' : 'Session created', true);
    closeForm('/sessions');
    setTimeout(() => router.push(`/session/${id}`), 50);
  };

  // A session in the past is Completed or needs following up; the current status always stays on offer.
  const statuses = SESSION_STATUSES.filter((s) => s === status || (past ? !AHEAD.includes(s) : existing || s !== 'Completed'));

  return (
    <Sheet title={title} fallback={back}>
      <View>
        <Label>Date</Label>
        <DateStepper value={date} onChange={changeDate} today={today} />
      </View>
      <View>
        <Label>Time (optional)</Label>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <TimePicker
              value={start}
              onChange={(v) => {
                setStart(v);
                if (v && end && end <= v) setEnd('');
                setTimeError('');
              }}
              placeholder="Starts"
              accessibilityLabel="Start time"
              invalid={!!timeError}
            />
          </View>
          <T mute style={{ marginTop: 12 }}>to</T>
          <View style={{ flex: 1 }}>
            <TimePicker
              value={end}
              onChange={(v) => {
                setEnd(v);
                setTimeError('');
              }}
              after={start || undefined}
              suggest="16:00"
              placeholder="Ends"
              accessibilityLabel="End time"
              invalid={!!timeError}
            />
          </View>
        </View>
        {!!timeError && <T size={13} style={{ color: c.bad, marginTop: 6 }}>{timeError}</T>}
      </View>
      <View>
        <Label>Status</Label>
        <Choice<SessionStatus> value={status} onChange={setStatus} options={statuses.map((s) => ({ key: s, label: s }))} />
        <T mute size={12} style={{ marginTop: 6 }}>
          {past ? 'The date has passed, so the session is logged as Completed.' : 'Hold means the date is held but not confirmed yet.'}
        </T>
      </View>
      <View>
        <Label>Writers / producers</Label>
        <Choice
          multi
          value={writers}
          onChange={(k) => {
            setError('');
            setWriters((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));
          }}
          options={people}
        />
        {!!error && <T size={13} style={{ color: c.bad, marginTop: 6 }}>{error}</T>}
      </View>
      <View>
        <Label>Artist</Label>
        <Input value={artist} onChangeText={setArtist} placeholder="Artist name" accessibilityLabel="Artist" style={{ marginBottom: 8 }} />
        <Choice value={artist} onChange={(k) => setArtist(artist === k ? '' : k)} options={artistsIn(data, backend ? [] : ARTISTS).map((a) => ({ key: a, label: a }))} />
        <T mute size={12} style={{ marginTop: 6 }}>Leave empty for a writing session.</T>
      </View>
      <View>
        <Label>Other writers & producers</Label>
        <NamePicker
          value={ext}
          onChange={setExt}
          suggest={collaborators}
          placeholder="Someone not on your roster"
          accessibilityLabel="Other writers and producers"
        />
      </View>
      <View style={{ gap: 8 }}>
        <Label>Studio</Label>
        <Input value={studio} onChangeText={setStudio} placeholder="Studio name" accessibilityLabel="Studio" />
        <Suggestions options={studioMatches.map((x) => x.name)} value={pickedStudio?.name} onPick={pickStudio} label={studios.length ? 'Studios you’ve used' : undefined} />
        {!!typedStudio && !pickedStudio && <T faint size={12}>A new studio. It’s saved for next time.</T>}
        <Input value={address} onChangeText={setAddress} placeholder="Address" accessibilityLabel="Studio address" />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Label>City</Label>
          <Input value={city} onChangeText={setCity} />
        </View>
        <View style={{ flex: 1 }}>
          <Label>Country</Label>
          <Input value={country} onChangeText={setCountry} />
        </View>
      </View>
      <View>
        <Label>Notes</Label>
        <Input value={notes} onChangeText={setNotes} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
        <Btn label="Cancel" onPress={() => closeForm(back)} style={{ flex: 1 }} />
        <Btn primary label={existing ? 'Save changes' : 'Create session'} onPress={save} style={{ flex: 2 }} />
      </View>
    </Sheet>
  );
}
