import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MANAGER_ID, nameOf, writerById } from '../lib/data';
import { PAGE_MAX, useLayout } from '../lib/layout';
import { openLink, splitLinks } from '../lib/links';
import { useStore } from '../lib/store';
import { Colors, Tone, toneColors, useColors } from '../lib/theme';
import { HoverBg, Reveal, WEB, hoverOf, transition, useCountUp } from './motion';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Soft lift for cards and tiles. Invisible on the dark background, where the border does the work. */
const lift: ViewStyle = { shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 1 };

/** The signed-in person's avatar; opens Profile, which isn't a tab. */
function AccountButton() {
  const { accountId } = useStore();
  return (
    <Pressable onPress={() => router.push('/profile')} hitSlop={6} accessibilityRole="button" accessibilityLabel="Profile and settings">
      {({ pressed }) => (
        <View style={{ opacity: pressed ? 0.7 : 1 }}>
          <Avatar id={accountId} size={38} />
        </View>
      )}
    </Pressable>
  );
}

/**
 * Scrolling page. Pass `title` on tab screens (which hide the navigation bar) to get a large
 * title, an optional `right` action and the profile avatar; stack screens keep their
 * navigation bar and omit it.
 */
export function Screen({ children, title, subtitle, right, narrow }: {
  children: React.ReactNode;
  title?: string;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
  /** On desktop, keep a reading width instead of the full page width (forms, settings). */
  narrow?: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { desktop } = useLayout();
  const large = title !== undefined;
  const gap = desktop ? 24 : 20;
  // On the web each section fades up in turn. Columns and Grid stagger their own items.
  const sections = WEB
    ? React.Children.map(children, (child, i) =>
        !child || (React.isValidElement(child) && (child.type as { staggers?: boolean }).staggers) ? (
          child
        ) : (
          <Reveal index={i + 1} style={{ gap }}>
            {child}
          </Reveal>
        ),
      )
    : children;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          desktop
            ? { paddingHorizontal: 40, paddingTop: large ? 36 : 12, paddingBottom: 72, gap, width: '100%', maxWidth: narrow ? 860 : PAGE_MAX, alignSelf: 'center' }
            : { padding: 16, paddingTop: large ? insets.top + 14 : 16, paddingBottom: 48, gap },
        ]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {large && (
          <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: desktop ? 0 : -4 }}>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={{ fontSize: desktop ? 36 : 32, fontWeight: '800', color: c.ink, letterSpacing: desktop ? -0.9 : -0.6 }}>
                {title}
              </Text>
              {typeof subtitle === 'string' ? <T mute size={15} style={{ marginTop: 2 }}>{subtitle}</T> : subtitle}
            </View>
            {right}
            {/* On desktop the account sits at the bottom of the sidebar. */}
            {!desktop && <AccountButton />}
          </Reveal>
        )}
        {sections}
      </ScrollView>
      {/* Keeps scrolled content from running under the status bar. */}
      {large && !desktop && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: c.bg }} />
      )}
    </View>
  );
}

/**
 * A main column beside a narrower side column on desktop. Each item fades up in turn.
 * Only used where `useLayout().split` is true; phones keep their own single-column order.
 */
export function Columns({ left, right, ratio = 1.55 }: { left: React.ReactNode[]; right: React.ReactNode[]; ratio?: number }) {
  const gap = 24;
  const column = (items: React.ReactNode[], offset: number) =>
    items.filter(Boolean).map((item, i) => (
      <Reveal key={i} index={offset + i * 2} style={{ gap }}>
        {item}
      </Reveal>
    ));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap }}>
      <View style={{ flex: ratio, minWidth: 0, gap }}>{column(left, 1)}</View>
      <View style={{ flex: 1, minWidth: 0, gap }}>{column(right, 2)}</View>
    </View>
  );
}
Columns.staggers = true;

