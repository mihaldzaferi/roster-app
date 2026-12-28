import Ionicons from '@expo/vector-icons/Ionicons';
import { Href, router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { COUNTRIES, PROS } from '../lib/data';
import { addDays, days, fmt, isoOf, pd } from '../lib/dates';
import { useColors } from '../lib/theme';
import { hoverOf, transition, web } from './motion';
import { Avatar, IconName, T } from './ui';

export function Label({ children }: { children: React.ReactNode }) {
  return <T mute size={12} style={{ marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 }}>{children}</T>;
}

/** The focus ring on the web: the field's own border in the accent colour, not the browser's square outline. */
export const focusRing = (focused: boolean, color: string) => [web({ outlineStyle: 'none' }), transition('border-color, box-shadow', 120), focused && { borderColor: color }];

export function Input(props: TextInputProps) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      placeholderTextColor={c.faint}
      {...props}
      onFocus={(e) => {
        setFocused(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        props.onBlur?.(e);
      }}
      style={[
        { borderWidth: 1, borderColor: c.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: c.ink, backgroundColor: c.panel, fontSize: 15 },
        props.style,
        ...focusRing(focused, c.acc),
      ]}
    />
  );
}

export function Choice<K extends string>({ options, value, onChange, multi }: {
  options: { key: K; label: string }[];
  value: K | K[];
  onChange: (k: K) => void;
  multi?: boolean;
}) {
  const c = useColors();
  const isOn = (k: K) => (multi ? (value as K[]).includes(k) : value === k);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {options.map((o) => {
        const on = isOn(o.key);
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole={multi ? 'checkbox' : 'radio'}
            accessibilityState={multi ? { checked: on } : { selected: on }}
            // The web reads the chosen state from here (it ignores accessibilityState).
            aria-checked={on}
            style={{
              paddingHorizontal: 11,
              paddingVertical: 7,
              borderRadius: 9,
              borderWidth: 1,
              borderColor: on ? c.acc : c.line,
              backgroundColor: on ? c.accSoft : c.panel,
            }}
          >
            <Text style={{ color: on ? c.acc : c.ink, fontWeight: on ? '600' : '400', fontSize: 13 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Leaves a form or modal. When it was opened directly (from a link, or as the first screen
 * after a reload) there's no screen behind it, so go to `fallback` instead of failing silently.
 */
export function closeForm(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/** "Cancel" for the left side of a modal form's navigation bar. */
export function HeaderCancel({ fallback }: { fallback?: Href }) {
  const c = useColors();
  return (
    <Pressable onPress={() => closeForm(fallback)} hitSlop={10} accessibilityRole="button">
      <Text style={{ color: c.acc, fontSize: 17 }}>Cancel</Text>
    </Pressable>
  );
}

const relativeDay = (value: string, today: string) => {
  const n = days(today, value);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return n > 0 ? `In ${n} days` : `${-n} days ago`;
};

function DayArrow({ icon, label, onPress, size = 38 }: { icon: IconName; label: string; onPress: () => void; size?: number }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={(state) => [
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: c.sunk, opacity: state.pressed ? 0.6 : 1 },
        transition('background-color'),
        hoverOf(state) && { backgroundColor: c.line },
      ]}
    >
      <Ionicons name={icon} size={size > 34 ? 18 : 16} color={c.acc} />
    </Pressable>
  );
}

/** A month to pick a day from, for dates further away than the arrows comfortably reach. */
function MiniMonth({ value, today, onPick }: { value: string; today: string; onPick: (v: string) => void }) {
  const c = useColors();
  const start = pd(value);
  const [[y, m], setYm] = useState<[number, number]>([start.getFullYear(), start.getMonth()]);
  const first = new Date(y, m, 1);
  const offset = (first.getDay() + 6) % 7;
  const weeks = Array.from({ length: Math.ceil((offset + new Date(y, m + 1, 0).getDate()) / 7) }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => new Date(y, m, 1 - offset + w * 7 + i)),
  );
  const move = (d: number) => {
    const next = new Date(y, m + d, 1);
    setYm([next.getFullYear(), next.getMonth()]);
  };
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4, marginBottom: 6 }}>
        <T bold size={15} style={{ flex: 1 }}>{first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</T>
        <DayArrow icon="chevron-back" label="Previous month" onPress={() => move(-1)} size={32} />
        <DayArrow icon="chevron-forward" label="Next month" onPress={() => move(1)} size={32} />
      </View>
      <View style={{ flexDirection: 'row' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', color: c.faint, fontSize: 12, fontWeight: '600', paddingBottom: 2 }}>{d}</Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={isoOf(week[0])} style={{ flexDirection: 'row' }}>
          {week.map((d) => {
            const k = isoOf(d);
            const on = k === value;
            const isToday = k === today;
            const inMonth = d.getMonth() === m;
            return (
              <Pressable
                key={k}
                onPress={() => onPick(k)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={fmt(k, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}
              >
                {(state) => (
                  <View
                    style={[
                      { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
                      { backgroundColor: on ? c.acc : isToday ? c.accSoft : hoverOf(state) ? c.sunk : 'transparent' },
                      transition('background-color', 120),
                    ]}
                  >
                    <Text style={{ fontSize: 14, color: on ? c.onAcc : inMonth ? c.ink : c.faint, fontWeight: on || isToday ? '700' : '400', fontVariant: ['tabular-nums'] }}>
                      {d.getDate()}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Steps a day at a time, jumps to common days, or opens a month to pick from. */
export function DateStepper({ value, onChange, today }: { value: string; onChange: (v: string) => void; today: string }) {
  const c = useColors();
  const [picking, setPicking] = useState(false);
  const quick: [string, string][] = [
    ['Today', today],
    ['Tomorrow', addDays(today, 1)],
    ['In 3 days', addDays(today, 3)],
    ['Next week', addDays(today, 7)],
  ];
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <DayArrow icon="chevron-back" label="Previous day" onPress={() => onChange(addDays(value, -1))} />
        <Pressable
          onPress={() => setPicking((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: picking }}
          accessibilityLabel={`${fmt(value, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}. Pick a date from the calendar`}
          style={(state) => [
            { flex: 1, alignItems: 'center', paddingVertical: 4, borderRadius: 10 },
            transition('background-color'),
            (picking || hoverOf(state)) && { backgroundColor: c.sunk },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="calendar-outline" size={16} color={c.acc} />
            <T bold size={17}>{fmt(value, { weekday: 'long', day: 'numeric', month: 'long', ...(value.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })}</T>
            <Ionicons name={picking ? 'chevron-up' : 'chevron-down'} size={14} color={c.faint} />
          </View>
          <T mute size={13}>{relativeDay(value, today)}</T>
        </Pressable>
        <DayArrow icon="chevron-forward" label="Next day" onPress={() => onChange(addDays(value, 1))} />
      </View>
      {picking && (
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, paddingTop: 12 }}>
          <MiniMonth
            value={value}
            today={today}
            onPick={(v) => {
              onChange(v);
              setPicking(false);
            }}
          />
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {quick.map(([label, v]) => {
          const on = v === value;
          return (
            <Pressable
              key={label}
              onPress={() => onChange(v)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9, backgroundColor: on ? c.accSoft : c.sunk }}
            >
              <Text numberOfLines={1} style={{ fontSize: 13, color: on ? c.acc : c.ink, fontWeight: on ? '600' : '500' }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Just a month calendar, always open, with the chosen day spelled out under it. */
export function DateCalendar({ value, onChange, today }: { value: string; onChange: (v: string) => void; today: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 12 }}>
      <MiniMonth value={value} today={today} onPick={onChange} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, paddingHorizontal: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
        <Ionicons name="calendar-outline" size={16} color={c.acc} />
        <T bold size={15}>{fmt(value, { weekday: 'long', day: 'numeric', month: 'long', ...(value.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })}</T>
        <T mute size={14}>· {relativeDay(value, today)}</T>
      </View>
    </View>
  );
}

/** Pick a person by avatar, four to a row. With a list as `value`, several can be picked; `onChange` gets the one tapped. */
export function PersonPicker({ people, value, onChange }: {
  people: { id: string; label: string }[];
  value: string | string[];
  onChange: (id: string) => void;
}) {
  const c = useColors();
  const multi = Array.isArray(value);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }} accessibilityRole={multi ? undefined : 'radiogroup'}>
      {people.map((p) => {
        const on = multi ? value.includes(p.id) : p.id === value;
        return (
          <Pressable
            key={p.id}
            onPress={() => onChange(p.id)}
            accessibilityRole={multi ? 'checkbox' : 'radio'}
            accessibilityState={multi ? { checked: on } : { selected: on }}
            aria-checked={on}
            accessibilityLabel={p.label}
            style={({ pressed }) => ({ width: '25%', alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}
          >
            <View>
              <View style={{ padding: 2, borderRadius: 29, borderWidth: 2, borderColor: on ? c.acc : 'transparent' }}>
                <Avatar id={p.id} size={46} />
              </View>
              {on && (
                <View
                  style={{
                    position: 'absolute',
                    top: -2,
                    right: -2,
                    width: 20,
                    height: 20,
                    borderRadius: 10,
                    backgroundColor: c.acc,
                    borderWidth: 2,
                    borderColor: c.panel,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="checkmark" size={11} color={c.onAcc} />
                </View>
              )}
            </View>
            <Text numberOfLines={1} style={{ fontSize: 13, color: on ? c.acc : c.ink, fontWeight: on ? '600' : '400' }}>{p.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * An optional choice that stays folded into one row ("Artist · None") until tapped,
 * so long option lists don't crowd the form.
 */
export function PickRow({ icon, label, value, options, onChange, open, onToggle, last }: {
  icon: IconName;
  label: string;
  value: string;
  options: { key: string; label: string }[];
  onChange: (k: string) => void;
  open: boolean;
  onToggle: () => void;
  last?: boolean;
}) {
  const c = useColors();
  const selected = options.find((o) => o.key === value);
  return (
    <View style={{ borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: c.line }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${label}: ${selected ? selected.label : 'none'}`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, opacity: pressed ? 0.6 : 1 })}
      >
        <Ionicons name={icon} size={20} color={c.mute} />
        <T size={16} style={{ flex: 1 }}>{label}</T>
        <T size={15} numberOfLines={1} style={{ maxWidth: '55%', color: selected ? c.acc : c.faint, fontWeight: selected ? '600' : '400' }}>
          {selected ? selected.label : 'None'}
        </T>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.faint} />
      </Pressable>
      {open && (
        <View style={{ paddingBottom: 14 }}>
          <Choice
            options={[{ key: '', label: 'None' }, ...options]}
            value={value}
            onChange={(k) => {
              onChange(k);
              onToggle();
            }}
          />
        </View>
      )}
    </View>
  );
}

/** "9" → "09:00", "930" → "09:30", "14.30" → "14:30". Null when it isn't a time of day; '' when empty. */
export function normalizeTime(v: string): string | null {
  const t = v.trim();
  if (!t) return '';
  const m = t.match(/^(\d{1,2})(?:[:.,h ]?(\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Every half hour of the day, "00:00" to "23:30". */
const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** "45 min", "2 h", "2 h 30 min". */
const lengthText = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);
const ROW = 38;

/**
 * Picks a time of day from a list of half hours, the way calendar apps do, instead of typing it.
 * With `after` (an end time), only later times are offered, each with how long that makes it.
 */
export function TimePicker({ value, onChange, placeholder, after, suggest = '10:00', accessibilityLabel, invalid }: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  after?: string;
  /** Where the list opens when nothing is picked yet. */
  suggest?: string;
  accessibilityLabel: string;
  invalid?: boolean;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const list = useRef<ScrollView>(null);
  // A time set before (say 10:15) stays in the list even though it isn't on the half hour.
  const times = Array.from(new Set([...HALF_HOURS, ...(value ? [value] : [])]))
    .filter((t) => !after || t > after)
    .sort();
  const target = value || (after ? times.find((t) => minutesOf(t) >= minutesOf(after) + 240) ?? times[0] : suggest);
  const index = Math.max(0, times.indexOf(target ?? ''));
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}: ${value || 'not set'}`}
        accessibilityState={{ expanded: open }}
        style={(state) => [
          { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, height: 44, backgroundColor: c.panel },
          { borderColor: invalid ? c.bad : open ? c.acc : hoverOf(state) ? c.faint : c.line },
          transition('border-color'),
        ]}
      >
        <Ionicons name="time-outline" size={17} color={value ? c.acc : c.faint} />
        <Text style={{ flex: 1, fontSize: 15, color: value ? c.ink : c.faint, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
          {value || placeholder}
        </Text>
        {value ? (
          <Pressable
            onPress={() => {
              onChange('');
              setOpen(false);
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Clear ${accessibilityLabel.toLowerCase()}`}
          >
            <Ionicons name="close-circle" size={18} color={c.faint} />
          </Pressable>
        ) : (
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={c.faint} />
        )}
      </Pressable>
      {open && (
        <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, backgroundColor: c.panel, overflow: 'hidden' }}>
          <ScrollView
            ref={list}
            style={{ maxHeight: ROW * 6 }}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            onLayout={() => list.current?.scrollTo({ y: Math.max(0, (index - 2) * ROW), animated: false })}
          >
            {times.map((t) => {
              const on = t === value;
              return (
                <Pressable
                  key={t}
                  onPress={() => {
                    onChange(t);
                    setOpen(false);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={(state) => [
                    { height: ROW, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
                    { backgroundColor: on ? c.accSoft : hoverOf(state) ? c.sunk : 'transparent' },
                  ]}
                >
                  <Text style={{ fontSize: 15, color: on ? c.acc : c.ink, fontWeight: on ? '700' : '500', fontVariant: ['tabular-nums'] }}>{t}</Text>
                  {!!after && <Text style={{ fontSize: 13, color: c.faint }}>{lengthText(minutesOf(t) - minutesOf(after))}</Text>}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

/** Chips to tap for a quick answer. The one matching `value` shows as chosen; tapping it again clears it. */
export function Suggestions({ options, value, onPick, label }: { options: string[]; value?: string; onPick: (v: string) => void; label?: string }) {
  if (!options.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {!!label && <T faint size={12}>{label}</T>}
      <Choice<string>
        value={value ?? ''}
        onChange={(k) => onPick(k === value ? '' : k)}
        options={options.map((o) => ({ key: o, label: o }))}
      />
    </View>
  );
}

/** A writer's PRO: TONO, STIM or KODA. Any other value they already had stays as a choice. */
export function ProChoice({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const options = value && !PROS.includes(value) ? [...PROS, value] : PROS;
  return <Suggestions options={options} value={value} onPick={onChange} />;
}

/** Where someone is from: type it, or tap one of the common countries. */
export function CountryInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const typed = value.trim().toLowerCase();
  const known = COUNTRIES.some((x) => x.toLowerCase() === typed);
  const matches = known ? [] : COUNTRIES.filter((x) => x.toLowerCase().startsWith(typed)).slice(0, 6);
  return (
    <View style={{ gap: 8 }}>
      <Input value={value} onChangeText={onChange} placeholder="Country" accessibilityLabel="Country" />
      {matches.length > 0 && <Suggestions options={matches} onPick={onChange} />}
    </View>
  );
}

/**
 * Names picked from a list as you type, or added new. Shows the chosen names as chips with ×.
 * `suggest` is everyone known; whatever is typed and added that isn't on it is new.
 */
export function NamePicker({ value, onChange, suggest, placeholder, accessibilityLabel }: {
  value: string[];
  onChange: (names: string[]) => void;
  suggest: string[];
  placeholder: string;
  accessibilityLabel: string;
}) {
  const c = useColors();
  const [text, setText] = useState('');
  const has = (n: string) => value.some((v) => v.toLowerCase() === n.toLowerCase());
  const add = (n: string) => {
    const name = n.trim();
    if (name && !has(name)) onChange([...value, name]);
    setText('');
  };
  const typed = text.trim().toLowerCase();
  const matches = suggest.filter((n) => !has(n) && (!typed || n.toLowerCase().includes(typed))).slice(0, typed ? 8 : 10);
  const isNew = !!typed && !suggest.some((n) => n.toLowerCase() === typed) && !has(text);
  return (
    <View style={{ gap: 8 }}>
      {value.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {value.map((n) => (
            <View
              key={n}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 11, paddingRight: 6, paddingVertical: 6, borderRadius: 9, backgroundColor: c.accSoft, borderWidth: 1, borderColor: c.acc }}
            >
              <Text style={{ color: c.acc, fontWeight: '600', fontSize: 13 }}>{n}</Text>
              <Pressable onPress={() => onChange(value.filter((v) => v !== n))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${n}`}>
                <Ionicons name="close" size={15} color={c.acc} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Input
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => add(text)}
          placeholder={placeholder}
          accessibilityLabel={accessibilityLabel}
          returnKeyType="done"
          blurOnSubmit={false}
          style={{ flex: 1 }}
        />
        {!!typed && <Pressable
          onPress={() => add(text)}
          accessibilityRole="button"
          style={(state) => [
            { justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: c.acc },
            hoverOf(state) && { opacity: 0.88 },
          ]}
        >
          <Text style={{ color: c.onAcc, fontWeight: '600', fontSize: 14 }}>Add</Text>
        </Pressable>}
      </View>
      {isNew && <T faint size={12}>“{text.trim()}” is new. They’ll be saved to your contacts.</T>}
      {matches.length > 0 && (
        <Choice<string> value="" onChange={add} options={matches.map((n) => ({ key: n, label: `+ ${n}` }))} />
      )}
    </View>
  );
}
