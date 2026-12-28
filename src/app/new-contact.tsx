import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Choice, CountryInput, Input, Label } from '../components/Form';
import { Sheet } from '../components/Shell';
import { Btn, T } from '../components/ui';
import { CONTACT_KINDS, contactNamed } from '../lib/data';
import { useLayout } from '../lib/layout';
import { newId, useStore } from '../lib/store';
import { useColors } from '../lib/theme';

/** Saves an artist, or a writer or producer outside the roster. `name` and `kind` fill it in from a session. */
export default function NewContact() {
  const p = useLocalSearchParams<{ name?: string; kind?: string }>();
  const c = useColors();
  const { data, mutate, isManager } = useStore();
  const { desktop } = useLayout();
  const [name, setName] = useState(p.name ?? '');
  const [kind, setKind] = useState<string>(p.kind ?? 'Writer / Producer');
  const [country, setCountry] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  if (!isManager) {
    return (
      <Sheet title="Add contact" fallback="/contacts">
        <T mute>Only managers keep contacts.</T>
      </Sheet>
    );
  }

  const save = () => {
    const n = name.trim();
    if (!n) return setError('Add their name.');
    if (contactNamed(data, n)) return setError(`${n} is already in your contacts.`);
    const id = newId();
    mutate('add contact', (d) => {
      d.C.push({ id, name: n, kind, country: country.trim(), email: email.trim(), phone: phone.trim(), notes: notes.trim() });
    }, `${n} saved to contacts`, true);
    router.replace(`/contact/${id}`);
  };
  const half = { width: desktop ? '50%' : '100%', paddingRight: desktop ? 12 : 0 } as const;

  return (
    <Sheet title="Add contact" fallback="/contacts">
      <View>
        <Label>Name</Label>
        <Input
          value={name}
          onChangeText={(v) => {
            setName(v);
            setError('');
          }}
          placeholder="Artist or person’s name"
          autoFocus={!p.name}
          accessibilityLabel="Name"
          style={error ? { borderColor: c.bad } : undefined}
        />
        {!!error && <T size={12} style={{ color: c.bad, marginTop: 4 }}>{error}</T>}
      </View>
      <View>
        <Label>Type</Label>
        <Choice<string> value={kind} onChange={setKind} options={CONTACT_KINDS.map((k) => ({ key: k, label: k }))} />
      </View>
      <View>
        <Label>Country</Label>
        <CountryInput value={country} onChange={setCountry} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
        <View style={half}>
          <Label>Email</Label>
          <Input value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" accessibilityLabel="Email" />
        </View>
        <View style={half}>
          <Label>Phone</Label>
          <Input value={phone} onChangeText={setPhone} keyboardType="phone-pad" accessibilityLabel="Phone" />
        </View>
      </View>
      <View>
        <Label>Notes</Label>
        <Input value={notes} onChangeText={setNotes} multiline placeholder="Management, label, how you met…" accessibilityLabel="Notes" style={{ minHeight: 60, textAlignVertical: 'top' }} />
      </View>
      <Btn primary large label="Save contact" onPress={save} />
    </Sheet>
  );
}