/** Cards in rows of `cols`, each card as wide as the others; the last row keeps the same widths. */
export function Grid({ cols, gap = 16, children }: { cols: number; gap?: number; children: React.ReactNode }) {
  const items = React.Children.toArray(children);
  const rows = Array.from({ length: Math.ceil(items.length / cols) }, (_, r) => items.slice(r * cols, r * cols + cols));
  return (
    <View style={{ gap }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap }}>
          {row.map((item, i) => (
            <Reveal key={i} index={r * cols + i + 1} style={{ flex: 1, minWidth: 0 }}>
              {item}
            </Reveal>
          ))}
          {Array.from({ length: cols - row.length }, (_, i) => (
            <View key={`pad${i}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}
Grid.staggers = true;

const cardStyle = (c: Colors): ViewStyle => ({
  backgroundColor: c.panel,
  borderRadius: 16,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: c.line,
  padding: 16,
});

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[lift, cardStyle(c), style]}>{children}</View>;
}

/** A card that opens something. On the web it lifts a little under the pointer. */
export function PressCard({ children, onPress, style, accessibilityLabel }: {
  children: React.ReactNode;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={(state) => [
        lift,
        cardStyle(c),
        transition(),
        hoverOf(state) && { transform: [{ translateY: -3 }], shadowOpacity: 0.1, shadowRadius: 22, shadowOffset: { width: 0, height: 10 } },
        state.pressed && (WEB ? { transform: [{ scale: 0.985 }] } : { opacity: 0.85 }),
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

/**
 * A heading above a card or list. `small` is the quieter, uppercase variant used to split one
 * list into groups (Today, This week…).
 */
export function Section({ title, count, action, small, tone, children }: {
  title: string;
  count?: number;
  action?: { label: string; onPress: () => void };
  small?: boolean;
  tone?: 'bad';
  children: React.ReactNode;
}) {
  const c = useColors();
  return (
    <View style={{ gap: small ? 8 : 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
        <Text
          accessibilityRole="header"
          style={
            small
              ? { fontSize: 13, fontWeight: '600', color: tone === 'bad' ? c.bad : c.mute, textTransform: 'uppercase', letterSpacing: 0.6 }
              : { fontSize: 20, fontWeight: '700', color: c.ink, letterSpacing: -0.3 }
          }
        >
          {title}
        </Text>
        {count !== undefined && (
          <Text style={{ fontSize: small ? 13 : 16, fontWeight: '600', color: c.faint, fontVariant: ['tabular-nums'] }}>{count}</Text>
        )}
        <View style={{ flex: 1 }} />
        {action && (
          <Pressable onPress={action.onPress} hitSlop={10} accessibilityRole="button">
            {(state) => (
              <Text style={[{ color: c.acc, fontSize: 15, fontWeight: '600', opacity: state.pressed ? 0.5 : hoverOf(state) ? 0.75 : 1 }, transition('opacity')]}>
                {action.label}
              </Text>
            )}
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

/** Round action next to a large title. With a label it becomes a soft pill. */
export function HeaderButton({ icon, label, onPress, accessibilityLabel, primary }: {
  icon: IconName;
  label?: string;
  onPress: () => void;
  accessibilityLabel?: string;
  primary?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={(state) => [
        {
          height: 38,
          minWidth: 38,
          borderRadius: 19,
          paddingHorizontal: label ? 14 : 0,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 5,
          backgroundColor: primary ? c.acc : c.accSoft,
          opacity: state.pressed ? 0.7 : 1,
        },
        transition(),
        hoverOf(state) && { transform: [{ translateY: -1 }], opacity: 0.88 },
      ]}
    >
      <Ionicons name={icon} size={label ? 17 : 22} color={primary ? c.onAcc : c.acc} />
      {label && <Text style={{ color: primary ? c.onAcc : c.acc, fontSize: 14, fontWeight: '600' }}>{label}</Text>}
    </Pressable>
  );
}

export function CardTitle({ title, right, children }: { title: string; right?: React.ReactNode; children?: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: c.ink }}>{title}</Text>
      {children}
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}

export function T({ children, style, mute, faint, bold, size, numberOfLines, selectable }: {
  children: React.ReactNode;
  selectable?: boolean;
  style?: StyleProp<TextStyle>;
  mute?: boolean;
  faint?: boolean;
  bold?: boolean;
  size?: number;
  numberOfLines?: number;
}) {
  const c = useColors();
  return (
    <Text
      numberOfLines={numberOfLines}
      selectable={selectable}
      style={[
        { color: mute ? c.mute : faint ? c.faint : c.ink, fontSize: size ?? 14, fontWeight: bold ? '600' : '400' },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** Text in which web addresses are links: tap one to open it (in a new tab on the web). */
export function LinkText({ text, style, mute, size, numberOfLines }: {
  text: string;
  style?: StyleProp<TextStyle>;
  mute?: boolean;
  size?: number;
  numberOfLines?: number;
}) {
  const c = useColors();
  const pieces = splitLinks(text);
  return (
    <Text numberOfLines={numberOfLines} selectable style={[{ color: mute ? c.mute : c.ink, fontSize: size ?? 14 }, style]}>
      {pieces.map((p, i) =>
        p.url ? (
          <Text
            key={i}
            accessibilityRole="link"
            onPress={() => openLink(p.url!)}
            // Long addresses break anywhere instead of pushing the card wider.
            style={[{ color: c.acc, textDecorationLine: 'underline' }, WEB && ({ wordBreak: 'break-all', cursor: 'pointer' } as TextStyle)]}
          >
            {p.text}
          </Text>
        ) : (
          p.text
        ),
      )}
    </Text>
  );
}

export function Pill({ label, tone = 'neutral', dot = true }: { label: string; tone?: Tone; dot?: boolean }) {
  const c = useColors();
  const { fg, bg } = toneColors(c, tone);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: bg, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' }}>
      {dot && tone !== 'plain' && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} />}
      <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function Chip({ label, onPress, selected }: { label: string; onPress?: () => void; selected?: boolean }) {
  const c = useColors();
  const inner = (
    <Text
      style={{
        fontSize: 12,
        color: selected ? c.acc : c.mute,
        backgroundColor: selected ? c.accSoft : c.sunk,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        overflow: 'hidden',
        fontWeight: selected ? '600' : '400',
      }}
    >
      {label}
    </Text>
  );
  if (!onPress) return inner;
  return (
    <Pressable onPress={onPress} hitSlop={4} accessibilityRole="button">
      {inner}
    </Pressable>
  );
}

export function Avatar({ id, size = 28, ring }: { id: string; size?: number; ring?: boolean }) {
  const c = useColors();
  const { photos } = useStore();
  const w = writerById(id);
  const name = nameOf(id);
  // Words that start with a letter, so "Assistant (example)" is "A", not "A(".
  const initials = name.split(/\s+/).filter((p) => p && p[0].toLowerCase() !== p[0].toUpperCase()).map((p) => p[0].toUpperCase()).join('').slice(0, 2);
  const base: ViewStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: ring ? 2 : 0,
    borderColor: c.panel,
    overflow: 'hidden',
    backgroundColor: w ? w.color : id === MANAGER_ID ? '#5b5650' : '#8a867e',
  };
  if (photos[id]) {
    return (
      <View style={base}>
        <Image source={{ uri: photos[id] }} style={{ width: size, height: size }} accessibilityLabel={name} />
      </View>
    );
  }
  return (
    <View style={base} accessibilityLabel={name}>
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

export function AvatarStack({ ids, size = 24 }: { ids: string[]; size?: number }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {ids.map((id, i) => (
        <View key={id} style={{ marginLeft: i ? -8 : 0 }}>
          <Avatar id={id} size={size} ring />
        </View>
      ))}
    </View>
  );
}

export function Btn({ label, onPress, primary, danger, small, large, style }: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  /** For something that can't easily be taken back: red text, or a red button with `primary`. */
  danger?: boolean;
  small?: boolean;
  /** Full-size call to action, e.g. the submit button at the bottom of a form. */
  large?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const fill = danger ? c.bad : c.acc;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={(state) => [
        {
          backgroundColor: primary ? fill : c.panel,
          borderColor: primary ? fill : c.line,
          borderWidth: 1,
          borderRadius: large ? 14 : 9,
          paddingHorizontal: small ? 10 : 14,
          paddingVertical: small ? 5 : large ? 15 : 9,
          opacity: state.pressed ? 0.7 : 1,
          alignItems: 'center',
        },
        transition(),
        hoverOf(state) && (primary ? { opacity: 0.88 } : { backgroundColor: c.sunk, borderColor: c.faint }),
        style,
      ]}
    >
      <Text style={{ color: primary ? c.onAcc : danger ? c.bad : c.ink, fontWeight: '600', fontSize: small ? 12 : large ? 17 : 14 }}>{label}</Text>
    </Pressable>
  );
}

/**
 * Scrolling filter chips. `bleed` lets them run to the screen edges when placed directly on a
 * Screen, so a chip that doesn't fit slides under the edge instead of being cut by the margin.
 */
export function Seg<K extends string>({ options, value, onChange, bleed }: {
  /** `lead` goes before the label, e.g. a person's avatar. */
  options: { key: K; label: string; count?: number; lead?: React.ReactNode }[];
  value: K;
  onChange: (k: K) => void;
  bleed?: boolean;
}) {
  const c = useColors();
  const { desktop } = useLayout();
  const chips = options.map((o) => {
    const on = o.key === value;
    return (
      <Pressable
        key={o.key}
        onPress={() => onChange(o.key)}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={o.count !== undefined ? `${o.label}, ${o.count}` : o.label}
        style={(state) => [
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingLeft: o.lead ? 5 : 14,
            paddingRight: 14,
            paddingVertical: o.lead ? 4 : 7,
            borderRadius: 99,
            borderWidth: 1,
            borderColor: on ? c.acc : c.line,
            backgroundColor: on ? c.acc : c.panel,
          },
          transition(),
          !on && hoverOf(state) && { borderColor: c.faint, backgroundColor: c.sunk },
        ]}
      >
        {o.lead}
        <Text style={{ color: on ? c.onAcc : c.ink, fontSize: 14, fontWeight: on ? '600' : '500' }}>{o.label}</Text>
        {o.count !== undefined && (
          <Text style={{ color: on ? c.onAcc : c.faint, opacity: on ? 0.75 : 1, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
            {o.count}
          </Text>
        )}
      </Pressable>
    );
  });
  // Sideways scrolling suits a thumb, not a mouse, so on desktop the chips wrap instead.
  if (desktop) return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{chips}</View>;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={bleed ? { marginHorizontal: -16 } : undefined}
      contentContainerStyle={{ gap: 8, paddingHorizontal: bleed ? 16 : 0 }}
    >
      {chips}
    </ScrollView>
  );
}

/** iOS-style segmented control for two or three equal choices. */
export function Segmented<K extends string>({ options, value, onChange }: {
  options: { key: K; label: string; count?: number }[];
  value: K;
  onChange: (k: K) => void;
}) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.sunk, borderRadius: 11, padding: 3 }} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={(state) => [
              { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 5, paddingVertical: 7, paddingHorizontal: 6, borderRadius: 8 },
              transition('background-color, box-shadow'),
              on ? [lift, { backgroundColor: c.raised }] : hoverOf(state) && { backgroundColor: c.line },
            ]}
          >
            <Text numberOfLines={1} style={{ color: on ? c.ink : c.mute, fontSize: 14, fontWeight: on ? '600' : '500' }}>{o.label}</Text>
            {o.count !== undefined && <Text style={{ color: c.faint, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{o.count}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

/** On/off switch in the accent colour. */
export function Toggle({ value, onValueChange }: { value: boolean; onValueChange: (on: boolean) => void }) {
  const c = useColors();
  // react-native-web ignores `thumbColor` while on and uses its own (teal) `activeThumbColor`.
  const webThumb = { activeThumbColor: '#ffffff' } as object;
  return <Switch value={value} onValueChange={onValueChange} trackColor={{ true: c.acc, false: c.line }} thumbColor="#ffffff" {...webThumb} />;
}

/** Counts up on the web; text values like "23%" show as they are. With `of`, shows "n / of", e.g. yours out of everyone's. */
export function KpiNumber({ n, of, size }: { n: number | string; of?: number; size: number }) {
  const c = useColors();
  const counted = useCountUp(typeof n === 'number' ? n : 0);
  return (
    <Text style={{ fontSize: size, fontWeight: '700', color: c.ink, fontVariant: ['tabular-nums'], letterSpacing: -0.5 }}>
      {typeof n === 'number' ? counted : n}
      {of !== undefined && <Text style={{ fontSize: size * 0.62, fontWeight: '600', color: c.faint, letterSpacing: 0 }}> / {of}</Text>}
    </Text>
  );
}

export function Kpi({ n, of, label, icon, tone = 'acc', onPress }: {
  n: number | string;
  of?: number;
  label: string;
  icon?: IconName;
  tone?: Tone;
  onPress?: () => void;
}) {
  const c = useColors();
  const { desktop } = useLayout();
  const { fg, bg } = toneColors(c, tone);
  const iconSize = desktop ? 36 : 30;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={of !== undefined ? `${n} of ${of} ${label}` : `${n} ${label}`}
      style={(state) => [
        lift,
        { backgroundColor: c.panel, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line },
        desktop ? { flex: 1, minWidth: 0, padding: 18 } : { padding: 14, width: 138 },
        transition(),
        !!onPress && hoverOf(state) && { transform: [{ translateY: -3 }], shadowOpacity: 0.1, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } },
        state.pressed && { opacity: 0.7 },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: desktop ? 14 : 10 }}>
        {icon ? (
          <View style={{ width: iconSize, height: iconSize, borderRadius: iconSize / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={icon} size={desktop ? 18 : 16} color={fg} />
          </View>
        ) : (
          <View />
        )}
        {desktop && !!onPress && <Ionicons name="arrow-forward" size={16} color={c.faint} />}
      </View>
      <KpiNumber n={n} of={of} size={desktop ? 32 : 26} />
      <Text numberOfLines={2} style={{ fontSize: desktop ? 13 : 12, color: c.mute, marginTop: 1 }}>{label}</Text>
    </Pressable>
  );
}

export function KpiRow({ children }: { children: React.ReactNode }) {
  const { desktop } = useLayout();
  if (desktop) return <View style={{ flexDirection: 'row', gap: 14 }}>{children}</View>;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // Vertical padding leaves room for the tiles' shadow, which a ScrollView would otherwise clip.
      contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingVertical: 4 }}
      style={{ marginHorizontal: -16, marginVertical: -4 }}
    >
      {children}
    </ScrollView>
  );
}

export function Divider() {
  const c = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />;
}

export function Empty({ text }: { text: string }) {
  return <T faint size={13} style={{ paddingVertical: 6 }}>{text}</T>;
}

/** A labelled value in a two-column grid. `full` takes the whole row, for values that need the width (an email address). */
export function Field({ k, v, full }: { k: string; v: React.ReactNode; full?: boolean }) {
  return (
    <View style={{ width: full ? '100%' : '50%', paddingVertical: 6, paddingRight: 8 }}>
      <T mute size={12}>{k}</T>
      {typeof v === 'string' ? <T bold>{v}</T> : v}
    </View>
  );
}

export function ListRow({ children, onPress, last }: { children: React.ReactNode; onPress?: () => void; last?: boolean }) {
  const c = useColors();
  // A row that does nothing itself is a plain view: a disabled row would also disable, for screen
  // readers, any button inside it.
  if (!onPress) {
    return <View style={{ paddingVertical: 12, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: c.line }}>{children}</View>;
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => ({
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: c.line,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {(state) => (
        <>
          {!!onPress && <HoverBg on={hoverOf(state)} />}
          {children}
        </>
      )}
    </Pressable>
  );
}

export function useThemedStyles<S>(make: (c: Colors) => S): S {
  const c = useColors();
  return React.useMemo(() => make(c), [c, make]);
}
