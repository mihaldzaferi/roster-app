import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Share, StyleSheet, View } from 'react-native';
import { closeForm } from '../components/Form';
import { Sheet } from '../components/Shell';
import { web } from '../components/motion';
import { Btn, Card, CardTitle, IconName, Pill, T, Toggle } from '../components/ui';
import { useCalendarSync } from '../lib/calendarSync';
import { openLink } from '../lib/links';
import { useStore } from '../lib/store';
import { useColors } from '../lib/theme';

const PHONE_CALENDAR = Platform.OS === 'android' ? 'Phone calendar' : 'Apple Calendar';

function PhoneCalendar() {
  const c = useColors();
  const sync = useCalendarSync();
  const on = sync.status === 'on';

  const turnOff = () =>
    Alert.alert('Turn off calendar sync?', 'This removes the Roster calendar and its events from your phone. Nothing in Roster changes.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Turn off', style: 'destructive', onPress: () => void sync.disconnect() },
    ]);

  let body: React.ReactNode;
  if (sync.support === 'expo-go') {
    body = (
      <T mute size={13}>
        Expo Go can’t write to your Calendar. Install Roster on your iPhone as a development build to turn this on.
      </T>
    );
  } else if (sync.support === 'unsupported') {
    body = <T mute size={13}>Calendar sync works in the iPhone and Android app.</T>;
  } else if (sync.status === 'checking') {
    body = <ActivityIndicator color={c.acc} style={{ alignSelf: 'flex-start' }} />;
  } else if (sync.status === 'denied') {
    body = (
      <>
        <T mute size={13}>Roster doesn’t have access to your calendars. Allow Full Access in Settings, then come back here.</T>
        <Btn label="Open Settings" style={{ alignSelf: 'flex-start' }} onPress={() => void Linking.openSettings()} />
      </>
    );
  } else if (on) {
    const time = sync.lastSync ? new Date(sync.lastSync).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
    body = (
      <>
        <T mute size={13}>
          {sync.count} {sync.count === 1 ? 'event' : 'events'} in the Roster calendar{time ? ` · updated ${time}` : ''}. Changes you make in Roster show up there automatically.
        </T>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Btn label="Sync now" onPress={sync.syncNow} />
          <Btn label="Turn off" onPress={turnOff} />
          {sync.busy && <ActivityIndicator color={c.acc} />}
        </View>
      </>
    );
  } else {
    body = (
      <>
        <T mute size={13}>Adds a calendar called Roster to the Calendar app. You can hide or delete it there at any time.</T>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Btn primary label="Connect" onPress={() => void sync.connect()} />
          {sync.busy && <ActivityIndicator color={c.acc} />}
        </View>
      </>
    );
  }

  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ionicons name="calendar" size={22} color={c.acc} />
        <T bold style={{ flex: 1 }}>{PHONE_CALENDAR}</T>
        {sync.support === 'ok' && sync.status !== 'checking' && <Pill label={on ? 'On' : 'Off'} tone={on ? 'ok' : 'neutral'} />}
      </View>
      {body}
      {sync.error && <T size={13} style={{ color: c.bad }}>Couldn’t sync: {sync.error}</T>}
    </Card>
  );
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e));

function AppRow({ icon, name, text, action, onPress, last }: { icon: IconName; name: string; text: string; action: string; onPress: () => void; last?: boolean }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: c.line }}>
      <Ionicons name={icon} size={22} color={c.acc} />
      <View style={{ flex: 1 }}>
        <T bold>{name}</T>
        <T mute size={12}>{text}</T>
      </View>
      <Btn small label={action} onPress={onPress} />
    </View>
  );
}

/**
 * A private link that calendar apps subscribe to (Apple Calendar on a Mac, Google, Outlook).
 * They fetch it again by themselves, so changes in Roster show up without doing anything.
 */
