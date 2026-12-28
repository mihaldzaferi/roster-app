import { router } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import { Choice, Input, Label } from '../components/Form';
import { ROLE_LABEL } from '../components/Shell';
import { Avatar, Btn, Card, CardTitle, Columns, Empty, ListRow, Pill, Screen, T } from '../components/ui';
import { MANAGER_ID, ROSTER } from '../lib/data';
import { fmtShort, isoOf } from '../lib/dates';
import { useLayout } from '../lib/layout';
import { Person, StaffRole, useStore } from '../lib/store';
import { Tone, useColors } from '../lib/theme';

const ROLES: { key: StaffRole | 'writer'; name: string; text: string }[] = [
  { key: 'admin', name: 'Admin', text: 'Everything in the workspace, and the only role that invites colleagues, changes their roles and removes access.' },
  { key: 'manager', name: 'Manager', text: 'All writers, sessions, songs, splits and tasks. Invites writers. Their internal tasks are their own.' },
  { key: 'publisher', name: 'Publisher', text: 'The same access as a manager, for the publishing side: splits, registrations and contracts.' },
  { key: 'writer', name: 'Writer / Producer', text: 'Only their own profile, sessions, songs, splits and the tasks meant for them. Never other writers or internal tasks.' },
];
const STAFF: StaffRole[] = ['manager', 'publisher', 'admin'];
const roleTone = (r: string): Tone => (r === 'admin' ? 'acc' : r === 'publisher' ? 'hold' : 'warn');
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Copies a link on the web, or opens the share sheet on a phone. */
function useSendLink() {
  const { showToast } = useStore();
  return async (link: string) => {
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
}

/** One colleague. An admin opens the row to change their role or take their access away. */
function Colleague({ p, me, last }: { p: Person; me: boolean; last: boolean }) {
  const c = useColors();
  const { isAdmin, setMemberRole, removeMember, showToast } = useStore();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const label = p.name || p.email || (me ? 'You' : 'Colleague');
  const run = async (what: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await what();
      showToast(done, false, true);
      setOpen(false);
      setConfirm(false);
    } catch (e) {
      showToast(errorText(e));
    }
    setBusy(false);
  };
  return (
    <ListRow last={last}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar id={me ? MANAGER_ID : p.userId} size={30} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T bold numberOfLines={1}>{me && label !== 'You' ? `${label} (you)` : label}</T>
          {!!p.email && p.email !== label && <T mute size={12} numberOfLines={1}>{p.email}</T>}
        </View>
        <Pill label={ROLE_LABEL[p.role]} tone={roleTone(p.role)} dot={false} />
        {isAdmin && !me && <Btn small label={open ? 'Close' : 'Change'} onPress={() => setOpen((o) => !o)} />}
      </View>
      {open && (
        <View style={{ gap: 10, marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: c.sunk }}>
          <Label>Role</Label>
          <Choice<StaffRole>
            value={p.role as StaffRole}
            onChange={(r) => r !== p.role && !busy && void run(() => setMemberRole(p.userId, r), `${label} is now ${ROLE_LABEL[r]}`)}
            options={STAFF.map((r) => ({ key: r, label: ROLE_LABEL[r] }))}
          />
          {confirm ? (
            <View style={{ gap: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
              <T bold>Remove {label}’s access?</T>
              <T mute size={13}>They can no longer open this workspace. What they made stays. You can invite them again later.</T>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Btn primary danger label={busy ? 'Removing…' : 'Remove access'} onPress={() => void run(() => removeMember(p.userId), `${label} no longer has access`)} />
                <Btn label="Cancel" onPress={() => setConfirm(false)} />
              </View>
            </View>
          ) : (
            <Btn danger small label="Remove access…" onPress={() => setConfirm(true)} style={{ alignSelf: 'flex-start' }} />
          )}
        </View>
      )}
    </ListRow>
  );
}

/** An admin makes a one-time link for a new colleague, with the role they'll get. */
function InviteColleague({ onClose }: { onClose: () => void }) {
  const c = useColors();
  const { inviteColleague, showToast } = useStore();
  const send = useSendLink();
  const [role, setRole] = useState<StaffRole>('manager');
  const [email, setEmail] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return showToast('Type their email first. Only that email can use the link.');
    setBusy(true);
    try {
      setLink(await inviteColleague(role, email));
    } catch (e) {
      showToast(`Couldn’t make an invite: ${errorText(e)}`);
    }
    setBusy(false);
  };
  return (
    <Card style={{ gap: 12, borderColor: c.acc }}>
      <CardTitle title="Invite a colleague" right={<Btn small label="Close" onPress={onClose} />} />
      {link ? (
        <>
          <T mute size={13}>
            Send this link to {email.trim()}. They sign up with that email and join as {ROLE_LABEL[role]}. It works once.
          </T>
          <T selectable size={13} style={{ backgroundColor: c.sunk, padding: 10, borderRadius: 8, overflow: 'hidden' }}>{link}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn primary small label={Platform.OS === 'web' ? 'Copy link' : 'Share link'} onPress={() => void send(link)} />
            <Btn
              small
              label="Invite someone else"
              onPress={() => {
                setLink(null);
                setEmail('');
              }}
            />
          </View>
        </>
      ) : (
        <>
          <View>
            <Label>Role</Label>
            <Choice<StaffRole> value={role} onChange={setRole} options={STAFF.map((r) => ({ key: r, label: ROLE_LABEL[r] }))} />
            <T mute size={12} style={{ marginTop: 6 }}>{ROLES.find((r) => r.key === role)?.text}</T>
          </View>
          <View>
            <Label>Their email</Label>
            <Input value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" accessibilityLabel="Their email" />
            <T faint size={12} style={{ marginTop: 4 }}>Only someone signing in with this email can use the link.</T>
          </View>
          <Btn primary label={busy ? 'Making link…' : 'Create invite link'} onPress={() => void make()} style={{ alignSelf: 'flex-start' }} />
        </>
      )}
    </Card>
  );
}

export default function Team() {
  const c = useColors();
  const { backend, managerName, account, accountRole, isAdmin, people, invites, inviteLink, withdrawInvite, showToast } = useStore();
  const { split: wide } = useLayout();
  const send = useSendLink();
  const [inviting, setInviting] = useState(false);
  const myId = account?.userId;
  // Offline there's no login, so you're shown as the admin next to an example colleague.
  const meRow: Person = people.find((p) => p.userId === myId) ?? { userId: 'me', email: account?.email ?? '', name: managerName, role: accountRole, writerId: null };
  const others = people.filter((p) => p.role !== 'writer' && p.userId !== meRow.userId);
  const colleagues = [{ ...meRow, name: managerName || meRow.name }, ...others];
  const pending = invites.filter((i) => i.role !== 'writer');

  const withdraw = async (token: string) => {
    try {
      await withdrawInvite(token);
      showToast('Invite withdrawn');
    } catch (e) {
      showToast(errorText(e));
    }
  };

  const team = (
    <Card>
      <CardTitle title="Colleagues" right={<T faint size={13}>{colleagues.length}</T>} />
      {colleagues.map((p, i) => (
        <Colleague key={p.userId} p={p} me={p.userId === meRow.userId} last={i === colleagues.length - 1 && !pending.length} />
      ))}
      {pending.map((inv, i) => (
        <ListRow key={inv.token} last={i === pending.length - 1}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.faint }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T bold numberOfLines={1}>{inv.email || 'Invite link'}</T>
              <T mute size={12}>Invited {fmtShort(isoOf(new Date(inv.createdAt)))} · not joined yet</T>
            </View>
            <Pill label={ROLE_LABEL[inv.role]} tone="plain" dot={false} />
            <Btn small label="Copy" onPress={() => void send(inviteLink(inv.token))} />
            <Btn small danger label="Withdraw" onPress={() => void withdraw(inv.token)} />
          </View>
        </ListRow>
      ))}
      {!isAdmin && <T faint size={12} style={{ marginTop: 8 }}>Only an admin can invite colleagues and change roles.</T>}
      {isAdmin && !backend && <T faint size={12} style={{ marginTop: 8 }}>In the online version, colleagues get a link to sign in with.</T>}
    </Card>
  );
  const writers = (
    <Card>
      <CardTitle title="Writers" right={<Btn small label="+ Add writer" onPress={() => router.push('/new-writer')} />} />
      {ROSTER.length === 0 && <Empty text="No writers yet." />}
      {/* A writer opens their profile; Edit opens it ready to change name, photo and contact info. */}
      {ROSTER.map((w, i) => (
        <ListRow key={w.id} last={i === ROSTER.length - 1} onPress={() => router.push(`/writer/${w.id}`)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar id={w.id} size={30} />
            <T bold style={{ flex: 1 }}>{w.name}</T>
            <Pill label={!backend || w.joined ? 'Writer' : 'Not joined'} tone={!backend || w.joined ? 'plain' : 'warn'} dot={false} />
            <Btn small label="Edit" onPress={() => router.push({ pathname: '/writer/[id]', params: { id: w.id, edit: '1' } })} />
          </View>
        </ListRow>
      ))}
      <T faint size={12} style={{ marginTop: 8 }}>Writers get their invite link from their own page. To take a writer’s access away, archive them from Edit profile.</T>
    </Card>
  );
  const roles = ROLES.map((r) => (
    <Card key={r.key}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T bold style={{ flex: 1 }}>{r.name}</T>
        {r.key === accountRole && <Pill label="You" tone="acc" dot={false} />}
      </View>
      <T mute size={13} style={{ marginTop: 4 }}>{r.text}</T>
    </Card>
  ));
  const invite = inviting && <InviteColleague onClose={() => setInviting(false)} />;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <T mute style={{ flex: 1, minWidth: 180 }}>Who can see what in your workspace</T>
        {isAdmin && !inviting && <Btn small primary label="+ Invite colleague" onPress={() => setInviting(true)} />}
      </View>
      {wide ? <Columns left={[invite, team, writers]} right={roles} /> : invite}
      {!wide && team}
      {!wide && writers}
      {!wide && roles}
    </Screen>
  );
}
