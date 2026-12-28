import { router } from 'expo-router';
import React, { useState } from 'react';
import { TextInputProps, View } from 'react-native';
import { CountryInput, Input, Label, ProChoice } from '../components/Form';
import { Sheet } from '../components/Shell';
import { Btn, T } from '../components/ui';
import { WRITER_COLORS } from '../lib/data';
import { useLayout } from '../lib/layout';
import { newId, useStore } from '../lib/store';
import { useColors } from '../lib/theme';

const FIELDS: { key: 'name' | 'role' | 'email' | 'city'; label: string; placeholder?: string; keyboardType?: TextInputProps['keyboardType'] }[] = [
  { key: 'name', label: 'Name', placeholder: 'First and last name' },
  { key: 'role', label: 'Role', placeholder: 'Producer / Writer' },
  { key: 'email', label: 'Email', placeholder: 'name@example.com', keyboardType: 'email-address' },
  { key: 'city', label: 'City' },
];

/** Adds a writer to the roster. With the backend, their page then offers an invite link. */
export default function NewWriter() {
  const c = useColors();
  const { data, mutate, isManager, backend } = useStore();
  const { desktop } = useLayout();
  const [form, setForm] = useState({ name: '', role: '', email: '', city: '', country: '', pro: '' });
  const [error, setError] = useState('');

  if (!isManager) {
    return (
      <Sheet title="Add writer" fallback="/writers">
        <T mute>Only managers can add writers.</T>
      </Sheet>
    );
  }

  const save = () => {
    const name = form.name.trim();
    if (!name) return setError('Add the writer’s name.');
    const id = newId();
    mutate('add writer', (d) => {
      d.W.push({
        id,
        name,
        role: form.role.trim(),
        city: form.city.trim(),
        country: form.country.trim(),
        pro: form.pro,
        email: form.email.trim(),
        phone: '',
        ipi: '',
        bio: '',
        color: WRITER_COLORS[d.W.length % WRITER_COLORS.length],
      });
    }, `${name} added to the roster`, true);
    router.replace(`/writer/${id}`);
  };

  return (
    <Sheet title="Add writer" fallback="/writers">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
        {FIELDS.map((f) => (
          <View key={f.key} style={{ width: desktop && f.key !== 'name' ? '50%' : '100%', paddingRight: desktop && f.key !== 'name' ? 12 : 0 }}>
            <Label>{f.label}</Label>
            <Input
              value={form[f.key]}
              onChangeText={(v) => {
                setForm((x) => ({ ...x, [f.key]: v }));
                if (f.key === 'name') setError('');
              }}
              placeholder={f.placeholder}
              keyboardType={f.keyboardType}
              autoCapitalize={f.key === 'email' ? 'none' : undefined}
              autoFocus={f.key === 'name'}
              accessibilityLabel={f.label}
              style={f.key === 'name' && error ? { borderColor: c.bad } : undefined}
            />
            {f.key === 'name' && !!error && <T size={12} style={{ color: c.bad, marginTop: 4 }}>{error}</T>}
          </View>
        ))}
        <View style={{ width: desktop ? '50%' : '100%', paddingRight: desktop ? 12 : 0 }}>
          <Label>Country</Label>
          <CountryInput value={form.country} onChange={(v) => setForm((x) => ({ ...x, country: v }))} />
        </View>
        <View style={{ width: desktop ? '50%' : '100%', paddingRight: desktop ? 12 : 0 }}>
          <Label>PRO</Label>
          <ProChoice value={form.pro} onChange={(v) => setForm((x) => ({ ...x, pro: v }))} />
        </View>
      </View>
      <T faint size={12}>
        {backend ? 'Next, send them an invite link from their page so they can sign in and see their own sessions, songs and tasks.' : `${data.W.length} writers on the roster now.`}
      </T>
      <Btn primary large label="Add to roster" onPress={save} />
    </Sheet>
  );
}
