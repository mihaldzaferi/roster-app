import { setAudioModeAsync } from 'expo-audio';
import { Stack, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CelebrationProvider } from '../components/Celebration';
import { AuthScreens, Splash } from '../components/Login';
import { PhotoCropHost } from '../components/PhotoCropper';
import { DesktopHeader, Sidebar } from '../components/Shell';
import { Toast } from '../components/Toast';
import { AuthProvider, useAuth } from '../lib/auth';
import { CalendarSyncProvider } from '../lib/calendarSync';
import { useLayout } from '../lib/layout';
import { StoreProvider, useStore } from '../lib/store';
import { useColors } from '../lib/theme';

/** Between phone and desktop widths the web version keeps the phone layout in a centred column. */
const WEB_COLUMN = 600;

/** Whether the page was reloaded, as opposed to opened afresh from a link, a bookmark or a restored tab. */
const RELOADED =
  Platform.OS === 'web' &&
  typeof performance !== 'undefined' &&
  (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';
let settled = false;

/** A link to one session, song or writer, e.g. from an event in a subscribed calendar. */
const isDetailLink = (path: string) => /^\/(session|song|writer|contact)\/[^/]+$/.test(path);

/**
 * Opening the web version or signing in starts on Home, not on whatever page the address
 * last held (signing out from Profile used to leave you on Profile). A reload stays put, and so
 * does a link that was opened to show one session, song or writer.
 */
function useStartOnHome(ready: boolean) {
  const path = usePathname();
  useEffect(() => {
    if (Platform.OS !== 'web' || !ready) return;
    const keep = !settled && (RELOADED || isDetailLink(path));
    settled = true;
    if (!keep && path !== '/') router.replace('/');
    // Only when this signed-in app first shows; later navigation is the user's own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
}

function AppStack({ ready }: { ready: boolean }) {
  const c = useColors();
  useStartOnHome(ready);
  const { width } = useWindowDimensions();
  const { desktop } = useLayout();
  const framed = Platform.OS === 'web' && !desktop && width > WEB_COLUMN;
  useEffect(() => {
    // Respect the phone's silent switch for the completion chime.
    setAudioModeAsync({ playsInSilentMode: false }).catch(() => {});
  }, []);
  // The tree keeps the same shape at every width so resizing the window doesn't reset navigation.
  return (
    <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', backgroundColor: framed ? c.sunk : c.bg }}>
      {desktop && <Sidebar />}
      <View
        style={{
          flex: 1,
          minWidth: 0,
          maxWidth: framed ? WEB_COLUMN : undefined,
          backgroundColor: c.bg,
          borderLeftWidth: framed ? StyleSheet.hairlineWidth : 0,
          borderRightWidth: framed ? StyleSheet.hairlineWidth : 0,
          borderColor: c.line,
        }}
      >
        <AppScreens />
      </View>
    </View>
  );
}

function AppScreens() {
  const c = useColors();
  const { desktop } = useLayout();
  // Forms open as a sheet on phones and as a dialog over the page on desktop.
  const form = (title: string) =>
    desktop
      ? ({ title, presentation: 'transparentModal', headerShown: false, contentStyle: { backgroundColor: 'transparent' } } as const)
      : ({ title, presentation: 'modal' } as const);
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.acc,
          headerTitleStyle: { color: c.ink, fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
          headerBackButtonDisplayMode: 'minimal',
          ...(desktop && { header: (props) => <DesktopHeader {...props} /> }),
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Home' }} />
        <Stack.Screen name="writer/[id]" options={{ title: 'Writer' }} />
        <Stack.Screen name="session/[id]" options={{ title: 'Session' }} />
        <Stack.Screen name="song/[id]" options={{ title: 'Song' }} />
        <Stack.Screen name="profile" options={{ title: 'Profile' }} />
        <Stack.Screen name="writers" options={{ title: 'Writers' }} />
        <Stack.Screen name="stats" options={{ title: 'Stats' }} />
        <Stack.Screen name="team" options={{ title: 'Team & access' }} />
        <Stack.Screen name="contacts" options={{ title: 'Contacts' }} />
        <Stack.Screen name="contact/[id]" options={{ title: 'Contact' }} />
        <Stack.Screen name="new-task" options={form('New task')} />
        <Stack.Screen name="new-session" options={form('New session')} />
        <Stack.Screen name="calendar-sync" options={form('Sync calendar')} />
        <Stack.Screen name="new-writer" options={form('Add writer')} />
        <Stack.Screen name="new-song" options={form('New song')} />
        <Stack.Screen name="new-contact" options={form('Add contact')} />
      </Stack>
      <Toast />
    </>
  );
}

/** Covers the app while its workspace loads for the first time. */
function LoadingCover() {
  const { loading } = useStore();
  return loading ? <Splash /> : null;
}

/** The app for whoever is signed in. Signing in, out or switching workspace starts it afresh. */
function SignedIn() {
  const { state, recovering } = useAuth();
  const account = state.status === 'ready' ? state.account : null;
  const waiting = state.status !== 'local' && state.status !== 'ready';
  return (
    <StoreProvider key={account ? `${account.userId}:${account.workspaceId}` : 'none'}>
      <CalendarSyncProvider>
        <CelebrationProvider>
          <AppStack ready={!waiting} />
        </CelebrationProvider>
      </CalendarSyncProvider>
      <LoadingCover />
      {(waiting || recovering) && <AuthScreens />}
      <PhotoCropHost />
    </StoreProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <SignedIn />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