function Subscribe() {
  const c = useColors();
  const { backend, calendarFeed, showToast } = useStore();
  const sync = useCalendarSync();
  const [base, setBase] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [renew, setRenew] = useState<'ask' | 'busy' | null>(null);

  useEffect(() => {
    if (!backend) return;
    let live = true;
    calendarFeed()
      .then((u) => live && setBase(u))
      .catch((e) => live && setError(errorText(e)));
    return () => {
      live = false;
    };
  }, [backend, calendarFeed]);

  if (!backend) {
    return (
      <Card style={{ gap: 6 }}>
        <CardTitle title="Apple Calendar on a Mac, Google, Outlook" />
        <T mute size={13}>Subscribing needs the Roster server, so it works in the online version, not in this offline demo.</T>
      </Card>
    );
  }

  // The Include switches below decide what the link shows.
  const query = [!sync.sessions && 'sessions=0', !sync.deadlines && 'tasks=0'].filter(Boolean).join('&');
  const https = base ? base + (query ? `?${query}` : '') : null;
  const webcal = https?.replace(/^https:/, 'webcal:') ?? '';

  const apple = () => {
    // webcal:// opens the Calendar app's "subscribe" window straight away.
    if (Platform.OS === 'web') window.location.href = webcal;
    else void Linking.openURL(webcal).catch(() => showToast('Couldn’t open Calendar. Copy the link instead.'));
  };
  const google = () => openLink(`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`);
  const copy = async () => {
    if (!https) return;
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard.writeText(https);
        showToast('Calendar link copied', false, true);
      } catch {
        showToast('Select the link and copy it');
      }
    } else {
      await Share.share({ message: https }).catch(() => {});
    }
  };
  const newLink = async () => {
    setRenew('busy');
    try {
      setBase(await calendarFeed(true));
      showToast('New calendar link made. Subscribe again with it.', false, true);
    } catch (e) {
      showToast(`Couldn’t make a new link: ${errorText(e)}`);
    }
    setRenew(null);
  };

  return (
    <Card style={{ gap: 4 }}>
      <CardTitle title={Platform.OS === 'web' ? 'Add Roster to your calendar' : 'Other calendars'} />
      <T mute size={13}>
        A calendar subscription: your calendar app checks Roster for changes by itself and shows them. It only reads from Roster; edit things here.
      </T>
      {error ? (
        <T size={13} style={{ color: c.bad, marginTop: 8 }}>Couldn’t get your calendar link: {error}</T>
      ) : !https ? (
        <ActivityIndicator color={c.acc} style={{ alignSelf: 'flex-start', marginVertical: 12 }} />
      ) : (
        <>
          <AppRow
            icon="logo-apple"
            name="Apple Calendar"
            text="Mac, iPhone and iPad. In the window that opens, set Auto-refresh to every 15 minutes, and Location to iCloud to see it on all your devices."
            action="Open Calendar"
            onPress={apple}
          />
          <AppRow icon="logo-google" name="Google Calendar" text="Shows under Other calendars. Google checks for changes a few times a day." action="Add" onPress={google} />
          <AppRow
            icon="link-outline"
            name="Outlook and other apps"
            text="Copy the link, then in Outlook choose Add calendar → Subscribe from web and paste it."
            action="Copy link"
            onPress={() => void copy()}
            last
          />
          <T selectable size={12} style={[{ backgroundColor: c.sunk, color: c.mute, padding: 10, borderRadius: 8, overflow: 'hidden', marginTop: 4 }, web({ wordBreak: 'break-all' })]}>
            {https}
          </T>
          <T faint size={12} style={{ marginTop: 6 }}>Anyone with this link can see these events, so keep it to yourself.</T>
          {renew === 'ask' ? (
            <View style={{ gap: 8, marginTop: 8, padding: 12, borderRadius: 10, backgroundColor: c.sunk }}>
              <T size={13}>Calendars subscribed with the current link stop updating. You’d subscribe again with the new one.</T>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Btn small primary danger label="Make a new link" onPress={() => void newLink()} />
                <Btn small label="Cancel" onPress={() => setRenew(null)} />
              </View>
            </View>
          ) : (
            <Btn small label={renew === 'busy' ? 'Making a new link…' : 'Get a new link'} onPress={() => setRenew('ask')} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
          )}
        </>
      )}
    </Card>
  );
}

export default function CalendarSync() {
  const { isManager } = useStore();
  const sync = useCalendarSync();

  return (
    <Sheet title="Sync calendar">
      <T mute>Sessions and task deadlines show up in the calendar you already use, and update when something changes in Roster.</T>
      {Platform.OS !== 'web' && <PhoneCalendar />}
      <Subscribe />
      <Card>
        <CardTitle title="Include" />
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }}>
          <T style={{ flex: 1 }}>Sessions</T>
          <Toggle value={sync.sessions} onValueChange={sync.setSessions} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }}>
          <T style={{ flex: 1 }}>Task deadlines</T>
          <Toggle value={sync.deadlines} onValueChange={sync.setDeadlines} />
        </View>
        <T mute size={12} style={{ marginTop: 4 }}>
          {isManager ? 'Every session on the roster, and deadlines for your own tasks.' : 'Your own sessions and tasks.'}
          {Platform.OS === 'web' ? ' Changing these changes the link above.' : ''}
        </T>
      </Card>
      <Btn primary label="Done" onPress={() => closeForm()} />
    </Sheet>
  );
}
