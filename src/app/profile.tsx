import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Input } from '../components/Form';
import { ROLE_LABEL } from '../components/Shell';
import { Avatar, Btn, Card, IconName, Screen, Section, Segmented, T, Toggle } from '../components/ui';
import { Role, nameOf, writerById } from '../lib/data';
import { useAuth } from '../lib/auth';
import { useCalendarSync } from '../lib/calendarSync';
import { pickSquarePhoto } from '../lib/photo';
import { SAVES_LOCALLY, useStore } from '../lib/store';
import { useColors } from '../lib/theme';

/** Settings-style row: coloured icon tile, label, and either a chevron or a control on the right. */
function Row({ icon, color, label, detail, onPress, right, last }: {
  icon: IconName;
  color: string;
  label: string;
  detail?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  last?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={17} color="#fff" />
      </View>
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingVertical: 13,
          borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
          borderBottomColor: c.line,
        }}
      >
        <T size={16} style={{ flex: 1 }}>{label}</T>
        {detail && <T mute size={15}>{detail}</T>}
        {right ?? (onPress && <Ionicons name="chevron-forward" size={18} color={c.faint} />)}
      </View>
    </Pressable>
  );
}

/** The manager's own name, shown instead of "You" / "Manager" across the app. */
function NameEditor({ onDone }: { onDone: () => void }) {
  const { managerName, setManagerName, showToast } = useStore();
  const [name, setName] = useState(managerName);
  const save = () => {
    setManagerName(name.trim());
    showToast(name.trim() ? 'Name saved' : 'Name removed', false, true);
    onDone();
  };
  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      <Input value={name} onChangeText={setName} placeholder="Your name" autoFocus onSubmitEditing={save} accessibilityLabel="Your name" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn small primary label="Save" onPress={save} />
        <Btn small label="Cancel" onPress={onDone} />
      </View>
    </View>
  );
}

export default function More() {
  const c = useColors();
  const { accountId, isManager, me, role, setRole, setPhoto, sound, setSound, showToast, resetData, account, managerName } = useStore();
  const [naming, setNaming] = useState(false);
  const { signOut, switchWorkspace } = useAuth();
  // Example data can be put back offline, or in the shared demo workspace by its managers.
  const canReset = SAVES_LOCALLY || (!!account?.isDemo && isManager);
  const synced = useCalendarSync().status === 'on';

  const changePhoto = async () => {
    const uri = await pickSquarePhoto();
    if (uri) {
      setPhoto(accountId, uri);
      showToast('Profile photo updated', false, true);
    }
  };

  return (
    <Screen narrow>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <Pressable onPress={changePhoto} accessibilityRole="button" accessibilityLabel="Change profile photo">
            <Avatar id={accountId} size={68} />
            <View style={{ position: 'absolute', right: -2, bottom: -2, backgroundColor: c.acc, borderRadius: 13, padding: 5, borderWidth: 2, borderColor: c.panel }}>
              <Ionicons name="camera" size={12} color="#fff" />
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
            {naming ? (
              <NameEditor onDone={() => setNaming(false)} />
            ) : (
              <T bold size={20}>{isManager ? managerName || 'You' : nameOf(me)}</T>
            )}
            <T mute>{isManager ? ROLE_LABEL[account?.role ?? 'admin'] : `${writerById(me)?.role} · ${writerById(me)?.city}`}</T>
            {account && <T faint size={13}>{account.email}</T>}
            {!naming && (
              <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
                <Pressable onPress={changePhoto} hitSlop={8} accessibilityRole="button">
                  <T bold size={14} style={{ color: c.acc }}>Change photo</T>
                </Pressable>
                <Pressable
                  onPress={() => (isManager ? setNaming(true) : router.push({ pathname: '/writer/[id]', params: { id: me, edit: '1' } }))}
                  hitSlop={8}
                  accessibilityRole="button"
                >
                  <T bold size={14} style={{ color: c.acc }}>{isManager ? (managerName ? 'Change name' : 'Add your name') : 'Edit profile'}</T>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Card>

      {account ? (
        <Section small title={account.memberships.length > 1 ? 'Your workspaces' : 'Your workspace'}>
          <Card style={{ paddingVertical: 2 }}>
            {account.memberships.map((m, i) => {
              const current = m.workspaceId === account.workspaceId;
              return (
                <Row
                  key={m.workspaceId}
                  icon={m.isDemo ? 'sparkles' : 'business'}
                  color={current ? c.acc : c.faint}
                  label={m.name}
                  detail={current ? 'Open' : ROLE_LABEL[m.role]}
                  onPress={current ? undefined : () => switchWorkspace(m.workspaceId)}
                  last={i === account.memberships.length - 1}
                />
              );
            })}
          </Card>
          <T faint size={12} style={{ paddingHorizontal: 4 }}>
            Changes save to the workspace straight away and show up for your team as they happen.
          </T>
        </Section>
      ) : (
        <Section small title="View the app as">
          <Segmented<Role>
            value={role}
            onChange={setRole}
            options={[
              { key: 'manager', label: 'Manager' },
              { key: 'writer', label: `Writer: ${nameOf(me)}` },
            ]}
          />
          <T faint size={12} style={{ paddingHorizontal: 4 }}>Prototype only. Switch to see what a writer sees.</T>
        </Section>
      )}

      <Section small title="Workspace">
        <Card style={{ paddingVertical: 2 }}>
          {isManager ? (
            <Row icon="people" color={c.acc} label="Writers" onPress={() => router.push('/writers')} />
          ) : (
            <Row icon="person" color={c.acc} label="My profile" onPress={() => router.push(`/writer/${me}`)} />
          )}
          {isManager && <Row icon="albums" color={c.hold} label="Contacts" onPress={() => router.push('/contacts')} />}
          <Row icon="stats-chart" color={c.ok} label="Stats" onPress={() => router.push('/stats')} />
          <Row
            icon="calendar"
            color={c.warn}
            label="Calendar sync"
            detail={synced ? 'On' : undefined}
            onPress={() => router.push('/calendar-sync')}
            last={!isManager}
          />
          {isManager && <Row icon="lock-closed" color={c.mute} label="Team & access" onPress={() => router.push('/team')} last />}
        </Card>
      </Section>

      <Section small title="Preferences">
        <Card style={{ paddingVertical: 2 }}>
          <Row
            icon="volume-high"
            color={c.hold}
            label="Sounds"
            right={<Toggle value={sound} onValueChange={setSound} />}
            last={!canReset}
          />
          {/* Undo lives in the message after each change (and Cmd+Z on a computer), right where the change happened. */}
          {canReset && (
            <Row icon="refresh" color={c.bad} label={account ? 'Reset demo data' : 'Reset example data'} onPress={resetData} right={<View />} last />
          )}
        </Card>
        <T faint size={12} style={{ paddingHorizontal: 4 }}>
          Plays when you finish a task and with notifications.{' '}
          {SAVES_LOCALLY ? 'Your changes are saved in this browser.' : Platform.OS === 'web' ? '' : 'Follows your phone’s silent switch.'}
        </T>
      </Section>

      {account && (
        <Card style={{ paddingVertical: 2 }}>
          <Row icon="log-out-outline" color={c.bad} label="Sign out" onPress={() => void signOut()} right={<View />} last />
        </Card>
      )}
    </Screen>
  );
}
